import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  buildWindow,
  deriveStatusFromWindows,
  type AccountEntry,
  type AdapterContext,
  type BoardConfig,
  type LimitWindow,
  type ProviderAdapter,
  type ProviderRow,
  type ProviderStatusLevel,
} from "@ai-usage-board/core";

const execFileAsync = promisify(execFile);

export interface CodexBarDashboardWindow {
  kind: string;
  label: string;
  usedPercent: number;
  remainingPercent: number;
  resetAt?: string | null;
  idle?: boolean;
}

export interface CodexBarDashboardAccount {
  id: string;
  label: string;
  active: boolean;
  identity?: {
    accountEmail?: string | null;
    plan?: string | null;
  } | null;
  windows: CodexBarDashboardWindow[];
  error?: string | null;
  updatedAt?: string | null;
}

export interface CodexBarDashboardProvider {
  id: string;
  name: string;
  enabled: boolean;
  source?: string;
  status?: {
    level: string;
    label: string;
    updatedAt?: string | null;
  } | null;
  identity?: {
    accountEmail?: string | null;
    plan?: string | null;
  } | null;
  windows?: CodexBarDashboardWindow[];
  credits?: {
    remaining: number;
    unit: string;
  } | null;
  cost?: {
    todayUSD?: number | null;
    last30DaysUSD?: number | null;
  } | null;
  error?: {
    code?: number;
    message: string;
    kind?: string;
  } | null;
  updatedAt?: string | null;
  accounts?: CodexBarDashboardAccount[] | null;
  accountsError?: string | null;
}

export interface CodexBarDashboardSnapshot {
  schemaVersion: number;
  generatedAt: string;
  providers: CodexBarDashboardProvider[];
}

function mapWindowMinutes(kind: string, label: string): number | null {
  const k = `${kind} ${label}`.toLowerCase();
  if (k.includes("5h") || k.includes("5-hour") || k.includes("session") || k.includes("primary")) {
    return 300;
  }
  if (k.includes("7d") || k.includes("weekly") || k.includes("week")) {
    return 10080;
  }
  if (k.includes("monthly") || k.includes("month")) {
    return 43200;
  }
  if (k.includes("daily") || k.includes("day")) {
    return 1440;
  }
  return null;
}

function mapWindows(providerId: string, windows: CodexBarDashboardWindow[] = []): LimitWindow[] {
  return windows.map((w, idx) =>
    buildWindow({
      id: `${providerId}-${w.kind || idx}-${idx}`,
      label: w.label || w.kind || `Window ${idx + 1}`,
      windowMinutes: mapWindowMinutes(w.kind || "", w.label || ""),
      usedPercent: w.usedPercent,
      unit: "percent",
      resetsAt: w.resetAt ?? null,
      idle: w.idle,
    })
  );
}

function mapStatus(
  provider: CodexBarDashboardProvider,
  windows: LimitWindow[]
): ProviderStatusLevel {
  if (provider.error?.message) return "error";
  const lvl = provider.status?.level?.toLowerCase();
  if (lvl === "critical" || lvl === "major" || lvl === "outage") return "critical";
  if (lvl === "warning" || lvl === "minor" || lvl === "degraded") return "warning";
  return deriveStatusFromWindows(windows);
}

export function mapCodexBarSnapshot(
  snapshot: CodexBarDashboardSnapshot,
  includeProviders?: string[]
): ProviderRow[] {
  const filterSet =
    includeProviders && includeProviders.length > 0
      ? new Set(includeProviders.map((s) => s.toLowerCase()))
      : null;

  return snapshot.providers
    .filter((p) => p.enabled !== false)
    .filter((p) => !filterSet || filterSet.has(p.id.toLowerCase()))
    .map((p): ProviderRow => {
      const windows = mapWindows(p.id, p.windows ?? []);
      if (p.credits) {
        windows.push(
          buildWindow({
            id: `${p.id}-credits`,
            label: "Credits Remaining",
            usedPercent: 0,
            unit: p.credits.unit?.toUpperCase() === "USD" ? "USD" : "credits",
            resetDescription: `${p.credits.remaining} ${p.credits.unit} remaining`,
          })
        );
      }

      const accounts: AccountEntry[] | undefined = p.accounts?.map((acc) => ({
        id: acc.id,
        label: acc.label,
        email: acc.identity?.accountEmail ?? null,
        plan: acc.identity?.plan ?? null,
        active: acc.active,
        windows: mapWindows(`${p.id}-${acc.id}`, acc.windows),
        error: acc.error ?? null,
        updatedAt: acc.updatedAt ?? null,
      }));

      return {
        id: p.id,
        name: p.name,
        icon: p.id,
        source: `codexbar${p.source ? ` (${p.source})` : ""}`,
        plan: p.identity?.plan ?? null,
        accountLabel: p.identity?.accountEmail ?? null,
        status: mapStatus(p, windows),
        statusMessage: p.status?.label ?? null,
        windows,
        accounts: accounts && accounts.length > 0 ? accounts : undefined,
        cost: p.cost
          ? {
              todayUSD: p.cost.todayUSD ?? null,
              last30DaysUSD: p.cost.last30DaysUSD ?? null,
              periodLabel: "Last 30d",
            }
          : null,
        confidence: "exact",
        error: p.error?.message ?? p.accountsError ?? null,
        updatedAt: p.updatedAt ?? snapshot.generatedAt,
      };
    });
}

export class CodexBarAdapter implements ProviderAdapter {
  readonly id = "codexbar";
  readonly name = "CodexBar";

  constructor(private readonly cfg: NonNullable<BoardConfig["codexbar"]>) {}

  async fetch(ctx: AdapterContext): Promise<ProviderRow[]> {
    const mode = this.cfg.mode ?? "cli";
    let raw: CodexBarDashboardSnapshot;

    if (mode === "serve") {
      const baseUrl = (this.cfg.serveUrl ?? "http://127.0.0.1:8080").replace(/\/$/, "");
      const headers: Record<string, string> = { Accept: "application/json" };
      const token = this.cfg.serveTokenEnv ? process.env[this.cfg.serveTokenEnv] : undefined;
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const res = await fetch(`${baseUrl}/dashboard/v1/snapshot`, {
        headers,
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) {
        throw new Error(`CodexBar serve returned HTTP ${res.status}`);
      }
      raw = (await res.json()) as CodexBarDashboardSnapshot;
    } else {
      const cli = this.cfg.cliPath ?? "codexbar";
      const args = ["dashboard"];
      if (this.cfg.allAccounts !== false) {
        args.push("--all-accounts");
      }
      const { stdout } = await execFileAsync(cli, args, {
        timeout: 25000,
        maxBuffer: 4 * 1024 * 1024,
      });
      raw = JSON.parse(stdout) as CodexBarDashboardSnapshot;
    }

    ctx.logger?.(`codexbar fetched ${raw.providers?.length ?? 0} providers`);
    return mapCodexBarSnapshot(raw, this.cfg.includeProviders);
  }
}
