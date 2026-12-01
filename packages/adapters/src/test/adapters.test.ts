import assert from "node:assert/strict";
import test from "node:test";
import {
  extractDotPath,
  MagicPatternsAdapter,
  mapClaudeOAuthResponse,
  mapCodexBarSnapshot,
  type CodexBarDashboardSnapshot,
} from "../index.js";

test("mapCodexBarSnapshot maps providers, windows, and multi-account rows", () => {
  const fixture: CodexBarDashboardSnapshot = {
    schemaVersion: 1,
    generatedAt: "2026-11-30T12:00:00Z",
    providers: [
      {
        id: "claude",
        name: "Claude",
        enabled: true,
        source: "oauth",
        identity: { accountEmail: "me@example.com", plan: "Max 5x" },
        windows: [
          { kind: "primary", label: "5h Session", usedPercent: 42, remainingPercent: 58, resetAt: "2026-11-30T15:00:00Z" },
          { kind: "secondary", label: "Weekly", usedPercent: 60, remainingPercent: 40, resetAt: "2026-12-04T00:00:00Z" },
        ],
        accounts: [
          {
            id: "acc-1",
            label: "Personal",
            active: true,
            identity: { accountEmail: "me@example.com", plan: "Max 5x" },
            windows: [{ kind: "primary", label: "5h", usedPercent: 42, remainingPercent: 58 }],
          },
          {
            id: "acc-2",
            label: "Work",
            active: false,
            identity: { accountEmail: "work@co.com", plan: "Pro" },
            windows: [{ kind: "primary", label: "5h", usedPercent: 10, remainingPercent: 90 }],
          },
        ],
      },
      {
        id: "cursor",
        name: "Cursor",
        enabled: false,
        windows: [],
      },
    ],
  };

  const rows = mapCodexBarSnapshot(fixture);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, "claude");
  assert.equal(rows[0].plan, "Max 5x");
  assert.equal(rows[0].windows.length, 2);
  assert.equal(rows[0].accounts?.length, 2);
});

test("mapClaudeOAuthResponse maps 5h, 7d, opus, and sonnet windows", () => {
  const windows = mapClaudeOAuthResponse({
    five_hour: { utilization: 33, resets_at: "2026-11-30T16:00:00Z" },
    seven_day: { utilization: 55, resets_at: "2026-12-03T00:00:00Z" },
    seven_day_opus: { utilization: 70, resets_at: "2026-12-03T00:00:00Z" },
    seven_day_sonnet: { utilization: 25, resets_at: "2026-12-03T00:00:00Z" },
  });
  assert.equal(windows.length, 4);
  assert.equal(windows[2].label, "Weekly (Opus)");
  assert.equal(windows[2].usedPercent, 70);
  assert.equal(windows[2].availablePercent, 30);
});

test("MagicPatternsAdapter supports live manual credit updates", async () => {
  const adapter = new MagicPatternsAdapter({
    enabled: true,
    plan: "Starter",
    usedCredits: 100,
    monthlyLimit: 1000,
  });
  adapter.setOverride({ usedCredits: 450 });
  const [row] = await adapter.fetch({ now: new Date("2026-11-30T12:00:00Z") });
  assert.equal(row.windows[0].used, 450);
  assert.equal(row.windows[0].available, 550);
  assert.equal(row.windows[0].usedPercent, 45);
});

test("extractDotPath reads nested JSON fields", () => {
  const data = { billing: { credits: { used: 120, limit: 500 } } };
  assert.equal(extractDotPath(data, "billing.credits.used"), 120);
  assert.equal(extractDotPath(data, "billing.missing.field"), undefined);
});
