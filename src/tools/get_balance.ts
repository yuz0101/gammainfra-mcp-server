import { z } from "zod";
import { GammaInfraClient, GammaInfraApiError } from "../client.js";
import { formatError, type McpToolResult } from "./list_models.js";

export const getBalanceInputSchema = z.object({}).strict();
export type GetBalanceInput = z.infer<typeof getBalanceInputSchema>;

export const getBalanceTool = {
  name: "get_balance",
  description:
    "Return the authenticated customer's GammaInfra balances: managed (USD), BYOK (USD if enrolled), and currency. BYOK balance is reported inline as an error string if the BYOK endpoint fails (e.g., customer has no BYOK enrollment). No parameters.",
  inputSchema: getBalanceInputSchema,
};

interface BalanceResponse {
  balance_usd: number;
  currency: string;
}

export async function getBalanceHandler(
  _input: GetBalanceInput,
  client: GammaInfraClient
): Promise<McpToolResult> {
  try {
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
