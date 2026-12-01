import type { LimitWindow, ProviderRow, ProviderStatusLevel } from "./types.js";

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

export function buildWindow(input: {
  id: string;
  label: string;
  model?: string;
  windowMinutes?: number | null;
  used?: number | null;
  limit?: number | null;
  usedPercent?: number | null;
  unit?: LimitWindow["unit"];
  resetsAt?: string | null;
  resetDescription?: string | null;
  idle?: boolean;
}): LimitWindow {
  const unit = input.unit ?? "percent";
  let usedPercent = input.usedPercent ?? null;
  if (usedPercent === null && input.used != null && input.limit != null && input.limit > 0) {
    usedPercent = (input.used / input.limit) * 100;
  }
  const safeUsedPct = clampPercent(usedPercent ?? 0);
  const availablePercent = clampPercent(100 - safeUsedPct);
  const available =
    input.used != null && input.limit != null ? Math.max(0, input.limit - input.used) : null;

  return {
    id: input.id,
    label: input.label,
    model: input.model,
    windowMinutes: input.windowMinutes ?? null,
    usedPercent: safeUsedPct,
    availablePercent,
    used: input.used ?? null,
    limit: input.limit ?? null,
    available,
    unit,
    resetsAt: input.resetsAt ?? null,
    resetDescription: input.resetDescription ?? null,
    idle: input.idle,
  };
}

export function deriveStatusFromWindows(
  windows: LimitWindow[],
  error?: string | null
): ProviderStatusLevel {
  if (error) return "error";
  const active = windows.filter((w) => !w.idle);
  if (active.length === 0) return "unknown";
  const maxUsed = Math.max(...active.map((w) => w.usedPercent));
  if (maxUsed >= 90) return "critical";
  if (maxUsed >= 75) return "warning";
  return "ok";
}

export function formatResetCountdown(resetsAt: string | null | undefined, now = new Date()): string {
  if (!resetsAt) return "—";
  const target = new Date(resetsAt);
  if (Number.isNaN(target.getTime())) return resetsAt;
  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) return "Resetting now";
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `in ${days}d ${hours}h`;
  if (hours > 0) return `in ${hours}h ${minutes}m`;
  return `in ${minutes}m`;
}

export function nextMonthlyResetISO(billingDayOfMonth: number, now = new Date()): string {
  const day = Math.max(1, Math.min(28, Math.floor(billingDayOfMonth)));
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  let candidate = new Date(Date.UTC(year, month, day, 0, 0, 0));
  if (candidate.getTime() <= now.getTime()) {
    candidate = new Date(Date.UTC(year, month + 1, day, 0, 0, 0));
  }
  return candidate.toISOString();
}

export function getTightestWindow(row: ProviderRow): LimitWindow | null {
  const active = row.windows.filter((w) => !w.idle);
  if (active.length === 0) return null;
  return active.reduce((best, cur) => (cur.usedPercent > best.usedPercent ? cur : best));
}
