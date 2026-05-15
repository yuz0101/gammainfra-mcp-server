# GammaInfra MCP server — Claude Code

## Install

```bash
claude mcp add gammainfra \
  --env GAMMAINFRA_API_KEY=sk-gammainfra-... \
  -- npx -y @gammainfra/mcp-server
```

Verify with: `claude mcp list` — should show `gammainfra` with status `connected`.

## First test

Open a Claude Code session and prompt:

> Using the gammainfra tools, list all available models and tell me which one is the cheapest for chat-class workloads.

Claude should call `list_models`, inspect the catalog, and recommend `groq/llama-3.1-8b-instant` ($0.05 / $0.08 per 1M).

## Troubleshooting

- **"GAMMAINFRA_API_KEY environment variable is required" in logs** — the env var is not being passed to the spawned process. Re-run the `claude mcp add` command above with `--env`.
- **Tools don't appear after install** — `claude mcp restart gammainfra` or restart the whole Claude Code process.
- **401 errors on tool calls** — the API key was rejected. Verify at <https://gammainfra.com/dashboard>; regenerate if needed.
