import test from 'node:test';
import assert from 'node:assert/strict';
import { callProvider, callProviderWithFallback, filterProviderToolsForAllowlist, getAvailableProviders, type ProviderTool } from './providerGateway.ts';
const tool: ProviderTool = { type: 'function', function: { name: 'lookup_record', description: 'Look up a test record', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } } };
const keys = ['GEMINI_API_KEY','OPENAI_API_KEY','ANTHROPIC_API_KEY','NVIDIA_API_KEY','OPENROUTER_API_KEY','XAI_API_KEY','GROQ_API_KEY','DEEPSEEK_API_KEY','DASHSCOPE_API_KEY','ALIBABA_CLOUD_API_KEY'];
function withKeys(values: Record<string,string>) {
  const old = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  keys.forEach(k => delete process.env[k]);
  Object.assign(process.env, values);
  return () => { keys.forEach(k => { delete process.env[k]; if (old[k] !== undefined) process.env[k] = old[k]; }); };
}
function withFetch(handler: (url:string, init:RequestInit)=>unknown) {
  const old = globalThis.fetch;
  globalThis.fetch = (async (input:string|URL|Request, init?:RequestInit) => new Response(JSON.stringify(handler(String(input),init||{})), {status:200,headers:{'content-type':'application/json'}})) as typeof fetch;
  return () => { globalThis.fetch = old; };
}
test('placeholder Gemini key is not reported as configured', () => {
  const restore=withKeys({GEMINI_API_KEY:'MY_GEMINI_API_KEY'});
  try { assert.equal(getAvailableProviders().find(p=>p.id==='gemini')?.configured,false); } finally { restore(); }
});
test('OpenAI-compatible response normalizes function calls and JSON arguments', async () => {
  const restore=withKeys({OPENAI_API_KEY:'test-key'}); let body:any;
  const restoreFetch=withFetch((_url,init)=>{body=JSON.parse(String(init.body));return {choices:[{message:{content:'',tool_calls:[{id:'c1',type:'function',function:{name:'lookup_record',arguments:'{"query":"Rwanda"}'}}]}}],usage:{prompt_tokens:12,completion_tokens:3}};});
  try { const result=await callProvider({provider:'openai',system:'test',messages:[{role:'user',content:'find'}],tools:[tool]});
    assert.equal(body.tools[0].function.name,'lookup_record'); assert.equal(result.toolCalls?.[0].name,'lookup_record');
    assert.deepEqual(result.toolCalls?.[0].arguments,{query:'Rwanda'}); assert.equal(result.inputTokens,12);
  } finally {restoreFetch();restore();}
});
test('Anthropic groups consecutive tool results into one user turn', async () => {
  const restore=withKeys({ANTHROPIC_API_KEY:'test-key'});let body:any;
  const restoreFetch=withFetch((_url,init)=>{body=JSON.parse(String(init.body));return {content:[{type:'text',text:'done'}],usage:{input_tokens:20,output_tokens:8}};});
  try { await callProvider({provider:'anthropic',system:'test',tools:[tool],messages:[
    {role:'user',content:'check'}, {role:'assistant',content:'',toolCalls:[{id:'t1',name:'lookup_record',arguments:{query:'A'}},{id:'t2',name:'lookup_record',arguments:{query:'B'}}]},
    {role:'tool',content:'A',name:'lookup_record',toolCallId:'t1'},{role:'tool',content:'B',name:'lookup_record',toolCallId:'t2'}]});
    const turns=body.messages.filter((m:any)=>m.role==='user'&&Array.isArray(m.content)&&m.content.some((p:any)=>p.type==='tool_result'));
    assert.equal(turns.length,1);assert.equal(turns[0].content.length,2);
  } finally {restoreFetch();restore();}
});
test('Gemini REST converts schemas and groups consecutive function responses', async () => {
  const restore=withKeys({GEMINI_API_KEY:'test-key'});let body:any;
  const restoreFetch=withFetch((_url,init)=>{body=JSON.parse(String(init.body));return {candidates:[{content:{parts:[{text:'done'}]}}],usageMetadata:{promptTokenCount:17,candidatesTokenCount:6}};});
  try { const result=await callProvider({provider:'gemini',system:'test',tools:[tool],messages:[
    {role:'user',content:'check'}, {role:'assistant',content:'',toolCalls:[{id:'t1',name:'lookup_record',arguments:{query:'A'}},{id:'t2',name:'lookup_record',arguments:{query:'B'}}]},
    {role:'tool',content:'A',name:'lookup_record',toolCallId:'t1'},{role:'tool',content:'B',name:'lookup_record',toolCallId:'t2'}]});
    assert.equal(body.tools[0].functionDeclarations[0].parameters.type,'OBJECT');
    const turns=body.contents.filter((m:any)=>m.role==='user'&&m.parts.some((p:any)=>p.functionResponse));
    assert.equal(turns.length,1);assert.equal(turns[0].parts.length,2);assert.equal(result.outputTokens,6);
  } finally {restoreFetch();restore();}
});
test('fallback skips unconfigured providers and retries the next configured provider', async () => {
  const restore=withKeys({OPENAI_API_KEY:'openai-test',GEMINI_API_KEY:'gemini-test'});let calls=0;
  const restoreFetch=withFetch(url=>{calls++;if(url.includes('api.openai.com'))return {error:{message:'temporary outage'}};
    return {candidates:[{content:{parts:[{text:'Gemini fallback answer'}]}}]};});
  try { const result=await callProviderWithFallback({providers:['anthropic','openai','gemini'],system:'test',messages:[{role:'user',content:'hello'}]});
    assert.equal(result.provider,'gemini');assert.equal(result.text,'Gemini fallback answer');assert.equal(calls,2);
  } finally {restoreFetch();restore();}
});

test('skill tool allowlist fails closed for missing, empty, and unknown permissions', () => {
  assert.deepEqual(filterProviderToolsForAllowlist([tool]), []);
  assert.deepEqual(filterProviderToolsForAllowlist([tool], []), []);
  assert.deepEqual(filterProviderToolsForAllowlist([tool], ['unknown_tool']), []);
  assert.deepEqual(filterProviderToolsForAllowlist([tool], ['lookup_record']), [tool]);
});


test('provider catalogue exposes model choices for every supported provider', () => {
  const providers = getAvailableProviders();
  assert.deepEqual(providers.map((provider) => provider.id), ['gemini','openai','anthropic','nvidia','openrouter','grok','groq','deepseek','alibaba']);
  for (const provider of providers) {
    assert.ok(provider.models.length > 0, `${provider.id} must expose at least one model`);
    assert.ok(provider.models.includes(provider.defaultModel), `${provider.id} default model must be selectable`);
  }
});

test('Alibaba Cloud DashScope uses the OpenAI-compatible international endpoint', async () => {
  const restore=withKeys({DASHSCOPE_API_KEY:'dashscope-test-key'});let url='';let body:any;let auth='';
  const restoreFetch=withFetch((requestUrl,init)=>{url=requestUrl;body=JSON.parse(String(init.body));auth=new Headers(init.headers).get('authorization')||'';return {choices:[{message:{content:'Qwen response'}}]};});
  try {
    const result=await callProvider({provider:'alibaba',system:'test',messages:[{role:'user',content:'hello'}]});
    assert.equal(url,'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions');
    assert.equal(auth,'Bearer dashscope-test-key');
    assert.equal(body.model,'qwen-plus');
    assert.equal(result.provider,'alibaba');
    assert.equal(result.text,'Qwen response');
  } finally {restoreFetch();restore();}
});
test('Alibaba Cloud legacy API key alias is accepted', () => {
  const restore=withKeys({ALIBABA_CLOUD_API_KEY:'legacy-dashscope-key'});
  try { assert.equal(getAvailableProviders().find(p=>p.id==='alibaba')?.configured,true); }
  finally {restore();}
});
