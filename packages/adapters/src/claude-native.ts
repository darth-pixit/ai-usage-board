import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  buildWindow,
  deriveStatusFromWindows,
  type AccountEntry,
  type AdapterContext,
  type BoardConfig,
  type LimitWindow,
  type ProviderAdapter,
  type ProviderRow,
} from "@ai-usage-board/core";

export interface ClaudeOAuthWindow {
  utilization: number;
  resets_at?: string | null;
}

export interface ClaudeOAuthUsageResponse {
  five_hour?: ClaudeOAuthWindow | null;
  seven_day?: ClaudeOAuthWindow | null;
  seven_day_oauth_apps?: ClaudeOAuthWindow | null;
  seven_day_opus?: ClaudeOAuthWindow | null;
  seven_day_sonnet?: ClaudeOAuthWindow | null;
  extra_usage?: {
    is_enabled?: boolean;
    monthly_limit?: number | null;
    used_credits?: number | null;
    utilization?: number | null;
  } | null;
}

export function mapClaudeOAuthResponse(
  data: ClaudeOAuthUsageResponse,
  prefix = "claude"
): LimitWindow[] {
  const windows: LimitWindow[] = [];

  if (data.five_hour) {
    windows.push(
      buildWindow({
        id: `${prefix}-5h`,
        label: "5-Hour Session",
        windowMinutes: 300,
        usedPercent: data.five_hour.utilization,
        resetsAt: data.five_hour.resets_at ?? null,
      })
    );
  }

  if (data.seven_day) {
    windows.push(
      buildWindow({
        id: `${prefix}-7d`,
        label: "Weekly (All Models)",
        windowMinutes: 10080,
        usedPercent: data.seven_day.utilization,
        resetsAt: data.seven_day.resets_at ?? null,
      })
    );
  }

  if (data.seven_day_opus) {
    windows.push(
      buildWindow({
        id: `${prefix}-7d-opus`,
        label: "Weekly (Opus)",
        model: "claude-opus",
        windowMinutes: 10080,
        usedPercent: data.seven_day_opus.utilization,
        resetsAt: data.seven_day_opus.resets_at ?? null,
      })
    );
  }

  if (data.seven_day_sonnet) {
    windows.push(
      buildWindow({
        id: `${prefix}-7d-sonnet`,
        label: "Weekly (Sonnet)",
        model: "claude-sonnet",
        windowMinutes: 10080,
        usedPercent: data.seven_day_sonnet.utilization,
        resetsAt: data.seven_day_sonnet.resets_at ?? null,
      })
    );
  }

  if (data.extra_usage?.is_enabled && data.extra_usage.monthly_limit) {
    windows.push(
      buildWindow({
        id: `${prefix}-extra`,
        label: "Extra Usage",
        windowMinutes: 43200,
        used: (data.extra_usage.used_credits ?? 0) / 100,
        limit: data.extra_usage.monthly_limit / 100,
        usedPercent: data.extra_usage.utilization ?? null,
        unit: "USD",
      })
    );
  }

  return windows;
}

async function readCredentialsToken(filePath: string): Promise<{
  token: string | null;
  subscriptionType?: string | null;
}> {
  try {
    const resolved = filePath.startsWith("~")
      ? path.join(os.homedir(), filePath.slice(1))
      : filePath;
    const raw = await fs.readFile(resolved, "utf8");
    const parsed = JSON.parse(raw) as {
      claudeAiOauth?: {
        accessToken?: string;
        subscriptionType?: string;
      };
      accessToken?: string;
    };
    return {
      token: parsed.claudeAiOauth?.accessToken ?? parsed.accessToken ?? null,
      subscriptionType: parsed.claudeAiOauth?.subscriptionType ?? null,
    };
  } catch {
    return { token: null };
  }
}

export class ClaudeNativeAdapter implements ProviderAdapter {
  readonly id = "claude-native";
  readonly name = "Claude (OAuth)";

  private cache = new Map<string, { data: ClaudeOAuthUsageResponse; fetchedAt: number; backoffUntil: number }>();

  constructor(private readonly cfg: NonNullable<BoardConfig["claudeNative"]>) {}

  private async fetchAccountUsage(
    accountId: string,
    token: string,
    nowMs: number
  ): Promise<ClaudeOAuthUsageResponse> {
    const cached = this.cache.get(accountId);
    if (cached && nowMs < cached.backoffUntil) {
      return cached.data;
    }
    if (cached && nowMs - cached.fetchedAt < 120_000) {
      return cached.data;
    }

    const res = await fetch("https://api.anthropic.com/api/oauth/usage", {
      headers: {
        Authorization: `Bearer ${token}`,
        "anthropic-beta": "oauth-2025-04-20",
        Accept: "application/json",
        "User-Agent": "ai-usage-board/0.1.0",
      },
      signal: AbortSignal.timeout(12000),
    });

    if (res.status === 429) {
      const retrySec = Number(res.headers.get("retry-after") || "300");
      const backoffUntil = nowMs + Math.max(60, retrySec) * 1000;
      if (cached) {
        this.cache.set(accountId, { ...cached, backoffUntil });
        return cached.data;
      }
      throw new Error(`Claude OAuth usage rate-limited (HTTP 429). Retry after ${retrySec}s.`);
    }

    if (!res.ok) {
      throw new Error(`Claude OAuth usage returned HTTP ${res.status}`);
    }

    const json = (await res.json()) as ClaudeOAuthUsageResponse;
    this.cache.set(accountId, { data: json, fetchedAt: nowMs, backoffUntil: 0 });
    return json;
  }

  async fetch(ctx: AdapterContext): Promise<ProviderRow[]> {
    const accountSpecs =
      this.cfg.accounts && this.cfg.accounts.length > 0
        ? this.cfg.accounts
        : [
            {
              id: "default",
              label: "Default",
              credentialsPath: this.cfg.credentialsPath ?? "~/.claude/.credentials.json",
              tokenEnv: "CLAUDE_OAUTH_TOKEN",
            },
          ];

    const accounts: AccountEntry[] = [];
    for (const spec of accountSpecs) {
      const envToken = spec.tokenEnv ? process.env[spec.tokenEnv] : undefined;
      const fileCreds = spec.credentialsPath
        ? await readCredentialsToken(spec.credentialsPath)
        : await readCredentialsToken(this.cfg.credentialsPath ?? "~/.claude/.credentials.json");
      const token = envToken || fileCreds.token;

      if (!token) {
        accounts.push({
          id: spec.id,
          label: spec.label,
          plan: spec.plan ?? fileCreds.subscriptionType ?? null,
          active: accounts.length === 0,
          windows: [],
          error: "No Claude OAuth credentials found",
        });
        continue;
      }

      try {
        const usage = await this.fetchAccountUsage(spec.id, token, ctx.now.getTime());
        accounts.push({
          id: spec.id,
          label: spec.label,
          plan: spec.plan ?? fileCreds.subscriptionType ?? "Pro / Max",
          active: accounts.length === 0,
          windows: mapClaudeOAuthResponse(usage, `claude-${spec.id}`),
          updatedAt: ctx.now.toISOString(),
        });
      } catch (err) {
        accounts.push({
          id: spec.id,
          label: spec.label,
          plan: spec.plan ?? fileCreds.subscriptionType ?? null,
          active: accounts.length === 0,
          windows: [],
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const primary = accounts.find((a) => a.windows.length > 0) ?? accounts[0];
    if (!primary) return [];

    return [
      {
        id: "claude",
        name: "Claude",
        icon: "claude",
        source: "claude-oauth",
        plan: primary.plan ?? "Pro / Max",
        accountLabel: primary.label,
        status: deriveStatusFromWindows(primary.windows, primary.error),
        windows: primary.windows,
        accounts: accounts.length > 1 ? accounts : undefined,
        confidence: primary.windows.length > 0 ? "exact" : "unknown",
        error: primary.error ?? null,
        updatedAt: ctx.now.toISOString(),
      },
    ];
  }
}
