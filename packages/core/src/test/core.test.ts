import assert from "node:assert/strict";
import test from "node:test";
import { buildWindow, createDemoSnapshot, formatResetCountdown } from "../index.js";

test("buildWindow computes available and percentages", () => {
  const w = buildWindow({
    id: "test",
    label: "Test",
    used: 250,
    limit: 1000,
    unit: "credits",
  });
  assert.equal(w.usedPercent, 25);
  assert.equal(w.availablePercent, 75);
  assert.equal(w.available, 750);
});

test("createDemoSnapshot includes all six target providers", () => {
  const snap = createDemoSnapshot(new Date("2026-11-30T12:00:00Z"));
  const ids = snap.providers.map((p) => p.id);
  for (const expected of ["claude", "antigravity", "gemini", "cursor", "grok", "magicpatterns"]) {
    assert.ok(ids.includes(expected), `missing ${expected}`);
  }
  const claude = snap.providers.find((p) => p.id === "claude");
  assert.ok(claude?.accounts && claude.accounts.length >= 2);
});

test("formatResetCountdown formats relative hours and days", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  assert.equal(formatResetCountdown("2026-11-30T14:30:00Z", now), "in 2h 30m");
  assert.equal(formatResetCountdown("2026-12-02T15:00:00Z", now), "in 2d 3h");
});
