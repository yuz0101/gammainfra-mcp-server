import { describe, it, expect, vi } from "vitest";
import { GammaInfraClient } from "../../src/client.js";
import { getStatusHandler } from "../../src/tools/get_status.js";

describe("get_status tool", () => {
  it("returns the public status payload from /v1/status", async () => {
    const status = {
      overall: "operational",
      providers: {
        openai: { state: "operational", latency_ms_p50: 420 },
        anthropic: { state: "operational", latency_ms_p50: 510 },
      },
      requests_24h: 12,
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(status), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    const result = await getStatusHandler({}, client);

    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0].text);
    expect(payload).toEqual(status);
  });

  it("surfaces network errors as MCP errors", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    const result = await getStatusHandler({}, client);

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/fetch failed/);
  });
});
