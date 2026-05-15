import { z } from "zod";
import { GammaInfraClient } from "../client.js";
import { formatError, type McpToolResult } from "./list_models.js";

export const getStatusInputSchema = z.object({}).strict();
export type GetStatusInput = z.infer<typeof getStatusInputSchema>;

export const getStatusTool = {
  name: "get_status",
  description:
    "Return GammaInfra's current health: overall state, per-provider health (latency p50 + state), and 24-hour request count. Useful before kicking off a long agent loop. No parameters.",
  inputSchema: getStatusInputSchema,
};

export async function getStatusHandler(
  _input: GetStatusInput,
  client: GammaInfraClient
): Promise<McpToolResult> {
  try {
    const res = await client.request<unknown>("GET", "/status");
    return {
      content: [{ type: "text", text: JSON.stringify(res.data, null, 2) }],
    };
  } catch (err) {
    return formatError(err);
  }
}
