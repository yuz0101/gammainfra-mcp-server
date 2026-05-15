# GammaInfra MCP server — Claude Desktop

## Install

Edit `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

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

Restart Claude Desktop. The "GammaInfra" server should appear in the tools menu (look for the slider/hammer icon in the chat composer).

## First test

Open a new conversation in Claude Desktop and prompt:

> Use `gammainfra/cheap` via the gammainfra chat_completions tool to summarize this paragraph in one sentence: "The Model Context Protocol (MCP) is an open standard for connecting AI assistants to external systems. It defines a JSON-RPC interface for tools, resources, and prompts, and is supported by a growing list of AI clients."

Claude should call `chat_completions` with `model: "gammainfra/cheap"`, return a one-sentence summary, and surface the `routing_meta` showing which provider actually served (likely Groq or Mistral Small) along with the request cost in USD.

## Troubleshooting

- **Server doesn't appear in the tools menu after a restart** — confirm the JSON is valid (a stray trailing comma will silently disable the whole `mcpServers` block). On macOS, check the Claude Desktop logs at `~/Library/Logs/Claude/mcp*.log` for boot errors from the `npx` invocation.
- **"GAMMAINFRA_API_KEY environment variable is required" in the MCP logs** — the `env` block is missing or the key is empty. Edit `claude_desktop_config.json`, verify the `env` map, and restart Claude Desktop completely (quit, don't just close the window).
- **401 errors on tool calls** — the API key was rejected. Verify the key is active at <https://gammainfra.com/dashboard>; regenerate if it was revoked.
