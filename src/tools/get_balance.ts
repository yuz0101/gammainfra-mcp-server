import { z } from "zod";
import { GammaInfraClient, GammaInfraApiError } from "../client.js";
import { formatError, type McpToolResult } from "./result.js";

export const getBalanceInputSchema = z
  .object({
    include_byok: z
      .boolean()
      .optional()
      .default(false)
      .describe(
        "Also fetch the BYOK (bring-your-own-key) balance. Off by default to avoid an extra request — and a guaranteed 404 — for customers without BYOK enrollment. When false, byok_balance_usd is null with no byok_error."
      ),
  })
  .strict();
export type GetBalanceInput = z.infer<typeof getBalanceInputSchema>;

export const getBalanceTool = {
  name: "get_balance",
  description:
    "Return the authenticated customer's GammaInfra balances: managed (USD) and currency. Pass include_byok=true to also fetch the BYOK (USD if enrolled) balance; when omitted, byok_balance_usd is null and no BYOK request is made. With include_byok=true, BYOK is reported inline as a byok_error string if the BYOK endpoint fails (e.g., customer has no BYOK enrollment).",
  inputSchema: getBalanceInputSchema,
};

interface BalanceResponse {
  balance_usd: number;
  currency: string;
}

export async function getBalanceHandler(
  input: GetBalanceInput,
  client: GammaInfraClient
): Promise<McpToolResult> {
  try {
    if (!input.include_byok) {
      const managed = await client.request<BalanceResponse>(
        "GET",
        "/billing/balance"
      );
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                managed_balance_usd: managed.data.balance_usd,
                byok_balance_usd: null,
                currency: managed.data.currency,
              },
              null,
              2
            ),
          },
        ],
      };
    }

    const [managedResult, byokResult] = await Promise.allSettled([
      client.request<BalanceResponse>("GET", "/billing/balance"),
      client.request<BalanceResponse>("GET", "/billing/byok/balance"),
    ]);

    if (managedResult.status === "rejected") {
      return formatError(managedResult.reason);
    }

    const payload: Record<string, unknown> = {
      managed_balance_usd: managedResult.value.data.balance_usd,
      byok_balance_usd: null,
      currency: managedResult.value.data.currency,
    };

    if (byokResult.status === "fulfilled") {
      payload.byok_balance_usd = byokResult.value.data.balance_usd;
    } else {
      const err = byokResult.reason;
      payload.byok_error =
        err instanceof GammaInfraApiError
          ? `${err.message} (HTTP ${err.status})`
          : err instanceof Error
            ? err.message
            : String(err);
    }

    return {
      content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    };
  } catch (err) {
    return formatError(err);
  }
}
