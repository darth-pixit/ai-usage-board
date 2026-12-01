import {
  buildWindow,
  deriveStatusFromWindows,
  nextMonthlyResetISO,
  type AdapterContext,
  type CustomHttpProviderConfig,
  type ManualProviderConfig,
  type ProviderAdapter,
  type ProviderRow,
} from "@ai-usage-board/core";

export function extractDotPath(obj: unknown, dotPath: string | undefined): unknown {
  if (!dotPath || obj == null) return undefined;
  const parts = dotPath.split(".");
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

export class CustomHttpAdapter implements ProviderAdapter {
  readonly id: string;
  readonly name: string;

  constructor(private readonly cfg: CustomHttpProviderConfig) {
    this.id = cfg.id;
    this.name = cfg.name;
  }

  async fetch(ctx: AdapterContext): Promise<ProviderRow[]> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(this.cfg.headers ?? {}),
    };

    if (this.cfg.secretEnv) {
      const secret = process.env[this.cfg.secretEnv];
      if (!secret) {
        return [
          {
            id: this.cfg.id,
            name: this.cfg.name,
            icon: this.cfg.icon ?? this.cfg.id,
            source: "custom-http",
            plan: this.cfg.plan ?? null,
            accountLabel: this.cfg.accountLabel ?? null,
            status: "error",
            windows: [],
            confidence: "unknown",
            error: `Missing environment variable ${this.cfg.secretEnv}`,
            updatedAt: ctx.now.toISOString(),
          },
        ];
      }
      if (this.cfg.secretHeader) {
        headers[this.cfg.secretHeader] = secret;
      } else {
        headers["Authorization"] = `Bearer ${secret}`;
      }
    }

    const res = await fetch(this.cfg.url, {
      method: this.cfg.method ?? "GET",
      headers,
      body: this.cfg.body ? JSON.stringify(this.cfg.body) : undefined,
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`${this.cfg.name} HTTP ${res.status}`);
    }

    const json = (await res.json()) as unknown;

    let plan = this.cfg.plan ?? null;
    const windows = this.cfg.mappings.map((m) => {
      if (m.planPath && !plan) {
        const p = extractDotPath(json, m.planPath);
        if (typeof p === "string") plan = p;
      }
      const usedRaw = extractDotPath(json, m.usedPath);
      const limitRaw = extractDotPath(json, m.limitPath);
      const pctRaw = extractDotPath(json, m.usedPercentPath);
      const resetRaw = extractDotPath(json, m.resetsAtPath);

      return buildWindow({
        id: `${this.cfg.id}-${m.id}`,
        label: m.label,
        model: m.model,
        windowMinutes: m.windowMinutes ?? null,
        used: typeof usedRaw === "number" ? usedRaw : null,
        limit: typeof limitRaw === "number" ? limitRaw : null,
        usedPercent: typeof pctRaw === "number" ? pctRaw : null,
        unit: m.unit ?? "percent",
        resetsAt: typeof resetRaw === "string" ? resetRaw : null,
      });
    });

    return [
      {
        id: this.cfg.id,
        name: this.cfg.name,
        icon: this.cfg.icon ?? this.cfg.id,
        source: "custom-http",
        plan,
        accountLabel: this.cfg.accountLabel ?? null,
        status: deriveStatusFromWindows(windows),
        windows,
        confidence: "exact",
        updatedAt: ctx.now.toISOString(),
      },
    ];
  }
}

export class ManualAdapter implements ProviderAdapter {
  readonly id: string;
  readonly name: string;

  private overrides = new Map<string, { used: number; limit?: number }>();

  constructor(private readonly cfg: ManualProviderConfig) {
    this.id = cfg.id;
    this.name = cfg.name;
  }

  setWindowOverride(windowId: string, used: number, limit?: number): void {
    this.overrides.set(windowId, { used, limit });
  }

  async fetch(ctx: AdapterContext): Promise<ProviderRow[]> {
    const windows = this.cfg.windows.map((w) => {
      const ov = this.overrides.get(w.id);
      const resetsAt =
        w.resetsAt ??
        (w.billingDayOfMonth ? nextMonthlyResetISO(w.billingDayOfMonth, ctx.now) : null);
      return buildWindow({
        id: w.id,
        label: w.label,
        model: w.model,
        windowMinutes: w.windowMinutes ?? null,
        used: ov?.used ?? w.used,
        limit: ov?.limit ?? w.limit,
        unit: w.unit,
        resetsAt,
        resetDescription: w.resetDescription ?? null,
      });
    });

    return [
      {
        id: this.cfg.id,
        name: this.cfg.name,
        icon: this.cfg.icon ?? this.cfg.id,
        source: "manual",
        plan: this.cfg.plan,
        accountLabel: this.cfg.accountLabel ?? null,
        status: deriveStatusFromWindows(windows),
        windows,
        cost: this.cfg.cost ?? null,
        confidence: "manual",
        editable: true,
        updatedAt: ctx.now.toISOString(),
      },
    ];
  }
}
