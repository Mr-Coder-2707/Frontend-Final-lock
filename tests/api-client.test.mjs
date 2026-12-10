import test from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_API_BASE_URL = "";
process.env.NEXT_PUBLIC_AI_API_BASE_URL = "";

const {
  API_BASE_URL,
  ApiError,
  apiUrl,
  request,
  requestAt,
  encodeDevAuth,
  parseDevAuth,
} = await import("../src/lib/api/client.ts");
const { AI_API_BASE_URL, aiService } = await import("../src/lib/ai/client.ts");

test("development auth encodes the documented bearer context", () => {
 const encoded = encodeDevAuth({ userId: "alice", companyId: "company-a", role: "admin" });
 assert.equal(encoded, "dev:alice:company-a:admin");
 assert.deepEqual(parseDevAuth(encoded), { userId: "alice", companyId: "company-a", role: "admin" });
 assert.equal(parseDevAuth("dev:alice:company-a"), null);
});

test("unset backend configuration does not fall back to a same-origin API", async (t) => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    throw new Error("unexpected request");
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  assert.equal(API_BASE_URL, null);
  assert.equal(apiUrl("/reports"), null);
  await assert.rejects(request("/reports"), (error) => error.code === "BACKEND_NOT_CONFIGURED");
  assert.equal(fetchCalled, false);
});

test("AI requests fail as disconnected without contacting a service", async (t) => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    throw new Error("unexpected request");
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  assert.equal(AI_API_BASE_URL, null);
  await assert.rejects(
    aiService.chat({ message: "Test" }),
    (error) => error.code === "AI_SERVICE_NOT_CONNECTED",
  );
  assert.equal(fetchCalled, false);
});

test("configured service requests use the supplied base URL", async (t) => {
  const originalFetch = globalThis.fetch;
  let requestedUrl;
  globalThis.fetch = async (url) => {
    requestedUrl = String(url);
    return Response.json({ ok: true });
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const result = await requestAt("https://api.example.test/api", "/reports", { method: "GET" });
  assert.equal(requestedUrl, "https://api.example.test/api/reports");
  assert.deepEqual(result, { ok: true });
});

test("aborted requests retain their cancellation error", async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new DOMException("The operation was aborted", "AbortError");
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  await assert.rejects(
    requestAt("https://api.example.test/api", "/reports", { signal: AbortSignal.abort() }),
    (error) => error.name === "AbortError",
  );
});

test("timed-out requests return a distinct timeout error", async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) =>
    new Promise((_, reject) => {
      init.signal.addEventListener(
        "abort",
        () => reject(new DOMException("The operation was aborted", "AbortError")),
        { once: true },
      );
    });
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  await assert.rejects(
    requestAt("https://api.example.test/api", "/reports", { timeoutMs: 5 }),
    (error) => error.code === "REQUEST_TIMEOUT",
  );
});

test("serializes falsy request bodies", async (t) => {
  const originalFetch = globalThis.fetch;
  let requestInit;
  globalThis.fetch = async (_url, init) => {
    requestInit = init;
    return Response.json({ ok: true });
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  await requestAt("https://api.example.test/api", "/settings/preferences", { method: "POST", body: false });
  assert.equal(requestInit.body, "false");
});

test("rejects malformed successful JSON responses", async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("{invalid", { status: 200 });
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  await assert.rejects(
    requestAt("https://api.example.test/api", "/reports"),
    (error) =>
      error instanceof ApiError &&
      error.status === 200 &&
      error.code === "INVALID_RESPONSE",
  );
});

test("preserves HTTP status and API error codes", async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ error: "RATE_LIMITED" }, { status: 429 });
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  await assert.rejects(
    requestAt("https://api.example.test/api", "/auth/login", { method: "POST", body: {} }),
    (error) => error instanceof ApiError && error.status === 429 && error.code === "RATE_LIMITED",
  );
});

test("signals session expiry for protected API responses", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const events = [];
  globalThis.window = {
    dispatchEvent: (event) => {
      events.push(event.type);
      return true;
    },
  };
  globalThis.fetch = async () => Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  });

  await assert.rejects(
    requestAt("https://api.example.test/api", "/reports"),
    (error) => error instanceof ApiError && error.status === 401,
  );
  assert.deepEqual(events, ["carbona:session-expired"]);
});
