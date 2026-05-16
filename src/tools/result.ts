import { GammaInfraApiError } from "../client.js";

export interface McpToolResult {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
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
