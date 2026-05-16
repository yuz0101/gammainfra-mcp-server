import { describe, it, expect, vi } from "vitest";
import { GammaInfraClient } from "../../src/client.js";
import {
  getBalanceHandler,
  getBalanceInputSchema,
} from "../../src/tools/get_balance.js";

describe("get_balance tool", () => {
  it("does not call the BYOK endpoint by default", async () => {
    const calledUrls: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      calledUrls.push(url);
      if (url.endsWith("/billing/balance")) {
        return new Response(
          JSON.stringify({ balance_usd: 12.34, currency: "USD" }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response("", { status: 404 });
    });

    const client = new GammaInfraClient({
      apiKey: "sk-gammainfra-test",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const result = await getBalanceHandler(
      getBalanceInputSchema.parse({}),
      client
    );

    expect(result.isError).toBeFalsy();
    expect(calledUrls.some((u) => u.includes("/byok/"))).toBe(false);
    const payload = JSON.parse(result.content[0].text);
    expect(payload).toEqual({
      managed_balance_usd: 12.34,
      byok_balance_usd: null,
      currency: "USD",
    });
    expect(payload.byok_error).toBeUndefined();
  });

  it("returns combined managed + BYOK balances when include_byok is true", async () => {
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

    const result = await getBalanceHandler(
      getBalanceInputSchema.parse({ include_byok: true }),
      client
    );

    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0].text);
    expect(payload).toEqual({
      managed_balance_usd: 12.34,
      byok_balance_usd: 5.67,
      currency: "USD",
    });
  });

  it("returns managed balance and reports BYOK error inline when include_byok is true but BYOK endpoint fails", async () => {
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

    const result = await getBalanceHandler(
      getBalanceInputSchema.parse({ include_byok: true }),
      client
    );

    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0].text);
    expect(payload.managed_balance_usd).toBe(12.34);
    expect(payload.byok_balance_usd).toBeNull();
    expect(payload.byok_error).toMatch(/BYOK not enrolled/);
  });

  it("rejects unknown input fields (strict schema invariant)", () => {
    const result = getBalanceInputSchema.safeParse({ include_byok: true, foo: 1 });
    expect(result.success).toBe(false);
  });
});
