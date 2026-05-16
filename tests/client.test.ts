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

  it("returns undefined data on 2xx with empty body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("", { status: 200 })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    const res = await client.request("GET", "/x");
    expect(res.data).toBeUndefined();
    expect(res.status).toBe(200);
  });

  it("uses raw text as the error message when body is non-JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("upstream timeout", { status: 502 })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    await expect(client.request("GET", "/x")).rejects.toMatchObject({
      status: 502,
      message: "upstream timeout",
    });
  });

  it("propagates network errors without wrapping in GammaInfraApiError", async () => {
    const netErr = new TypeError("fetch failed");
    const fetchMock = vi.fn().mockRejectedValue(netErr);
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    await expect(client.request("GET", "/x")).rejects.toBe(netErr);
  });
});

describe("GammaInfraClient — header safety", () => {
  it("does not allow extraHeaders to override Authorization", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 200 })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-real",
      fetchImpl: fetchMock,
    });

    await client.request("GET", "/x", undefined, {
      Authorization: "Bearer attacker",
    });

    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe(
      "Bearer sk-gammainfra-real"
    );
  });

  it("does not allow extraHeaders to override User-Agent", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 200 })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
      userAgent: "official-ua",
    });

    await client.request("GET", "/x", undefined, { "User-Agent": "attacker" });

    expect(fetchMock.mock.calls[0][1].headers["User-Agent"]).toBe("official-ua");
  });

  it("rejects extraHeaders values containing CR or LF", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 200 })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    await expect(
      client.request("GET", "/x", undefined, {
        "X-Bad": "value\r\nX-Admin: yes",
      })
    ).rejects.toThrow(/invalid header value/);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an absolute URL passed as path", async () => {
    const fetchMock = vi.fn();
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(
      client.request("GET", "https://other.example/foo")
    ).rejects.toThrow(/path must be relative/);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("GammaInfraClient — timeout", () => {
  it("passes an abort signal to fetch", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 200 })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
    });

    await client.request("GET", "/x");

    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it("aborts a request that exceeds the configured timeout", async () => {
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
      timeoutMs: 20,
    });

    await expect(client.request("GET", "/slow")).rejects.toThrow(/timed out/);
  }, 1000);

  it("does not abort a request that completes within the timeout", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );
    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock,
      timeoutMs: 10_000,
    });

    const res = await client.request("GET", "/fast");
    expect(res.status).toBe(200);
  });

  it("honors a per-request timeout override", async () => {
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
      timeoutMs: 600_000,
    });

    await expect(
      client.request("GET", "/slow", undefined, undefined, 20)
    ).rejects.toThrow(/timed out/);
  }, 1000);
});
