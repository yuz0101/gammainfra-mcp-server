import { z } from "zod";
import { GammaInfraClient } from "../client.js";
import { formatError, type McpToolResult } from "./result.js";

export const chatCompletionsInputSchema = z
  .object({
    model: z
      .string()
      .describe(
        "Model name. Use 'gammainfra/auto' to let the router pick, 'gammainfra/fast' for latency, 'gammainfra/cheap' for cost, or pin a specific provider/model like 'openai/gpt-5-mini' or 'anthropic/claude-opus-4-7'."
      ),
    messages: z
      .array(
        z.object({
          role: z.enum(["system", "user", "assistant", "tool"]),
          content: z.union([z.string(), z.array(z.any()), z.null()]),
          name: z.string().optional(),
          tool_call_id: z.string().optional(),
          tool_calls: z.array(z.any()).optional(),
        })
      )
      .min(1)
      .describe("Conversation messages in OpenAI shape."),
    temperature: z.number().min(0).max(2).optional(),
    max_tokens: z.number().int().positive().optional(),
    max_completion_tokens: z.number().int().positive().optional(),
    top_p: z.number().min(0).max(1).optional(),
    frequency_penalty: z.number().min(-2).max(2).optional(),
    presence_penalty: z.number().min(-2).max(2).optional(),
    response_format: z.any().optional(),
    tools: z.array(z.any()).optional(),
    tool_choice: z.any().optional(),
    cost_quality: z
      .number()
      .min(0)
      .max(1)
      .optional()
      .describe(
        "Continuous cost-vs-quality dial. 0.0 = pure quality, 1.0 = pure cost. Sent as X-GammaInfra-Cost-Quality header."
      ),
    max_latency_ms: z
      .number()
      .int()
      .min(60)
      .max(600_000)
      .optional()
      .describe(
        "Cap total wall-clock time (including fallback retries) in ms. Sent as X-GammaInfra-Max-Latency-Ms header."
      ),
    preference: z
      .enum(["quality", "cost", "latency"])
      .optional()
      .describe("Coarse routing preference. Sent as X-GammaInfra-Preference header."),
    region: z
      .string()
      .min(1)
      .optional()
      .describe(
        "Constrain endpoint region: 'us', 'eu', 'apac', or specific AWS region like 'us-east-1'. Sent as X-GammaInfra-Region header."
      ),
  })
  .strict();

export type ChatCompletionsInput = z.infer<typeof chatCompletionsInputSchema>;

export const chatCompletionsTool = {
  name: "chat_completions",
  description:
    "Send a chat completion request to GammaInfra and receive the model response plus routing metadata. Smart routing picks the best-fit model when model='gammainfra/auto'; pin a specific model like 'openai/gpt-5-mini' for direct dispatch. Returns the OpenAI-shape response in a 'response' field and routing decisions (provider, endpoint, cost in USD, router version, fallback chain) in a 'routing_meta' field. Streaming is not supported via MCP; the request always uses stream=false.",
  inputSchema: chatCompletionsInputSchema,
};

export async function chatCompletionsHandler(
  input: ChatCompletionsInput,
  client: GammaInfraClient
): Promise<McpToolResult> {
  const { cost_quality, max_latency_ms, preference, region, ...openaiBody } = input;

  const extraHeaders: Record<string, string> = {};
  if (cost_quality !== undefined) {
    extraHeaders["X-GammaInfra-Cost-Quality"] = String(cost_quality);
  }
  if (max_latency_ms !== undefined) {
    extraHeaders["X-GammaInfra-Max-Latency-Ms"] = String(max_latency_ms);
  }
  if (preference !== undefined) {
    extraHeaders["X-GammaInfra-Preference"] = preference;
  }
  if (region !== undefined) {
    extraHeaders["X-GammaInfra-Region"] = region;
  }

  const body = { ...openaiBody, stream: false };

  try {
    const res = await client.request<unknown>(
      "POST",
      "/chat/completions",
      body,
      extraHeaders,
      max_latency_ms
    );

    const routingMeta = extractRoutingMeta(res.headers);
    const payload = { response: res.data, routing_meta: routingMeta };

    return {
      content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    };
  } catch (err) {
    return formatError(err);
  }
}

function extractRoutingMeta(headers: Record<string, string>) {
  const fallbackChainRaw = headers["x-gammainfra-fallback-chain"];
  const attemptedCountRaw = headers["x-gammainfra-attempted-count"];
  const meta: Record<string, unknown> = {
    provider: headers["x-gammainfra-provider"] ?? null,
    endpoint: headers["x-gammainfra-endpoint"] ?? null,
    cost_usd: parseFloatOrNull(headers["x-gammainfra-cost-usd"]),
    input_cost_usd: parseFloatOrNull(headers["x-gammainfra-input-cost-usd"]),
    output_cost_usd: parseFloatOrNull(headers["x-gammainfra-output-cost-usd"]),
    router_version: headers["x-gammainfra-router-version"] ?? null,
    logical_model: headers["x-gammainfra-logical-model"] ?? null,
    fallback_chain: fallbackChainRaw
      ? fallbackChainRaw.split(",").map((s) => s.trim())
      : null,
    attempted_count: parseIntOrNull(attemptedCountRaw),
    request_id: headers["x-gammainfra-request-id"] ?? null,
  };
  const fallbackReason = headers["x-gammainfra-fallback-reason"];
  if (fallbackReason) meta.fallback_reason = fallbackReason;
  const costQualityApplied = headers["x-gammainfra-cost-quality-applied"];
  if (costQualityApplied) {
    meta.cost_quality_applied = parseFloatOrNull(costQualityApplied);
  }
  const flags = headers["x-gammainfra-flags"];
  if (flags) meta.flags = flags;
  const regionUsed = headers["x-gammainfra-region-used"];
  if (regionUsed) meta.region_used = regionUsed;
  return meta;
}

function parseFloatOrNull(value: string | undefined): number | null {
  if (value === undefined) return null;
  const parsed = parseFloat(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function parseIntOrNull(value: string | undefined): number | null {
  if (value === undefined) return null;
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? null : parsed;
}
