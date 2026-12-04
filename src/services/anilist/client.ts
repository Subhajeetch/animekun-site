import config from "@/config/app.config";
import { ApiError, isAbortError } from "@/utils/errors";

interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message?: string; status?: number }>;
}

export interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  retries?: number;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiError("Request cancelled", { code: "ABORTED" }));
      return;
    }

    const onAbort = () => {
      clearTimeout(timer);
      reject(new ApiError("Request cancelled", { code: "ABORTED" }));
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function fetchWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs: number,
  callerSignal?: AbortSignal
): Promise<Response> {
  if (callerSignal?.aborted) {
    throw new ApiError("Request cancelled", { code: "ABORTED" });
  }

  const controller = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => controller.abort();
  callerSignal?.addEventListener("abort", onCallerAbort, { once: true });

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } catch (err) {
    if (callerSignal?.aborted) {
      throw new ApiError("Request cancelled", { code: "ABORTED" });
    }
    if (timedOut || isAbortError(err)) {
      throw new ApiError("Upstream request timed out", {
        code: "TIMEOUT",
        retryable: true,
      });
    }
    throw new ApiError(
      err instanceof Error ? err.message : "Network request failed",
      { code: "NETWORK", retryable: true }
    );
  } finally {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener("abort", onCallerAbort);
  }
}

export async function postToAniList<T>(
  query: string,
  variables: Record<string, unknown> = {},
  options: RequestOptions = {}
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? config.ANILIST.TIMEOUT_MS;
  const maxAttempts = Math.max(1, options.retries ?? config.ANILIST.RETRY_COUNT);
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetchWithTimeout(
        config.ANILIST.URI,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ query, variables }),
        },
        timeoutMs,
        options.signal
      );

      if (!response.ok) {
        if (response.status === 404) {
          throw new ApiError("Resource not found", {
            code: "NOT_FOUND",
            status: 404,
            retryable: false,
          });
        }
        if (response.status === 429) {
          throw new ApiError("Rate limited by AniList", {
            code: "RATE_LIMIT",
            status: 429,
            retryable: true,
          });
        }
        if (response.status >= 500) {
          throw new ApiError(`AniList returned HTTP ${response.status}`, {
            code: "SERVER",
            status: response.status,
            retryable: true,
          });
        }
        throw new ApiError(`AniList returned HTTP ${response.status}`, {
          code: "BAD_REQUEST",
          status: response.status,
          retryable: false,
        });
      }

      let payload: GraphQLResponse<T>;
      try {
        payload = (await response.json()) as GraphQLResponse<T>;
      } catch {
        throw new ApiError("Invalid JSON received from AniList", {
          code: "SERVER",
          retryable: false,
        });
      }

      if (payload.errors?.length) {
        const first = payload.errors[0]!;
        if (first.status === 404) {
          throw new ApiError(first.message ?? "Anime not found", {
            code: "NOT_FOUND",
            status: 404,
            retryable: false,
            errors: payload.errors,
          });
        }
        if (first.status === 429) {
          throw new ApiError(first.message ?? "Rate limited by AniList", {
            code: "RATE_LIMIT",
            status: 429,
            retryable: true,
            errors: payload.errors,
          });
        }
        throw new ApiError(first.message ?? "AniList GraphQL error", {
          code: first.status && first.status < 500 ? "BAD_REQUEST" : "SERVER",
          status: first.status,
          retryable: false,
          errors: payload.errors,
        });
      }

      if (!payload.data) {
        throw new ApiError("Missing data in AniList response", {
          code: "SERVER",
          retryable: false,
        });
      }

      return payload.data;
    } catch (error) {
      lastError = error;
      if (isAbortError(error)) {
        throw error;
      }

      const canRetry =
        error instanceof ApiError &&
        error.retryable &&
        attempt < maxAttempts;

      if (!canRetry) break;

      await sleep(config.ANILIST.RETRY_DELAY_MS * attempt, options.signal);
    }
  }

  throw lastError instanceof ApiError
    ? lastError
    : new ApiError("AniList request failed", { code: "UNKNOWN" });
}
