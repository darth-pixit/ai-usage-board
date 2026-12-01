import {
  buildWindow,
  deriveStatusFromWindows,
  nextMonthlyResetISO,
  type AdapterContext,
  type BoardConfig,
  type LimitWindow,
  type ProviderAdapter,
  type ProviderRow,
} from "@ai-usage-board/core";

export interface MagicPatternsOverride {
  usedCredits?: number;
  monthlyLimit?: number;
  rolloverCredits?: number;
  plan?: string;
}

export class MagicPatternsAdapter implements ProviderAdapter {
  readonly id = "magicpatterns";
  readonly name = "Magic Patterns";

  private override: MagicPatternsOverride = {};

  constructor(private readonly cfg: NonNullable<BoardConfig["magicpatterns"]>) {}

  setOverride(next: MagicPatternsOverride): void {
    this.override = { ...this.override, ...next };
  }

  async fetch(ctx: AdapterContext): Promise<ProviderRow[]> {
    const plan = this.override.plan ?? this.cfg.plan ?? "Starter";
    const monthlyLimit = this.override.monthlyLimit ?? this.cfg.monthlyLimit ?? 1000;
    const usedCredits = this.override.usedCredits ?? this.cfg.usedCredits ?? 0;
    const rolloverCredits = this.override.rolloverCredits ?? this.cfg.rolloverCredits ?? 0;
    const billingDay = this.cfg.billingDayOfMonth ?? 1;
    const resetsAt = nextMonthlyResetISO(billingDay, ctx.now);

    const windows: LimitWindow[] = [
      buildWindow({
        id: "mp-monthly",
        label: "Monthly Credits",
        windowMinutes: 43200,
        used: usedCredits,
        limit: monthlyLimit,
        unit: "credits",
        resetsAt,
      }),
    ];

    if (rolloverCredits > 0) {
      windows.push(
        buildWindow({
          id: "mp-rollover",
          label: "Rollover Credits",
          windowMinutes: 43200,
          used: 0,
          limit: rolloverCredits,
          unit: "credits",
          resetsAt,
        })
      );
    }

    return [
      {
        id: "magicpatterns",
        name: "Magic Patterns",
        icon: "magicpatterns",
        source: "manual",
        plan,
        accountLabel: this.cfg.accountLabel ?? "Workspace",
        status: deriveStatusFromWindows(windows),
        windows,
        confidence: "manual",
        editable: true,
        updatedAt: ctx.now.toISOString(),
      },
    ];
  }
}
