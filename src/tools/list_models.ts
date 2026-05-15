import { z } from "zod";
import { GammaInfraClient, GammaInfraApiError } from "../client.js";

export const listModelsInputSchema = z.object({}).strict();
export type ListModelsInput = z.infer<typeof listModelsInputSchema>;

export interface McpToolResult {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
}

export const listModelsTool = {
  name: "list_models",
  description:
    "List every model available on GammaInfra with pricing and capability flags. Includes 22 customer-facing models across 8 providers (OpenAI, Anthropic, Google, Mistral, Groq, DeepSeek, xAI, Amazon Bedrock) plus 3 meta-models (gammainfra/auto, gammainfra/fast, gammainfra/cheap). No parameters.",
  inputSchema: listModelsInputSchema,
};

export async function listModelsHandler(
  _input: ListModelsInput,
  client: GammaInfraClient
): Promise<McpToolResult> {
  try {
    const res = await client.request<unknown>("GET", "/models");
    return {
      content: [{ type: "text", text: JSON.stringify(res.data, null, 2) }],
    };
  } catch (err) {
    return formatError(err);
  }
}

export function formatError(err: unknown): McpToolResult {
  if (err instanceof GammaInfraApiError) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `GammaInfra API error (HTTP ${err.status}${
            err.code ? `, code=${err.code}` : ""
          }): ${err.message}${err.requestId ? ` (request_id=${err.requestId})` : ""}`,
        },
      ],
    };
  }
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: `Unexpected error: ${err instanceof Error ? err.message : String(err)}`,
      },
    ],
  };
}
