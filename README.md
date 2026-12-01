# AI Usage Board

One clean, real-time board for all your AI subscriptions: **Claude** (5-hour, weekly, Opus/Sonnet, multi-account), **Antigravity** (per-model pools), **Gemini**, **Cursor**, **Grok**, **Magic Patterns**, and any custom HTTP or manual tool.

Built on top of **[steipete/CodexBar](https://github.com/steipete/CodexBar)** as the primary data engine, with cross-platform native adapters, a clean web + mobile PWA table UI, an **MCP server** (stdio & HTTP), and a **Tauri v2** desktop tray shell.

## Quick Start (Demo Mode)

Preview the UI immediately with sample data:

```bash
npm install
npm run build
npm run demo
```

Then open **http://127.0.0.1:4321**.

## Live Mode (with CodexBar on macOS / Linux)

1. Install [CodexBar](https://github.com/steipete/CodexBar) (`brew install steipete/tap/codexbar` or `brew install --cask codexbar`).
2. Copy `config.example.yaml` to `config.yaml` and customize your plans/accounts.
3. Optional: install the bundled Magic Patterns plugin into CodexBar:
   ```bash
   mkdir -p ~/.config/codexbar/providers
   cp plugins/codexbar/magicpatterns.ts ~/.config/codexbar/providers/
   ```
4. Start the hub:
   ```bash
   npm start -w @ai-usage-board/server
   ```

## Mobile Companion (iOS / Android PWA)

1. Set `AI_USAGE_BOARD_TOKEN` to a strong secret and bind `host: 0.0.0.0` (ideally over [Tailscale](https://tailscale.com)).
2. Open the URL on iOS Safari or Android Chrome and tap **Add to Home Screen**.
3. Tap **Token** in the top-right to save your bearer token.

## MCP Server

Connect Claude Desktop, Cursor, or Antigravity so your agents can check remaining quota (`get_usage`, `best_tool_with_headroom`):

- **Streamable HTTP**: `http://127.0.0.1:4321/mcp`
- **Stdio**:
  ```json
  {
    "mcpServers": {
      "ai-usage-board": {
        "command": "node",
        "args": ["/path/to/ai-usage-board/apps/server/dist/mcp-stdio.js"]
      }
    }
  }
  ```

## License

MIT
