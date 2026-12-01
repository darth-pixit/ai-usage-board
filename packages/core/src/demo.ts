import { buildWindow, deriveStatusFromWindows } from "./format.js";
import type { BoardSnapshot, ProviderRow } from "./types.js";

function hoursFromNow(now: Date, hours: number): string {
  return new Date(now.getTime() + hours * 3600 * 1000).toISOString();
}

function daysFromNow(now: Date, days: number): string {
  return new Date(now.getTime() + days * 24 * 3600 * 1000).toISOString();
}

export function createDemoSnapshot(now = new Date()): BoardSnapshot {
  const claudePersonalWindows = [
    buildWindow({
      id: "claude-5h",
      label: "5-Hour Session",
      windowMinutes: 300,
      usedPercent: 38,
      resetsAt: hoursFromNow(now, 2.4),
    }),
    buildWindow({
      id: "claude-7d",
      label: "Weekly (All Models)",
      windowMinutes: 10080,
      usedPercent: 62,
      resetsAt: daysFromNow(now, 3.2),
    }),
    buildWindow({
      id: "claude-7d-opus",
      label: "Weekly (Opus)",
      model: "claude-opus-4.5",
      windowMinutes: 10080,
      usedPercent: 44,
      resetsAt: daysFromNow(now, 3.2),
    }),
    buildWindow({
      id: "claude-7d-sonnet",
      label: "Weekly (Sonnet)",
      model: "claude-sonnet-4.5",
      windowMinutes: 10080,
      usedPercent: 71,
      resetsAt: daysFromNow(now, 3.2),
    }),
  ];

  const claudeWorkWindows = [
    buildWindow({
      id: "claude-work-5h",
      label: "5-Hour Session",
      windowMinutes: 300,
      usedPercent: 14,
      resetsAt: hoursFromNow(now, 4.1),
    }),
    buildWindow({
      id: "claude-work-7d",
      label: "Weekly (All Models)",
      windowMinutes: 10080,
      usedPercent: 28,
      resetsAt: daysFromNow(now, 5.0),
    }),
  ];

  const geminiWindows = [
    buildWindow({
      id: "gemini-daily",
      label: "Daily Quota (Pro)",
      model: "gemini-3-pro",
      windowMinutes: 1440,
      used: 410,
      limit: 1000,
      unit: "requests",
      resetsAt: hoursFromNow(now, 8.5),
    }),
    buildWindow({
      id: "gemini-flash",
      label: "Flash Pool",
      model: "gemini-3-flash",
      windowMinutes: 1440,
      usedPercent: 18,
      resetsAt: hoursFromNow(now, 8.5),
    }),
  ];

  const antigravityWindows = [
    buildWindow({
      id: "agy-gemini-pro",
      label: "Gemini 3 Pro",
      model: "gemini-3-pro-high",
      windowMinutes: 300,
      usedPercent: 32,
      resetsAt: hoursFromNow(now, 3.7),
    }),
    buildWindow({
      id: "agy-claude",
      label: "Claude Sonnet / Opus",
      model: "claude-4.5-sonnet",
      windowMinutes: 300,
      usedPercent: 81,
      resetsAt: hoursFromNow(now, 1.5),
    }),
    buildWindow({
      id: "agy-gpt-oss",
      label: "GPT-OSS 120B",
      model: "gpt-oss-120b",
      windowMinutes: 300,
      usedPercent: 10,
      resetsAt: hoursFromNow(now, 4.8),
    }),
  ];

  const cursorWindows = [
    buildWindow({
      id: "cursor-fast",
      label: "Fast Requests",
      windowMinutes: 43200,
      used: 342,
      limit: 500,
      unit: "requests",
      resetsAt: daysFromNow(now, 11),
    }),
    buildWindow({
      id: "cursor-ondemand",
      label: "On-Demand Spend Cap",
      windowMinutes: 43200,
      used: 12.4,
      limit: 50,
      unit: "USD",
      resetsAt: daysFromNow(now, 11),
    }),
  ];

  const grokWindows = [
    buildWindow({
      id: "grok-2h",
      label: "2-Hour Chat Window",
      model: "grok-4",
      windowMinutes: 120,
      usedPercent: 25,
      resetsAt: hoursFromNow(now, 1.2),
    }),
    buildWindow({
      id: "grok-deepsearch",
      label: "DeepSearch Daily",
      windowMinutes: 1440,
      used: 6,
      limit: 30,
      unit: "requests",
      resetsAt: hoursFromNow(now, 10),
    }),
  ];

  const magicPatternsWindows = [
    buildWindow({
      id: "mp-monthly",
      label: "Monthly Credits",
      windowMinutes: 43200,
      used: 340,
      limit: 1000,
      unit: "credits",
      resetsAt: daysFromNow(now, 14),
    }),
    buildWindow({
      id: "mp-rollover",
      label: "Rollover Pool",
      windowMinutes: 43200,
      used: 45,
      limit: 180,
      unit: "credits",
      resetsAt: daysFromNow(now, 14),
    }),
  ];

  const nowIso = now.toISOString();

  const providers: ProviderRow[] = [
    {
      id: "claude",
      name: "Claude",
      icon: "claude",
      source: "demo (codexbar / oauth)",
      plan: "Max 5x",
      accountLabel: "personal@example.com",
      status: deriveStatusFromWindows(claudePersonalWindows),
      windows: claudePersonalWindows,
      accounts: [
        {
          id: "claude-personal",
          label: "Personal",
          email: "personal@example.com",
          plan: "Max 5x",
          active: true,
          windows: claudePersonalWindows,
          updatedAt: nowIso,
        },
        {
          id: "claude-work",
          label: "Work",
          email: "dev@company.com",
          plan: "Pro",
          active: false,
          windows: claudeWorkWindows,
          updatedAt: nowIso,
        },
      ],
      cost: { todayUSD: 4.82, last30DaysUSD: 94.15, periodLabel: "API equiv." },
      confidence: "exact",
      updatedAt: nowIso,
    },
    {
      id: "antigravity",
      name: "Antigravity",
      icon: "antigravity",
      source: "demo (codexbar)",
      plan: "Google AI Pro",
      accountLabel: "personal@gmail.com",
      status: deriveStatusFromWindows(antigravityWindows),
      windows: antigravityWindows,
      confidence: "exact",
      updatedAt: nowIso,
    },
    {
      id: "gemini",
      name: "Gemini",
      icon: "gemini",
      source: "demo (codexbar / cli)",
      plan: "Gemini Code Assist",
      accountLabel: "personal@gmail.com",
      status: deriveStatusFromWindows(geminiWindows),
      windows: geminiWindows,
      confidence: "exact",
      updatedAt: nowIso,
    },
    {
      id: "cursor",
      name: "Cursor",
      icon: "cursor",
      source: "demo (codexbar)",
      plan: "Pro",
      accountLabel: "personal@example.com",
      status: deriveStatusFromWindows(cursorWindows),
      windows: cursorWindows,
      cost: { usedUSD: 12.4, limitUSD: 50, periodLabel: "On-demand" },
      confidence: "exact",
      updatedAt: nowIso,
    },
    {
      id: "grok",
      name: "Grok",
      icon: "grok",
      source: "demo (codexbar)",
      plan: "SuperGrok",
      accountLabel: "@handle",
      status: deriveStatusFromWindows(grokWindows),
      windows: grokWindows,
      confidence: "estimated",
      updatedAt: nowIso,
    },
    {
      id: "magicpatterns",
      name: "Magic Patterns",
      icon: "magicpatterns",
      source: "demo (manual)",
      plan: "Starter",
      accountLabel: "Design Workspace",
      status: deriveStatusFromWindows(magicPatternsWindows),
      windows: magicPatternsWindows,
      confidence: "manual",
      editable: true,
      updatedAt: nowIso,
    },
  ];

  return {
    schemaVersion: 1,
    generatedAt: nowIso,
    demoMode: true,
    providers,
  };
}
