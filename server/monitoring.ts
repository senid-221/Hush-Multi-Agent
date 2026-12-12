import type { Request } from 'express';

export interface AuditEntry {
  id: string;
  actorUid: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  outcome: 'allowed' | 'denied' | 'error';
  detail?: string;
  createdAt: string;
}

export interface UsageMetric {
  id: string;
  userId: string;
  provider: string;
  model: string;
  skillId: string;
  promptChars: number;
  responseChars: number;
  latencyMs: number;
  status: 'success' | 'error' | 'rate_limited';
  createdAt: string;
}

export interface SystemConfigState {
  activeProvider: 'gemini' | 'openai';
  defaultModel: 'hush-core' | 'hush-mini';
  rateLimitPerMinute: number;
  maintenanceMode: boolean;
  updatedAt: string;
  updatedBy: string;
}

const auditBuffer: AuditEntry[] = [];
const usageBuffer: UsageMetric[] = [];
const errorBuffer: Array<{
  id: string;
  route: string;
  code: string;
  message: string;
  createdAt: string;
}> = [];

let systemConfig: SystemConfigState = {
  activeProvider: 'gemini',
  defaultModel: 'hush-core',
  rateLimitPerMinute: 45,
  maintenanceMode: false,
  updatedAt: new Date().toISOString(),
  updatedBy: 'system',
};

export function getSystemConfig(): SystemConfigState {
  return { ...systemConfig };
}

export function updateSystemConfig(
  patch: Partial<Omit<SystemConfigState, 'updatedAt'>>,
  actorUid: string
): SystemConfigState {
  systemConfig = {
    ...systemConfig,
    ...patch,
    updatedBy: actorUid,
    updatedAt: new Date().toISOString(),
  };
  recordAudit({
    actorUid,
    action: 'update_system_config',
    resourceType: 'system_config',
    resourceId: 'global',
    outcome: 'allowed',
    detail: `provider=${systemConfig.activeProvider}, model=${systemConfig.defaultModel}`,
  });
  return getSystemConfig();
}

export function redactSensitiveText(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]');
}

export function recordAudit(entry: Omit<AuditEntry, 'id' | 'createdAt'>) {
  const full: AuditEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...entry,
    detail: entry.detail ? redactSensitiveText(entry.detail).slice(0, 400) : undefined,
    createdAt: new Date().toISOString(),
  };
  auditBuffer.unshift(full);
  if (auditBuffer.length > 250) auditBuffer.length = 250;
  return full;
}

export function recordUsage(metric: Omit<UsageMetric, 'id' | 'createdAt'>) {
  const full: UsageMetric = {
    id: `usg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...metric,
    createdAt: new Date().toISOString(),
  };
  usageBuffer.unshift(full);
  if (usageBuffer.length > 300) usageBuffer.length = 300;
  return full;
}

export function recordError(route: string, code: string, message: string) {
  const safeMsg = redactSensitiveText(message).slice(0, 300);
  errorBuffer.unshift({
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    route,
    code,
    message: safeMsg,
    createdAt: new Date().toISOString(),
  });
  if (errorBuffer.length > 120) errorBuffer.length = 120;
}

export function getMonitoringOverview(userId?: string) {
  const filteredUsage = userId
    ? usageBuffer.filter((u) => u.userId === userId)
    : usageBuffer;

  const totalRequests = filteredUsage.length;
  const avgLatencyMs =
    totalRequests > 0
      ? Math.round(
          filteredUsage.reduce((sum, u) => sum + u.latencyMs, 0) / totalRequests
        )
      : 0;
  const totalPromptChars = filteredUsage.reduce((s, u) => s + u.promptChars, 0);
  const totalResponseChars = filteredUsage.reduce(
    (s, u) => s + u.responseChars,
    0
  );
  const bySkill: Record<string, number> = {};
  for (const u of filteredUsage) {
    bySkill[u.skillId] = (bySkill[u.skillId] ?? 0) + 1;
  }

  return {
    totalRequests,
    avgLatencyMs,
    estimatedTokens: Math.round((totalPromptChars + totalResponseChars) / 4),
    bySkill,
    recentUsage: filteredUsage.slice(0, 25),
    recentAudits: auditBuffer.slice(0, 40),
    recentErrors: errorBuffer.slice(0, 25),
    systemConfig: getSystemConfig(),
  };
}

export function getClientContextSummary(req: Request): string {
  return `${req.method} ${req.path}`;
}
