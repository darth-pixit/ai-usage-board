import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
import { BoardEngine, loadBoardConfig } from "@ai-usage-board/adapters";
import type { BoardSnapshot } from "@ai-usage-board/core";
import { createUsageMcpServer } from "./mcp.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function timingSafeTokenEqual(expected: string, provided: string): boolean {
  const a = crypto.createHash("sha256").update(expected).digest();
  const b = crypto.createHash("sha256").update(provided).digest();
  return crypto.timingSafeEqual(a, b);
}

async function main() {
  const demoMode = process.env.AI_USAGE_BOARD_DEMO === "1";
  const config = await loadBoardConfig();
  const engine = new BoardEngine(config, demoMode);

  const host = process.env.HOST ?? config.server?.host ?? "127.0.0.1";
  const port = Number(process.env.PORT ?? config.server?.port ?? 4321);
  const refreshSeconds = Number(
    process.env.REFRESH_SECONDS ?? config.server?.refreshIntervalSeconds ?? 60
  );

  const authEnv = config.server?.authTokenEnv ?? "AI_USAGE_BOARD_TOKEN";
  const authToken = process.env[authEnv] || process.env.AI_USAGE_BOARD_TOKEN || "";

  let cachedSnapshot: BoardSnapshot = await engine.collect();
  const listeners = new Set<(snap: BoardSnapshot) => void>();

  async function refresh(): Promise<BoardSnapshot> {
    cachedSnapshot = await engine.collect();
    for (const cb of listeners) {
      cb(cachedSnapshot);
    }
    return cachedSnapshot;
  }

  if (refreshSeconds > 0) {
    setInterval(() => {
      refresh().catch((err) => console.error("Background refresh error:", err));
    }, refreshSeconds * 1000).unref();
  }

  const app = new Hono();
  app.use("/api/*", cors());

  if (authToken) {
    app.use("/api/*", async (c, next) => {
      if (c.req.path === "/api/health") return next();
      const header = c.req.header("authorization") ?? "";
      const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
      if (!token || !timingSafeTokenEqual(authToken, token)) {
        return c.json({ error: "unauthorized" }, 401);
      }
      return next();
    });
  }

  app.get("/api/health", (c) =>
    c.json({
      status: "ok",
      demoMode,
      authRequired: Boolean(authToken),
      generatedAt: cachedSnapshot.generatedAt,
    })
  );

  app.get("/api/snapshot", (c) => {
    c.header("Cache-Control", "no-store");
    return c.json(cachedSnapshot);
  });

  app.post("/api/refresh", async (c) => {
    const snap = await refresh();
    return c.json(snap);
  });

  app.post("/api/providers/:id/manual", async (c) => {
    const id = c.req.param("id");
    const body = (await c.req.json()) as {
      usedCredits?: number;
      monthlyLimit?: number;
      rolloverCredits?: number;
      plan?: string;
      windowId?: string;
      used?: number;
      limit?: number;
    };

    if (id === "magicpatterns") {
      engine.updateMagicPatterns({
        usedCredits: body.usedCredits,
        monthlyLimit: body.monthlyLimit,
        rolloverCredits: body.rolloverCredits,
        plan: body.plan,
      });
    } else if (body.windowId && typeof body.used === "number") {
      const ok = engine.updateManualWindow(id, body.windowId, body.used, body.limit);
      if (!ok) return c.json({ error: "provider not editable" }, 404);
    } else {
      return c.json({ error: "invalid payload" }, 400);
    }

    const snap = await refresh();
    return c.json(snap);
  });

  app.get("/api/events", (c) => {
    return streamSSE(c, async (stream) => {
      await stream.writeSSE({ event: "snapshot", data: JSON.stringify(cachedSnapshot) });
      const onSnap = (snap: BoardSnapshot) => {
        void stream.writeSSE({ event: "snapshot", data: JSON.stringify(snap) });
      };
      listeners.add(onSnap);
      const keepalive = setInterval(() => {
        void stream.writeSSE({ event: "ping", data: "ok" });
      }, 25000);
      await new Promise<void>((resolve) => {
        stream.onAbort(() => {
          clearInterval(keepalive);
          listeners.delete(onSnap);
          resolve();
        });
      });
    });
  });

  app.all("/mcp", async (c) => {
    const mcpServer = createUsageMcpServer(async () => cachedSnapshot);
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await mcpServer.connect(transport);
    return transport.handleRequest(c.req.raw);
  });

  // Serve built web app
  const webDistCandidates = [
    path.resolve(__dirname, "../../web/dist"),
    path.resolve(process.cwd(), "apps/web/dist"),
  ];
  const webDist = webDistCandidates.find((p) => fs.existsSync(p));
  if (webDist) {
    app.use("/*", serveStatic({ root: path.relative(process.cwd(), webDist) || "." }));
    app.get("*", (c) => {
      const indexHtml = fs.readFileSync(path.join(webDist, "index.html"), "utf8");
      return c.html(indexHtml);
    });
  } else {
    app.get("/", (c) =>
      c.text("ai-usage-board API is running. Build @ai-usage-board/web to serve the UI.")
    );
  }

  console.log(
    `ai-usage-board listening on http://${host}:${port} (${demoMode ? "DEMO" : "LIVE"} mode)`
  );
  serve({ fetch: app.fetch, hostname: host, port });
}

main().catch((err) => {
  console.error("Server failed to start:", err);
  process.exit(1);
});
