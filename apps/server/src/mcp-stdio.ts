import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { BoardEngine, loadBoardConfig } from "@ai-usage-board/adapters";
import { createUsageMcpServer } from "./mcp.js";

async function main() {
  const demoMode = process.env.AI_USAGE_BOARD_DEMO === "1";
  const config = await loadBoardConfig();
  const engine = new BoardEngine(config, demoMode);
  const server = createUsageMcpServer(() => engine.collect());
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("MCP stdio server error:", err);
  process.exit(1);
});
