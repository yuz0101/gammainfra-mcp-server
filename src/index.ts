#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type CallToolResult,
} from "@modelcontextprotocol/sdk/types.js";
import { zodToJsonSchema } from "zod-to-json-schema";
import { GammaInfraClient } from "./client.js";
import { VERSION } from "./version.js";
import {
  chatCompletionsTool,
  chatCompletionsHandler,
  chatCompletionsInputSchema,
} from "./tools/chat_completions.js";
import {
  listModelsTool,
  listModelsHandler,
  listModelsInputSchema,
} from "./tools/list_models.js";
import {
  getBalanceTool,
  getBalanceHandler,
  getBalanceInputSchema,
} from "./tools/get_balance.js";
import {
  getStatusTool,
  getStatusHandler,
  getStatusInputSchema,
} from "./tools/get_status.js";

const apiKey = process.env.GAMMAINFRA_API_KEY;
const baseUrl = process.env.GAMMAINFRA_BASE_URL;

if (!apiKey) {
  console.error(
    "gammainfra-mcp-server: GAMMAINFRA_API_KEY environment variable is required.\n" +
      "  Get a key at https://gammainfra.com/signup and set GAMMAINFRA_API_KEY=sk-gammainfra-...\n" +
      "  See README.md for client-specific config snippets."
  );
  process.exit(1);
}

const client = new GammaInfraClient({
  apiKey,
  baseUrl,
  userAgent: `gammainfra-mcp-server/${VERSION}`,
});

const server = new Server(
  { name: "@gammainfra/mcp-server", version: VERSION },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: chatCompletionsTool.name,
      description: chatCompletionsTool.description,
      inputSchema: zodToJsonSchema(chatCompletionsInputSchema) as Record<string, unknown>,
    },
    {
      name: listModelsTool.name,
      description: listModelsTool.description,
      inputSchema: zodToJsonSchema(listModelsInputSchema) as Record<string, unknown>,
    },
    {
      name: getBalanceTool.name,
      description: getBalanceTool.description,
      inputSchema: zodToJsonSchema(getBalanceInputSchema) as Record<string, unknown>,
    },
    {
      name: getStatusTool.name,
      description: getStatusTool.description,
      inputSchema: zodToJsonSchema(getStatusInputSchema) as Record<string, unknown>,
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request): Promise<CallToolResult> => {
  const { name, arguments: args } = request.params;
  const input = args ?? {};

  switch (name) {
    case chatCompletionsTool.name: {
      const parsed = chatCompletionsInputSchema.parse(input);
      return chatCompletionsHandler(parsed, client) as Promise<CallToolResult>;
    }
    case listModelsTool.name: {
      const parsed = listModelsInputSchema.parse(input);
      return listModelsHandler(parsed, client) as Promise<CallToolResult>;
    }
    case getBalanceTool.name: {
      const parsed = getBalanceInputSchema.parse(input);
      return getBalanceHandler(parsed, client) as Promise<CallToolResult>;
    }
    case getStatusTool.name: {
      const parsed = getStatusInputSchema.parse(input);
      return getStatusHandler(parsed, client) as Promise<CallToolResult>;
    }
    default:
      return {
        isError: true,
        content: [{ type: "text", text: `Unknown tool: ${name}` }],
      };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
