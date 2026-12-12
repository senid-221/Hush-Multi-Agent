# HUSH Google OAuth and Neon setup

## Required server environment

Set these variables in the deployment environment (never in browser-exposed `VITE_*` variables):

- `DATABASE_URL`: Neon pooled PostgreSQL connection string with SSL enabled.
- `DIRECT_URL`: Neon direct connection string for Prisma schema operations.
- `GOOGLE_CLIENT_ID`: OAuth 2.0 Web application client ID.
- `GOOGLE_CLIENT_SECRET`: OAuth 2.0 Web application client secret.
- `GOOGLE_CALLBACK_URL`: exact deployed callback URL, for example `https://YOUR-HUSH-DOMAIN/api/auth/google/callback`.
- `APP_URL`: public HUSH origin, for example `https://YOUR-HUSH-DOMAIN`.

The Google OAuth client must allow the callback URL above as an authorized redirect URI. Also add the deployed origin to authorized JavaScript origins if required by the Google Cloud Console.

## Initialize Neon schema

After setting `DATABASE_URL` and `DIRECT_URL` in a trusted terminal, run:

```bash
npm install
npx prisma db push
npx prisma generate
```

The application build runs `prisma generate`; schema deployment remains an explicit database operation so production schema changes are not silently applied during every build.

## Authentication behavior

- Guests can use the temporary workspace and chat without a persistent account.
- Google OAuth requires a verified Google email address.
- Successful sign-in creates an opaque random session token. Only its SHA-256 hash is stored in Neon.
- The browser receives the token in an HttpOnly, SameSite=Lax cookie; production cookies are Secure.
- Logout revokes the database session.
- Conversations, profile settings, assessments, practice evaluations, and file metadata are stored only for authenticated users.
- The initial administrator bootstrap email is `iremeairwanda@gmail.com`. Change this policy in `server/googleOAuth.ts` before launch if the administrator identity should differ.

## Important production checks

1. Verify the Google callback URL exactly matches the OAuth client configuration.
2. Confirm the Neon schema is initialized before enabling sign-in.
3. Verify the first administrator account and role before inviting other users.
4. Keep all AI provider keys and OAuth secrets in server-side environment variables.
5. Run the HUSH CI workflow and test sign-in, logout, session expiry, cross-device conversation history, and account ownership before production launch.


## Multi-provider AI routing

HUSH can call the server-side provider gateway for Gemini, OpenAI, Anthropic, NVIDIA NIM, OpenRouter, xAI Grok, Groq, and DeepSeek. Add one or more provider API keys to the deployment environment; keys must remain server-side and must never use a `VITE_` prefix.

- `HUSH_PROVIDER_ORDER` is a comma-separated preference order. Configured providers not listed are appended automatically.
- `HUSH_PROVIDER_GATEWAY_PRIMARY=true` routes short conversational turns through this gateway. Leave it `false` to retain the existing Gemini/OpenAI conversational behavior.
- When the Gemini SDK is unavailable, configured gateway providers can run the active HUSH skill and call its permitted backend tools. Tool calls are normalized for OpenAI-compatible APIs, Anthropic, and Gemini REST. Tool execution is server-side and limited to the active skill's declared tool list. This fallback does not provide Google's live Search grounding; it can use HUSH's curated RAG knowledge lookup tool. The native Gemini SDK path retains its existing Google Search grounding and tool flow.
- The gateway records the actual provider, model, latency, and response size in HUSH usage metrics. Failed providers are skipped and the next configured provider is attempted before any tool side effect. Once a tool has executed, follow-up synthesis stays with that provider to avoid repeating side effects on another provider.
- Tool rounds are capped at four. Each active skill exposes only the backend tools listed in that skill's `tools` configuration; unsupported or unconfigured provider tool calling should be tested with that provider's selected model before production use.

Provider API credentials and model overrides are read only by the server. Optional model overrides use `HUSH_MODEL_GEMINI`, `HUSH_MODEL_OPENAI`, `HUSH_MODEL_ANTHROPIC`, `HUSH_MODEL_NVIDIA`, `HUSH_MODEL_OPENROUTER`, `HUSH_MODEL_GROK`, `HUSH_MODEL_GROQ`, and `HUSH_MODEL_DEEPSEEK`.
