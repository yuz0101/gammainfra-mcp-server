import { describe, it, expect, vi } from "vitest";
import { GammaInfraClient, GammaInfraApiError } from "../src/client.js";

describe("GammaInfraClient", () => {
  it("uses the default base URL when none is provided", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );

    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    await client.request("GET", "/models");

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.gammainfra.com/v1/models",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({
          Authorization: "Bearer sk-gammainfra-test",
        }),
      })
    );
  });
});

describe("GammaInfraClient — body and headers", () => {
  it("serializes JSON body and sets Content-Type", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 200 })
    );

    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    await client.request("POST", "/chat/completions", { model: "gammainfra/auto" });

    const callArgs = fetchMock.mock.calls[0];
    expect(callArgs[1].method).toBe("POST");
    expect(callArgs[1].headers["Content-Type"]).toBe("application/json");
    expect(callArgs[1].body).toBe('{"model":"gammainfra/auto"}');
  });

  it("forwards extra headers like X-GammaInfra-Cost-Quality", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 200 })
    );

    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    await client.request("POST", "/chat/completions", {}, {
      "X-GammaInfra-Cost-Quality": "0.3",
    });

    expect(fetchMock.mock.calls[0][1].headers["X-GammaInfra-Cost-Quality"]).toBe("0.3");
  });

  it("returns response headers lowercased on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          "X-GammaInfra-Provider": "openai",
          "X-GammaInfra-Cost-USD": "0.000043",
        },
      })
    );

    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    const res = await client.request("GET", "/models");
    expect(res.headers["x-gammainfra-provider"]).toBe("openai");
    expect(res.headers["x-gammainfra-cost-usd"]).toBe("0.000043");
  });
});

describe("GammaInfraClient — error handling", () => {
  it("throws GammaInfraApiError on 4xx with the parsed envelope", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            message: "Insufficient credits",
            code: "insufficient_credits",
            request_id: "req_abc123",
          },
        }),
        { status: 402, headers: { "content-type": "application/json" } }
      )
    );

    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    await expect(client.request("POST", "/chat/completions", {})).rejects.toMatchObject({
      name: "GammaInfraApiError",
      status: 402,
      code: "insufficient_credits",
      message: "Insufficient credits",
      requestId: "req_abc123",
    });
  });

  it("throws GammaInfraApiError on 5xx with a generic message", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("", { status: 503 })
    );

    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    await expect(client.request("GET", "/models")).rejects.toMatchObject({
      name: "GammaInfraApiError",
      status: 503,
    });
  });

  it("rejects empty apiKey at construction", () => {
    expect(
      () => new GammaInfraClient({ apiKey: "", fetchImpl: fetch })
    ).toThrow(/apiKey is required/);
  });
});
