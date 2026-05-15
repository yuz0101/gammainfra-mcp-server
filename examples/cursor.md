# GammaInfra MCP server — Cursor

## Install

Edit `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "gammainfra": {
      "command": "npx",
      "args": ["-y", "@gammainfra/mcp-server"],
      "env": { "GAMMAINFRA_API_KEY": "sk-gammainfra-..." }
    }
  }
}
```

Reload Cursor (Cmd+Shift+P → "Reload Window") or quit and relaunch. The `gammainfra` server should appear under Settings → MCP with a green dot indicating it's connected.

## First test

Open Cursor's chat panel (Cmd+L) and prompt:

> Check the gammainfra status — is anthropic operational right now? Use the get_status tool.

Cursor's agent should call `get_status`, return the overall health field plus the `providers.anthropic` entry with its `state` (`operational` / `degraded` / `outage`) and live `p50_latency_ms`. It should also report the gateway's 24h request count.

## Troubleshooting

- **`gammainfra` shows as failed/red under Settings → MCP** — open the Cursor logs (Cmd+Shift+P → "Developer: Open Logs Folder" → look for `mcp.log`) and search for `gammainfra`. Most boot failures are a missing or malformed `env.GAMMAINFRA_API_KEY` in `~/.cursor/mcp.json`.
- **Tools don't show up in the agent's available tools list** — make sure the `mcpServers` block is at the top level of `~/.cursor/mcp.json` (Cursor does NOT read MCP config from `settings.json`). After editing, reload the window.
- **401 errors on tool calls** — the API key was rejected. Verify at <https://gammainfra.com/dashboard>; regenerate if needed and update `~/.cursor/mcp.json`.
