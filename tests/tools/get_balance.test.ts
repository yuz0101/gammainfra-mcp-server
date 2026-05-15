import { describe, it, expect, vi } from "vitest";
import { GammaInfraClient } from "../../src/client.js";
import { getBalanceHandler } from "../../src/tools/get_balance.js";

describe("get_balance tool", () => {
  it("returns combined managed + BYOK balances", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/billing/balance")) {
        return new Response(
          JSON.stringify({ balance_usd: 12.34, currency: "USD" }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.endsWith("/billing/byok/balance")) {
        return new Response(
          JSON.stringify({ balance_usd: 5.67, currency: "USD" }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response("", { status: 404 });
    });

    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const result = await getBalanceHandler({}, client);

    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0].text);
    expect(payload).toEqual({
      managed_balance_usd: 12.34,
      byok_balance_usd: 5.67,
      currency: "USD",
    });
  });

  it("returns managed balance and reports BYOK error inline when BYOK endpoint fails", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/billing/balance")) {
        return new Response(
          JSON.stringify({ balance_usd: 12.34, currency: "USD" }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({ error: { message: "BYOK not enrolled", code: "byok_disabled" } }),
        { status: 404, headers: { "content-type": "application/json" } }
      );
    });

    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const result = await getBalanceHandler({}, client);

    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0].text);
    expect(payload.managed_balance_usd).toBe(12.34);
    expect(payload.byok_balance_usd).toBeNull();
    expect(payload.byok_error).toMatch(/BYOK not enrolled/);
  });
});
