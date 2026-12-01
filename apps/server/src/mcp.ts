import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { formatResetCountdown, type BoardSnapshot } from "@ai-usage-board/core";

export function createUsageMcpServer(getSnapshot: () => Promise<BoardSnapshot>): McpServer {
  const server = new McpServer({
    name: "ai-usage-board",
    version: "0.1.0",
  });

  server.tool(
    "get_usage",
    "Get real-time usage, remaining quota, and next reset time across all configured AI tools (Claude, Antigravity, Gemini, Cursor, Grok, Magic Patterns, etc.).",
    {
      provider: z
        .string()
        .optional()
        .describe("Optional provider ID filter, e.g. 'claude', 'antigravity', 'cursor'"),
    },
    async ({ provider }) => {
      const snap = await getSnapshot();
      const rows = provider
        ? snap.providers.filter((p) => p.id.toLowerCase() === provider.toLowerCase())
        : snap.providers;

      const summary = rows.map((p) => ({
        id: p.id,
        name: p.name,
        plan: p.plan,
        account: p.accountLabel,
        status: p.status,
        windows: p.windows.map((w) => ({
          label: w.label,
          model: w.model,
          usedPercent: w.usedPercent,
          availablePercent: w.availablePercent,
          used: w.used,
          limit: w.limit,
          available: w.available,
          unit: w.unit,
          resetsAt: w.resetsAt,
          resetsIn: formatResetCountdown(w.resetsAt),
        })),
        accounts: p.accounts?.map((a) => ({
          label: a.label,
          email: a.email,
          plan: a.plan,
          active: a.active,
          windows: a.windows.map((w) => ({
            label: w.label,
            usedPercent: w.usedPercent,
            availablePercent: w.availablePercent,
            resetsIn: formatResetCountdown(w.resetsAt),
          })),
        })),
        error: p.error,
      }));

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ generatedAt: snap.generatedAt, demoMode: snap.demoMode, providers: summary }, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    "best_tool_with_headroom",
    "Find which AI tool or model currently has the most available quota headroom before hitting limits.",
    {},
    async () => {
      const snap = await getSnapshot();
      const ranked = snap.providers
        .filter((p) => p.windows.length > 0 && p.status !== "error")
        .map((p) => {
          const minAvailable = Math.min(...p.windows.filter((w) => !w.idle).map((w) => w.availablePercent));
          return {
            id: p.id,
            name: p.name,
            plan: p.plan,
            tightestAvailablePercent: Number.isFinite(minAvailable) ? minAvailable : 100,
            windows: p.windows.map((w) => ({
              label: w.label,
              model: w.model,
              availablePercent: w.availablePercent,
              resetsIn: formatResetCountdown(w.resetsAt),
            })),
          };
        })
        .sort((a, b) => b.tightestAvailablePercent - a.tightestAvailablePercent);

      return {
        content: [{ type: "text", text: JSON.stringify(ranked, null, 2) }],
      };
    }
  );

  return server;
}
