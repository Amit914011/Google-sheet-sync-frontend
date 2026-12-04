import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, getErrorMessage, resolveApiBaseUrl } from "./api";

function mockFetch(status: number, body: string) {
  const fn = vi.fn().mockResolvedValue(new Response(body, { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  api.clearCsrf();
  vi.unstubAllGlobals();
});

describe("api client", () => {
  it("uses the local proxy by default and the deployed backend in production", () => {
    expect(resolveApiBaseUrl({ PROD: false })).toBe("/api");
    expect(() => resolveApiBaseUrl({ PROD: true })).toThrow("VITE_API_BASE_URL");
    expect(resolveApiBaseUrl({ PROD: true, VITE_API_BASE_URL: "https://custom.example/api/" })).toBe("https://custom.example/api");
  });
  it("refreshes a stale CSRF token once without retrying indefinitely", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "OK", data: { csrfToken: "stale" } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "CSRF_REJECTED", message: "invalid", data: {} }), { status: 403 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "OK", data: { csrfToken: "fresh" } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "OK", data: {} }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await api.pauseIntegration("int_1");
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect((fetchMock.mock.calls[1][1] as RequestInit).headers).toMatchObject({ "X-CSRF-Token": "stale" });
    expect((fetchMock.mock.calls[3][1] as RequestInit).headers).toMatchObject({ "X-CSRF-Token": "fresh" });
  });
  it("unwraps the { code, message, data } envelope", async () => {
    mockFetch(
      200,
      JSON.stringify({
        code: "OK",
        message: "Integrations retrieved",
        data: { items: [{ integrationId: "int_1" }], total: 1, page: 1, limit: 20, totalPages: 1 },
      })
    );

    const res = await api.listIntegrations({ page: 1, limit: 20 });

    expect(res.items).toHaveLength(1);
    expect(res.total).toBe(1);
  });

  it("lists persisted integration records through a credentialed GET", async () => {
    const fetchMock = mockFetch(200, JSON.stringify({
      code: "OK",
      message: "Integration records retrieved",
      data: { items: [], total: 0, page: 2, limit: 10, totalPages: 0 },
    }));

    const result = await api.listIntegrationRows({ page: 2, limit: 10, q: "Ada Example", integrationId: "int_rows" });

    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/integration-rows?page=2&limit=10&q=Ada+Example&integrationId=int_rows");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "GET", credentials: "include" });
    expect(result.total).toBe(0);
    expect(result.items).toEqual([]);
  });

  it("calls the dashboard summary endpoint", async () => {
    const fetchMock = mockFetch(
      200,
      JSON.stringify({ code: "OK", message: "ok", data: { totalIntegrations: 2 } })
    );

    const summary = await api.getDashboardSummary();

    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/dashboard/summary");
    expect(summary.totalIntegrations).toBe(2);
  });

  it("preserves audit warnings on successful mutation responses", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(
        JSON.stringify({ code: "OK", data: { csrfToken: "csrf-for-test" } }),
        { status: 200 },
      ))
      .mockResolvedValueOnce(new Response(
        JSON.stringify({
          code: "OK",
          message: "Integration paused",
          data: {
            integration: { integrationId: "int_1" },
            auditWarning: "Operation completed, but its audit event could not be recorded",
          },
        }),
        { status: 200 },
      ));
    vi.stubGlobal("fetch", fetchMock);

    const result = await api.pauseIntegration("int_1");

    expect(result.auditWarning).toContain("audit event could not be recorded");
  });

  it("uses the protected manual sync endpoint and preserves its summary", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "OK", data: { csrfToken: "csrf-for-test" } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "OK", data: { sync: { status: "success", rowsImported: 2 } } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await api.syncIntegration("int_1");

    expect(result.sync.status).toBe("success");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/v1/integrations/int_1/sync");
    expect((fetchMock.mock.calls[1][1] as RequestInit).headers).toMatchObject({ "X-CSRF-Token": "csrf-for-test" });
  });

  it("tests connection without calling the import endpoint", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "OK", data: { csrfToken: "csrf-for-test" } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "OK", data: { status: "not_configured", canSync: false, blockers: ["Google credentials are not configured"] } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await api.testIntegrationConnection("int_1");

    expect(result.status).toBe("not_configured");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/v1/integrations/int_1/test-connection");
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/v1/integrations/int_1/sync")).toBe(false);
  });

  it("sends exactly one authorized DELETE request for integration deletion", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "OK", data: { csrfToken: "csrf-for-test" } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "OK", data: { integrationId: "int_abc" } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await api.deleteIntegration("int_abc");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe("/api/v1/integrations/int_abc");
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: "DELETE", credentials: "include" });
  });

  it("includes browser credentials on CSRF, login, and restored-session requests", async () => {
    api.clearCsrf();
    const responses = [
      new Response(JSON.stringify({ code: "OK", data: { csrfToken: "csrf-for-test" } }), { status: 200 }),
      new Response(JSON.stringify({ code: "OK", data: { user: { email: "admin@example.test" } } }), { status: 200 }),
      new Response(JSON.stringify({ code: "OK", data: { csrfToken: "csrf-after-login" } }), { status: 200 }),
      new Response(JSON.stringify({ code: "OK", data: { user: { email: "admin@example.test" } } }), { status: 200 }),
    ];
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(responses.shift()));
    vi.stubGlobal("fetch", fetchMock);

    await api.login("admin@example.test", "test-password");
    await api.getSession();

    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (const [, init] of fetchMock.mock.calls) {
      expect((init as RequestInit).credentials).toBe("include");
    }
    expect((fetchMock.mock.calls[1][1] as RequestInit).headers).toMatchObject({ "X-CSRF-Token": "csrf-for-test" });
    expect(fetchMock.mock.calls[3][0]).toBe("/api/v1/auth/session");
  });

  it("throws ApiError with the backend code and message on JSON errors", async () => {
    mockFetch(404, JSON.stringify({ code: "NOT_FOUND", message: "Integration not found", data: {} }));

    await expect(api.getIntegration("int_x")).rejects.toMatchObject({
      name: "ApiError",
      code: "NOT_FOUND",
      status: 404,
      message: "Integration not found",
    });
  });

  it("handles non-JSON error bodies (e.g. an HTML 404 page) without a SyntaxError", async () => {
    mockFetch(404, "<html>Cannot GET /api/v1/dashboard/summary</html>");

    const err = await api.getDashboardSummary().catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(404);
    expect((err as ApiError).code).toBe("REQUEST_FAILED");
  });

  it("reports a network failure as ApiError NETWORK_ERROR", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(api.listIntegrations()).rejects.toMatchObject({ code: "NETWORK_ERROR" });
  });

  it("does not unwrap the health endpoint", async () => {
    mockFetch(200, JSON.stringify({ success: true, message: "running", database: "connected" }));

    const health = await api.health();

    expect(health.database).toBe("connected");
  });

  it("encodes integration ids in URLs", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "OK", data: { csrfToken: "csrf-for-test" } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "OK", message: "ok", data: {} }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await api.pauseIntegration("a/b");

    expect(fetchMock.mock.calls[1][0]).toBe("/api/v1/integrations/a%2Fb/pause");
    expect((fetchMock.mock.calls[1][1] as RequestInit).credentials).toBe("include");
  });
});

describe("getErrorMessage", () => {
  it("includes validation issue details", () => {
    const err = new ApiError("Request validation failed", "VALIDATION_ERROR", 400, {
      issues: [{ path: "syncPolicy.pollingIntervalMinutes", message: "Polling interval must be at least 5 minutes" }],
    });

    expect(getErrorMessage(err)).toContain("at least 5 minutes");
  });

  it("never returns [object Object]", () => {
    expect(getErrorMessage({ code: "X" })).toBe("An unexpected error occurred.");
    expect(getErrorMessage(new Error("boom"))).toBe("boom");
  });
});
