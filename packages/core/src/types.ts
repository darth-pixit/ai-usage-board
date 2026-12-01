export type DataConfidence = "exact" | "estimated" | "percentOnly" | "manual" | "unknown";

export type WindowUnit = "percent" | "credits" | "requests" | "USD" | "tokens";

export type ProviderStatusLevel = "ok" | "warning" | "critical" | "error" | "unknown";

export interface LimitWindow {
  id: string;
  /** Human label, e.g. "5-Hour Session", "Weekly (All Models)", "Weekly (Opus)", "Gemini 3 Pro" */
  label: string;
  /** Optional model or pool name if this window is model-specific */
  model?: string;
  /** Duration of the window in minutes (e.g. 300 for 5h, 10080 for 7d, 43200 for 30d) */
  windowMinutes?: number | null;
  /** Percentage used (0..100) */
  usedPercent: number;
  /** Percentage available (0..100) */
  availablePercent: number;
  /** Absolute used amount if known */
  used?: number | null;
  /** Absolute limit if known */
  limit?: number | null;
  /** Absolute available if known */
  available?: number | null;
  /** Unit for used/limit/available */
  unit: WindowUnit;
  /** ISO-8601 timestamp for next reset */
  resetsAt?: string | null;
  /** Human-readable reset fallback when timestamp isn't available */
  resetDescription?: string | null;
  /** True when the provider reports this pool is idle / unused */
  idle?: boolean;
}

export interface CostSummary {
  usedUSD?: number | null;
  limitUSD?: number | null;
  balanceUSD?: number | null;
  todayUSD?: number | null;
  last30DaysUSD?: number | null;
  periodLabel?: string | null;
}

export interface AccountEntry {
  id: string;
  label: string;
  email?: string | null;
  plan?: string | null;
  active?: boolean;
  windows: LimitWindow[];
  cost?: CostSummary | null;
  error?: string | null;
  updatedAt?: string | null;
}

export interface ProviderRow {
  /** Canonical provider ID, e.g. "claude", "gemini", "antigravity", "cursor", "grok", "magicpatterns" */
  id: string;
  /** Display name, e.g. "Claude", "Antigravity" */
  name: string;
  /** Icon key matching frontend SVG registry */
  icon: string;
  /** Data source label, e.g. "codexbar", "claude-oauth", "manual", "custom-http" */
  source: string;
  /** Primary plan name, e.g. "Max 5x", "Pro", "Starter" */
  plan?: string | null;
  /** Primary account label or email */
  accountLabel?: string | null;
  /** Status indicator */
  status: ProviderStatusLevel;
  statusMessage?: string | null;
  /** Primary + per-model limit windows */
  windows: LimitWindow[];
  /** Optional multi-account breakdown */
  accounts?: AccountEntry[];
  /** Optional spend/balance summary */
  cost?: CostSummary | null;
  /** How trustworthy the numbers are */
  confidence: DataConfidence;
  /** Whether user can edit this provider's manual usage in UI */
  editable?: boolean;
  /** Error message if last fetch failed */
  error?: string | null;
  /** ISO-8601 timestamp of last successful fetch */
  updatedAt: string;
}

export interface BoardSnapshot {
  schemaVersion: 1;
  generatedAt: string;
  demoMode: boolean;
  providers: ProviderRow[];
}

export interface AdapterContext {
  now: Date;
  logger?: (msg: string) => void;
}

export interface ProviderAdapter {
  readonly id: string;
  readonly name: string;
  fetch(ctx: AdapterContext): Promise<ProviderRow[]>;
}

export interface ManualProviderConfig {
  id: string;
  name: string;
  icon?: string;
  plan: string;
  accountLabel?: string;
  windows: Array<{
    id: string;
    label: string;
    model?: string;
    used: number;
    limit: number;
    unit: WindowUnit;
    windowMinutes?: number;
    billingDayOfMonth?: number;
    resetsAt?: string;
    resetDescription?: string;
  }>;
  cost?: CostSummary;
}

export interface CustomHttpProviderConfig {
  id: string;
  name: string;
  icon?: string;
  plan?: string;
  accountLabel?: string;
  url: string;
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  /** Env var name holding bearer token or API key */
  secretEnv?: string;
  /** Header name for secretEnv (default: Authorization: Bearer <val>) */
  secretHeader?: string;
  body?: unknown;
  /** Dot-path mappings from JSON response */
  mappings: Array<{
    id: string;
    label: string;
    model?: string;
    unit?: WindowUnit;
    usedPath?: string;
    limitPath?: string;
    usedPercentPath?: string;
    resetsAtPath?: string;
    planPath?: string;
    windowMinutes?: number;
  }>;
}

export interface BoardConfig {
  server?: {
    host?: string;
    port?: number;
    refreshIntervalSeconds?: number;
    authTokenEnv?: string;
  };
  codexbar?: {
    enabled?: boolean;
    mode?: "cli" | "serve";
    cliPath?: string;
    serveUrl?: string;
    serveTokenEnv?: string;
    allAccounts?: boolean;
    includeProviders?: string[];
  };
  claudeNative?: {
    enabled?: boolean;
    credentialsPath?: string;
    accounts?: Array<{
      id: string;
      label: string;
      tokenEnv?: string;
      credentialsPath?: string;
      plan?: string;
    }>;
  };
  magicpatterns?: {
    enabled?: boolean;
    plan?: string;
    accountLabel?: string;
    usedCredits?: number;
    monthlyLimit?: number;
    rolloverCredits?: number;
    billingDayOfMonth?: number;
    cookieEnv?: string;
  };
  customHttp?: CustomHttpProviderConfig[];
  manual?: ManualProviderConfig[];
}
