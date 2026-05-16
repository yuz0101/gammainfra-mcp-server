import { describe, it, expect, vi } from "vitest";
import { GammaInfraClient } from "../../src/client.js";
import { chatCompletionsHandler } from "../../src/tools/chat_completions.js";

describe("chat_completions tool", () => {
  it("forwards model + messages and returns response + routing_meta", async () => {
    const openaiResponse = {
      id: "chatcmpl-abc",
      object: "chat.completion",
      created: 1715731200,
      model: "openai/gpt-5-mini",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: "Hi!" },
          finish_reason: "stop",
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(openaiResponse), {
        status: 200,
        headers: {
          "content-type": "application/json",
          "X-GammaInfra-Provider": "openai",
          "X-GammaInfra-Endpoint": "openai/gpt-5-mini",
          "X-GammaInfra-Cost-USD": "0.000020",
          "X-GammaInfra-Input-Cost-USD": "0.0000025",
          "X-GammaInfra-Output-Cost-USD": "0.0000100",
          "X-GammaInfra-Router-Version": "v2",
          "X-GammaInfra-Logical-Model": "chat",
          "X-GammaInfra-Fallback-Chain": "openai",
          "X-GammaInfra-Attempted-Count": "1",
          "X-GammaInfra-Request-Id": "req_xyz",
        },
      })
    );

    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    const result = await chatCompletionsHandler(
      {
        model: "gammainfra/auto",
        messages: [{ role: "user", content: "hello" }],
      },
      client
    );

    expect(result.isError).toBeFalsy();

    const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sentBody.model).toBe("gammainfra/auto");
    expect(sentBody.messages).toEqual([{ role: "user", content: "hello" }]);
    expect(sentBody.stream).toBe(false);

    const payload = JSON.parse(result.content[0].text);
    expect(payload.response).toEqual(openaiResponse);
    expect(payload.routing_meta).toEqual({
      provider: "openai",
      endpoint: "openai/gpt-5-mini",
      cost_usd: 0.000020,
      input_cost_usd: 0.0000025,
      output_cost_usd: 0.0000100,
      router_version: "v2",
      logical_model: "chat",
      fallback_chain: ["openai"],
      attempted_count: 1,
      request_id: "req_xyz",
    });
  });

  it("includes conditional routing_meta fields when their headers are set", async () => {
    const openaiResponse = { id: "x", choices: [], usage: {} };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(openaiResponse), {
        status: 200,
        headers: {
          "content-type": "application/json",
          "X-GammaInfra-Provider": "openai",
          "X-GammaInfra-Fallback-Reason": "timeout",
          "X-GammaInfra-Cost-Quality-Applied": "0.3",
          "X-GammaInfra-Flags": "multimodal",
          "X-GammaInfra-Region-Used": "us-east-1",
        },
      })
    );

    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    const result = await chatCompletionsHandler(
      {
        model: "gammainfra/auto",
        messages: [{ role: "user", content: "test" }],
      },
      client
    );

    const payload = JSON.parse(result.content[0].text);
    expect(payload.routing_meta.fallback_reason).toBe("timeout");
    expect(payload.routing_meta.cost_quality_applied).toBe(0.3);
    expect(payload.routing_meta.flags).toBe("multimodal");
    expect(payload.routing_meta.region_used).toBe("us-east-1");
  });
});

import { chatCompletionsInputSchema } from "../../src/tools/chat_completions.js";

describe("chat_completions — header forwarding", () => {
  it("forwards cost_quality, max_latency_ms, preference, and region as headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    await chatCompletionsHandler(
      {
        model: "gammainfra/auto",
        messages: [{ role: "user", content: "test" }],
        cost_quality: 0.3,
        max_latency_ms: 5000,
        preference: "latency",
        region: "us",
      },
      client
    );

    const sentHeaders = fetchMock.mock.calls[0][1].headers;
    expect(sentHeaders["X-GammaInfra-Cost-Quality"]).toBe("0.3");
    expect(sentHeaders["X-GammaInfra-Max-Latency-Ms"]).toBe("5000");
    expect(sentHeaders["X-GammaInfra-Preference"]).toBe("latency");
    expect(sentHeaders["X-GammaInfra-Region"]).toBe("us");
  });

  it("forces stream=false in the request body even if not provided", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 200 })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    await chatCompletionsHandler(
      {
        model: "gammainfra/auto",
        messages: [{ role: "user", content: "test" }],
      },
      client
    );

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.stream).toBe(false);
  });

  it("enforces max_latency_ms as a hard client-side timeout", async () => {
    const fetchMock = vi.fn(
      (_url: string, opts: RequestInit) =>
        new Promise<Response>((_, reject) => {
          opts.signal?.addEventListener("abort", () =>
            reject((opts.signal as AbortSignal).reason)
          );
        })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const result = await chatCompletionsHandler(
      {
        model: "gammainfra/auto",
        messages: [{ role: "user", content: "hang" }],
        max_latency_ms: 60,
      },
      client
    );

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/timed out/);
  }, 1000);

  it("returns an MCP error on 402 insufficient credits", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { message: "Insufficient credits", code: "insufficient_credits" },
        }),
        { status: 402, headers: { "content-type": "application/json" } }
      )
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    const result = await chatCompletionsHandler(
      {
        model: "gammainfra/auto",
        messages: [{ role: "user", content: "test" }],
      },
      client
    );

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/insufficient_credits/);
  });
});

describe("chat_completions — schema validation", () => {
  it("rejects empty messages array", () => {
    const result = chatCompletionsInputSchema.safeParse({
      model: "gammainfra/auto",
      messages: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects out-of-range cost_quality", () => {
    const result = chatCompletionsInputSchema.safeParse({
      model: "gammainfra/auto",
      messages: [{ role: "user", content: "test" }],
      cost_quality: 1.5,
    });
    expect(result.success).toBe(false);
  });

  it("rejects max_latency_ms below 60", () => {
    const result = chatCompletionsInputSchema.safeParse({
      model: "gammainfra/auto",
      messages: [{ role: "user", content: "test" }],
      max_latency_ms: 30,
    });
    expect(result.success).toBe(false);
  });

  it("rejects unknown top-level fields (strict mode invariant)", () => {
    const result = chatCompletionsInputSchema.safeParse({
      model: "gammainfra/auto",
      messages: [{ role: "user", content: "test" }],
      stream: true,
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty region string", () => {
    const result = chatCompletionsInputSchema.safeParse({
      model: "gammainfra/auto",
      messages: [{ role: "user", content: "test" }],
      region: "",
    });
    expect(result.success).toBe(false);
  });
});
