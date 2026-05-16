export interface GammaInfraClientOptions {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  userAgent?: string;
  timeoutMs?: number;
}

export interface GammaInfraResponse<T> {
  data: T;
  headers: Record<string, string>;
  status: number;
}

export class GammaInfraApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | null,
    message: string,
    public readonly requestId: string | null = null
  ) {
    super(message);
    this.name = "GammaInfraApiError";
  }
}

const DEFAULT_BASE_URL = "https://api.gammainfra.com/v1";
const DEFAULT_TIMEOUT_MS = 600_000;

export class GammaInfraClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly userAgent: string;
  private readonly timeoutMs: number;

  constructor(opts: GammaInfraClientOptions) {
    if (!opts.apiKey) {
      throw new Error("GammaInfraClient: apiKey is required");
    }
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.userAgent = opts.userAgent ?? "gammainfra-mcp-server";
    this.timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async request<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
    extraHeaders?: Record<string, string>,
    timeoutMs?: number
  ): Promise<GammaInfraResponse<T>> {
    if (extraHeaders) {
      for (const [k, v] of Object.entries(extraHeaders)) {
        if (/[\r\n]/.test(v)) {
          throw new Error(`GammaInfraClient: invalid header value for ${k}`);
        }
      }
    }

    if (path.includes("://")) {
      throw new Error(
        `GammaInfraClient.request: path must be relative, got ${path}`
      );
    }

    const url = `${this.baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
    const headers: Record<string, string> = {
      ...extraHeaders,
      Authorization: `Bearer ${this.apiKey}`,
      "User-Agent": this.userAgent,
    };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const effectiveTimeout = timeoutMs ?? this.timeoutMs;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort(
        new Error(`GammaInfraClient: request timed out after ${effectiveTimeout}ms`)
      );
    }, effectiveTimeout);

    try {
      const response = await this.fetchImpl(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        responseHeaders[key.toLowerCase()] = value;
      });

      const text = await response.text();
      let parsed: unknown = undefined;
      if (text.length > 0) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = text;
        }
      }

      if (!response.ok) {
        const errorObj =
          parsed && typeof parsed === "object" && "error" in parsed
            ? (parsed as { error: { message?: string; code?: string; request_id?: string } }).error
            : null;
        throw new GammaInfraApiError(
          response.status,
          errorObj?.code ?? null,
          errorObj?.message ??
            (typeof parsed === "string" ? parsed : `HTTP ${response.status}`),
          errorObj?.request_id ?? responseHeaders["x-gammainfra-request-id"] ?? null
        );
      }

      return {
        data: parsed as T,
        headers: responseHeaders,
        status: response.status,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
