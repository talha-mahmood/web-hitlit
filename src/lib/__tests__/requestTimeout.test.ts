import {
  fetchWithTimeout,
  classifyRequestError,
  isTimeoutError,
  timeoutForRequest,
  RequestTimeoutError,
  DEFAULT_REQUEST_TIMEOUT_MS,
  UPLOAD_REQUEST_TIMEOUT_MS,
} from "../network/requestTimeout";

// A fetch that resolves after `ms`, or rejects with AbortError if its
// signal aborts first — like the real one.
function fakeFetch(ms: number, body = "ok") {
  return jest.fn((_input: unknown, init?: { signal?: AbortSignal }) =>
    new Promise<Response>((resolve, reject) => {
      const t = setTimeout(() => resolve({ ok: true, status: 200, text: async () => body } as unknown as Response), ms);
      init?.signal?.addEventListener("abort", () => {
        clearTimeout(t);
        const err = new Error("Aborted");
        err.name = "AbortError";
        reject(err);
      });
    })
  );
}

describe("fetchWithTimeout", () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
    jest.useRealTimers();
  });

  it("returns normally when the request finishes in time", async () => {
    global.fetch = fakeFetch(10) as unknown as typeof fetch;
    const res = await fetchWithTimeout("https://example.com", { timeoutMs: 1000 });
    expect(res.ok).toBe(true);
  });

  it("aborts and throws a timeout error when the limit is hit", async () => {
    const f = fakeFetch(5000);
    global.fetch = f as unknown as typeof fetch;
    const err = await fetchWithTimeout("https://example.com", { timeoutMs: 30 }).catch((e) => e);
    expect(err).toBeInstanceOf(RequestTimeoutError);
    expect(isTimeoutError(err)).toBe(true);
    expect(classifyRequestError(err)).toBe("timeout");
    // the underlying request was aborted
    const signal = (f.mock.calls[0][1] as { signal: AbortSignal }).signal;
    expect(signal.aborted).toBe(true);
  });

  it("a caller cancellation is reported as cancelled, not timeout", async () => {
    global.fetch = fakeFetch(5000) as unknown as typeof fetch;
    const controller = new AbortController();
    const p = fetchWithTimeout("https://example.com", { timeoutMs: 1000, signal: controller.signal });
    controller.abort();
    const err = await p.catch((e) => e);
    expect(isTimeoutError(err)).toBe(false);
    expect(classifyRequestError(err)).toBe("cancelled");
  });
});

describe("classifyRequestError", () => {
  it("tells offline, server, timeout and cancelled apart", () => {
    expect(classifyRequestError(new TypeError("Network request failed"))).toBe("offline");
    expect(classifyRequestError(new Error("AbortError: Request timed out after 30s"))).toBe("timeout");
    expect(classifyRequestError(new Error("AbortError: Aborted"))).toBe("cancelled");
    expect(classifyRequestError(new Error("duplicate key value violates unique constraint"))).toBe("server");
    expect(classifyRequestError({ status: 503, message: "" })).toBe("server");
  });
});

describe("timeoutForRequest", () => {
  it("gives storage uploads a longer limit", () => {
    expect(timeoutForRequest("https://x.supabase.co/rest/v1/games", { method: "GET" })).toBe(DEFAULT_REQUEST_TIMEOUT_MS);
    expect(timeoutForRequest("https://x.supabase.co/storage/v1/object/avatars/a.jpg", { method: "POST" })).toBe(UPLOAD_REQUEST_TIMEOUT_MS);
    expect(timeoutForRequest("https://x.supabase.co/storage/v1/object/public/avatars/a.jpg", { method: "GET" })).toBe(DEFAULT_REQUEST_TIMEOUT_MS);
  });
});
