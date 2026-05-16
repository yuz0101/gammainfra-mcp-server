import { z } from "zod";
import { GammaInfraClient } from "../client.js";
import { formatError, type McpToolResult } from "./result.js";

export const listModelsInputSchema = z.object({}).strict();
export type ListModelsInput = z.infer<typeof listModelsInputSchema>;

export const listModelsTool = {
  name: "list_models",
  description:
    "List every model available on GammaInfra with pricing and capability flags. Covers OpenAI, Anthropic, Google, Mistral, Groq, DeepSeek, xAI, and Amazon Bedrock today; plus the meta-models gammainfra/auto, gammainfra/fast, and gammainfra/cheap. No parameters.",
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
