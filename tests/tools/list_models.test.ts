import { describe, it, expect, vi } from "vitest";
import { GammaInfraClient } from "../../src/client.js";
import { listModelsHandler } from "../../src/tools/list_models.js";

describe("list_models tool", () => {
  it("returns the model catalog from /v1/models as JSON text", async () => {
    const catalog = {
      object: "list",
      data: [
        {
          id: "openai/gpt-5-mini",
          object: "model",
          owned_by: "openai",
          input_cost_per_1k: 0.00025,
          output_cost_per_1k: 0.002,
          supports_tools: true,
          supports_vision: false,
        },
      ],
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(catalog), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    const result = await listModelsHandler({}, client);

    expect(result.isError).toBeFalsy();
    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe("text");
    const payload = JSON.parse(result.content[0].text);
    expect(payload).toEqual(catalog);
  });

  it("returns an MCP error response when the API call fails", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("", { status: 503 })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    const result = await listModelsHandler({}, client);

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/503/);
  });
});
