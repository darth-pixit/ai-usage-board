// CodexBar local provider plugin for Magic Patterns.
// Drop into ~/.config/codexbar/providers/magicpatterns.ts
// Note: Magic Patterns' v3 API only exposes design generation & health check
// (no public credits balance endpoint yet). This plugin verifies your API key
// against /api/v3/health and tracks your configured monthly allowance.

defineProvider({
  id: "magicpatterns",
  name: "Magic Patterns",
  icon: { monogram: "MP", tint: "#8B5CF6" },
  endpoints: ["https://api.magicpatterns.com"],
  auth: { type: "header", header: "x-mp-api-key", secret: "API_KEY" },
  dashboardURL: "https://www.magicpatterns.com/settings/billing",
  capabilities: ["http-status"],
  settings: [
    {
      key: "API_KEY",
      title: "Magic Patterns API key",
      subtitle: "Settings → API Keys (mp_live_...)",
      type: "secure",
    },
    {
      key: "PLAN_NAME",
      title: "Plan",
      subtitle: "Free (100), Starter (1000), or Business (5000)",
      type: "plain",
    },
    {
      key: "MONTHLY_LIMIT",
      title: "Monthly credits",
      subtitle: "Default: 1000",
      type: "plain",
    },
    {
      key: "USED_CREDITS",
      title: "Used credits",
      subtitle: "Current cycle credits used",
      type: "plain",
    },
  ],
  async fetchUsage(ctx) {
    const res = await ctx.http.getJSON("https://api.magicpatterns.com/api/v3/health");
    if (res.status === 401) {
      throw ctx.fail.authenticationExpired("Invalid Magic Patterns API key");
    }
    if (res.status !== 200) {
      throw ctx.fail.providerUnavailable(`Magic Patterns health returned HTTP ${res.status}`);
    }

    const plan = ctx.settings.get("PLAN_NAME") || "Starter";
    const limit = Number(ctx.settings.get("MONTHLY_LIMIT") || "1000") || 1000;
    const used = Number(ctx.settings.get("USED_CREDITS") || "0") || 0;
    const resetsAt = ctx.date.addMonths(ctx.date.now(), 1, ctx.env.timeZone);

    return {
      primary: {
        title: "Monthly Credits",
        usedPercent: ctx.pct(used, limit),
        quotaLimit: limit,
        quotaUnit: "credits",
        windowMinutes: 43200,
        resetsAt,
      },
      identity: {
        loginMethod: plan,
      },
      dataConfidence: "estimated",
      details: [
        {
          title: "Workspace Credits",
          rows: [
            { label: "Plan", value: plan },
            { label: "Used", value: `${used} / ${limit} credits`, progress: Math.min(1, used / limit) },
            { label: "API Key", value: "Verified (v3/health OK)" },
          ],
        },
      ],
    };
  },
});
