import fs from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import {
  createDemoSnapshot,
  type BoardConfig,
  type BoardSnapshot,
  type ProviderAdapter,
  type ProviderRow,
} from "@ai-usage-board/core";
import { ClaudeNativeAdapter } from "./claude-native.js";
import { CodexBarAdapter } from "./codexbar.js";
import { CustomHttpAdapter, ManualAdapter } from "./custom-http.js";
import { MagicPatternsAdapter, type MagicPatternsOverride } from "./magicpatterns.js";

export async function loadBoardConfig(explicitPath?: string): Promise<BoardConfig> {
  const candidates = [
    explicitPath,
    process.env.AI_USAGE_BOARD_CONFIG,
    path.resolve(process.cwd(), "config.yaml"),
    path.resolve(process.cwd(), "config.json"),
  ].filter((p): p is string => Boolean(p));

  for (const file of candidates) {
    try {
      const content = await fs.readFile(file, "utf8");
      if (file.endsWith(".json")) {
        return JSON.parse(content) as BoardConfig;
      }
      return (YAML.parse(content) as BoardConfig) ?? {};
    } catch {
      // Try next candidate
    }
  }

  return {
    codexbar: { enabled: true, mode: "cli", allAccounts: true },
    magicpatterns: {
      enabled: true,
      plan: "Starter",
      usedCredits: 0,
      monthlyLimit: 1000,
      billingDayOfMonth: 1,
    },
  };
}

export class BoardEngine {
  private adapters: ProviderAdapter[] = [];
  private magicPatterns?: MagicPatternsAdapter;
  private manualAdapters = new Map<string, ManualAdapter>();
  private lastGoodRows = new Map<string, ProviderRow[]>();

  constructor(
    private readonly config: BoardConfig,
    private readonly demoMode: boolean
  ) {
    if (config.codexbar?.enabled !== false) {
      this.adapters.push(new CodexBarAdapter(config.codexbar ?? { enabled: true }));
    }
    if (config.claudeNative?.enabled) {
      this.adapters.push(new ClaudeNativeAdapter(config.claudeNative));
    }
    if (config.magicpatterns?.enabled !== false) {
      this.magicPatterns = new MagicPatternsAdapter(config.magicpatterns ?? { enabled: true });
      this.adapters.push(this.magicPatterns);
    }
    for (const httpCfg of config.customHttp ?? []) {
      this.adapters.push(new CustomHttpAdapter(httpCfg));
    }
    for (const manCfg of config.manual ?? []) {
      const adapter = new ManualAdapter(manCfg);
      this.manualAdapters.set(manCfg.id, adapter);
      this.adapters.push(adapter);
    }
  }

  updateMagicPatterns(override: MagicPatternsOverride): void {
    this.magicPatterns?.setOverride(override);
  }

  updateManualWindow(providerId: string, windowId: string, used: number, limit?: number): boolean {
    const adapter = this.manualAdapters.get(providerId);
    if (!adapter) return false;
    adapter.setWindowOverride(windowId, used, limit);
    return true;
  }

  async collect(now = new Date()): Promise<BoardSnapshot> {
    if (this.demoMode) {
      return createDemoSnapshot(now);
    }

    const settled = await Promise.allSettled(
      this.adapters.map(async (adapter) => {
        const rows = await adapter.fetch({ now });
        this.lastGoodRows.set(adapter.id, rows);
        return rows;
      })
    );

    const byId = new Map<string, ProviderRow>();
    settled.forEach((res, idx) => {
      const adapter = this.adapters[idx];
      if (res.status === "fulfilled") {
        for (const row of res.value) {
          byId.set(row.id, row);
        }
      } else {
        const prev = this.lastGoodRows.get(adapter.id);
        const errMsg = res.reason instanceof Error ? res.reason.message : String(res.reason);
        if (prev && prev.length > 0) {
          for (const row of prev) {
            byId.set(row.id, { ...row, status: "warning", error: `Stale (${errMsg})` });
          }
        } else if (adapter.id !== "codexbar") {
          byId.set(adapter.id, {
            id: adapter.id,
            name: adapter.name,
            icon: adapter.id,
            source: adapter.id,
            status: "error",
            windows: [],
            confidence: "unknown",
            error: errMsg,
            updatedAt: now.toISOString(),
          });
        }
      }
    });

    return {
      schemaVersion: 1,
      generatedAt: now.toISOString(),
      demoMode: false,
      providers: Array.from(byId.values()),
    };
  }
}
