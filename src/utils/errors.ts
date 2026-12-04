import { toast } from "@/components/ui/toast";

export type ApiErrorCode =
  | "NETWORK"
  | "TIMEOUT"
  | "RATE_LIMIT"
  | "NOT_FOUND"
  | "BAD_REQUEST"
  | "SERVER"
  | "ABORTED"
  | "UNKNOWN";

export type ErrorContext =
  | "home"
  | "genre"
  | "catalog"
  | "anime"
  | "episodes"
  | "search"
  | "server"
  | "general";

export class ApiError extends Error {
  public readonly code: ApiErrorCode;
  public readonly status?: number;
  public readonly retryable: boolean;
  public readonly errors?: Array<{ message?: string; status?: number }>;

  constructor(
    message: string,
    options?: {
      code?: ApiErrorCode;
      status?: number;
      retryable?: boolean;
      errors?: Array<{ message?: string; status?: number }>;
    }
  ) {
    super(message);
    this.name = "ApiError";
    this.code = options?.code ?? "UNKNOWN";
    this.status = options?.status;
    this.retryable = options?.retryable ?? false;
    this.errors = options?.errors;
  }
}

export function isAbortError(error: unknown): boolean {
  if (error instanceof ApiError && error.code === "ABORTED") return true;
  if (error instanceof DOMException && error.name === "AbortError") return true;
  if (error instanceof Error && error.name === "AbortError") return true;
  return false;
}

export function getFriendlyErrorMessage(
  error: unknown,
  context: ErrorContext = "general"
): string {
  if (isAbortError(error)) return "";

  if (error instanceof ApiError) {
    if (error.code === "RATE_LIMIT" || error.status === 429) {
      return "Too many requests right now. Please wait a moment and try again.";
    }
    if (error.code === "NETWORK" || error.code === "TIMEOUT") {
      return "Unable to connect right now. Please check your connection and try again.";
    }
    if (error.code === "NOT_FOUND" || error.status === 404) {
      return "We couldn't find that anime right now.";
    }
  }

  switch (context) {
    case "episodes":
      return "Could not load episodes right now. Please try again later.";
    case "search":
      return "Search is temporarily unavailable. Please try again.";
    case "server":
      return "This server isn't working right now. Please try another server.";
    case "genre":
      return "Unable to load genre anime right now. Please try again later.";
    case "catalog":
      return "Unable to load anime list right now. Please try again later.";
    case "anime":
      return "Could not load anime details right now. Please try again later.";
    case "home":
      return "Anime service is temporarily down. Please refresh in a moment.";
    default:
      return "Something went wrong. Please try again.";
  }
}

export function notifyApiError(
  error: unknown,
  context: ErrorContext = "general"
): string {
  if (isAbortError(error)) return "";
  const friendlyMessage = getFriendlyErrorMessage(error, context);
  if (friendlyMessage) {
    toast.error(friendlyMessage);
  }
  return friendlyMessage;
}
