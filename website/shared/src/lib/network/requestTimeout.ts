// Global request timeout — the ONE place request time limits are set.
//
// Every Supabase call (database/PostgREST, RPCs, auth, storage, edge
// functions) goes through `timeoutFetch` via the client's `global.fetch`
// option (see lib/supabase.ts); the app's few direct fetch() calls (map
// search, reverse geocoding, short-link expansion, store version check) use
// `fetchWithTimeout` directly. So no request can stay pending forever and
// every loading state (React Query isLoading/isPending, local spinners in
// try/finally) is released with an error the UI already handles.
//
// A timeout aborts the underlying request (AbortController), so it stops
// using the network. The thrown error is named "AbortError" on purpose:
// supabase-js's own retry loop treats AbortError as final (no 3× backoff
// retries stacked on top of a 30 s wait), while its message says "timed
// out" so it can still be told apart from a user/unmount cancellation —
// see isTimeoutError / classifyRequestError below.

export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
// File uploads (Storage object PUT/POST) can legitimately take longer on a
// slow mobile connection.
export const UPLOAD_REQUEST_TIMEOUT_MS = 120_000;

const TIMEOUT_MESSAGE_PREFIX = "Request timed out";

export class RequestTimeoutError extends Error {
  readonly isRequestTimeout = true;
  readonly timeoutMs: number;
  constructor(timeoutMs: number) {
    super(`${TIMEOUT_MESSAGE_PREFIX} after ${Math.round(timeoutMs / 1000)}s`);
    this.name = "AbortError";
    this.timeoutMs = timeoutMs;
  }
}

export type FetchWithTimeoutInit = RequestInit & {
  // Per-request override of the default limit.
  timeoutMs?: number;
};

function inputUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return (input as Request).url ?? "";
}

// Picks the limit for a request when the caller didn't give one.
export function timeoutForRequest(input: RequestInfo | URL, init?: RequestInit): number {
  const url = inputUrl(input);
  const method = (init?.method ?? "GET").toUpperCase();
  if (url.includes("/storage/v1/object") && (method === "POST" || method === "PUT")) return UPLOAD_REQUEST_TIMEOUT_MS;
  return DEFAULT_REQUEST_TIMEOUT_MS;
}

export async function fetchWithTimeout(input: RequestInfo | URL, init: FetchWithTimeoutInit = {}): Promise<Response> {
  const { timeoutMs: requested, signal: callerSignal, ...rest } = init;
  const timeoutMs = requested ?? timeoutForRequest(input, init);
  const controller = new AbortController();
  let timedOut = false;

  // A caller's own signal (e.g. a screen cancelling on unmount) still
  // cancels the request — as a normal AbortError, not a timeout.
  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) controller.abort();
    else callerSignal.addEventListener("abort", onCallerAbort);
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, { ...rest, signal: controller.signal });
  } catch (err) {
    if (timedOut) throw new RequestTimeoutError(timeoutMs);
    throw err;
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener("abort", onCallerAbort);
  }
}

// Drop-in fetch for the Supabase client.
export const timeoutFetch: typeof fetch = (input, init) => fetchWithTimeout(input, init ?? {});

export type RequestErrorKind = "timeout" | "offline" | "cancelled" | "server" | "unknown";

function errorText(err: unknown): { name: string; message: string } {
  if (err instanceof Error) return { name: err.name, message: err.message };
  if (err && typeof err === "object") {
    const e = err as { name?: unknown; message?: unknown };
    return { name: typeof e.name === "string" ? e.name : "", message: typeof e.message === "string" ? e.message : "" };
  }
  return { name: "", message: typeof err === "string" ? err : "" };
}

export function isTimeoutError(err: unknown): boolean {
  if (err instanceof RequestTimeoutError) return true;
  const { message } = errorText(err);
  return message.includes(TIMEOUT_MESSAGE_PREFIX);
}

const OFFLINE_RE =
  /network request failed|fetch failed|failed to fetch|load failed|network error|the internet connection appears to be offline|could not connect to the server|no internet|is offline|getaddrinfo|econnrefused|econnreset|enotfound/i;

// Tells the kinds of request failure apart:
//   timeout   — our time limit ran out
//   offline   — no connection / DNS / connection refused
//   cancelled — aborted by the caller (unmount, navigation, user)
//   server    — the server answered with an error (4xx/5xx, Postgres error)
export function classifyRequestError(err: unknown): RequestErrorKind {
  if (!err) return "unknown";
  if (isTimeoutError(err)) return "timeout";
  const { name, message } = errorText(err);
  if (OFFLINE_RE.test(message) || OFFLINE_RE.test(name)) return "offline";
  if (name === "AbortError" || /^AbortError:|aborted/i.test(message)) return "cancelled";
  const status = (err as { status?: unknown })?.status;
  if (typeof status === "number" && status >= 400) return "server";
  if (message) return "server";
  return "unknown";
}

export const TIMEOUT_USER_MESSAGE = "This is taking longer than usual. Please check your connection and try again.";
