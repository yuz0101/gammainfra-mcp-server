# GammaInfra MCP server — Cline (VS Code)

## Install

Open Cline's settings (gear icon → MCP Servers tab) and add:

```json
{
  "gammainfra": {
    "command": "npx",
    "args": ["-y", "@gammainfra/mcp-server"],
    "env": { "GAMMAINFRA_API_KEY": "sk-gammainfra-..." },
    "disabled": false
  }
}
```

Save and Cline will hot-reload the MCP servers. The `gammainfra` entry should appear in the MCP Servers list with a green status indicator.

## First test

Open a Cline chat and prompt:

> How much credit do I have left on gammainfra? Use the get_balance tool.

Cline should call `get_balance` and report back the `managed_balance_usd` figure. If you've enrolled BYOK keys at <https://gammainfra.com/dashboard>, it'll also surface `byok_balance_usd`; otherwise that field is `null` and a `byok_error` explains the cause (typically "no BYOK keys enrolled").

## Troubleshooting

- **`gammainfra` shows a red error icon in the MCP Servers list** — click into the entry to view the spawn log. The most common boot failure is a missing `env.GAMMAINFRA_API_KEY` value. Edit the JSON, save, and Cline will retry automatically.
- **Tools don't appear in Cline's tool list even though the server is green** — toggle `disabled: true` then back to `false` to force a clean reconnect, or run "Cline: Restart MCP Servers" from the VS Code command palette.
- **401 errors on tool calls** — the API key was rejected. Verify at <https://gammainfra.com/dashboard>; regenerate if needed and paste the new key into Cline's MCP settings.
