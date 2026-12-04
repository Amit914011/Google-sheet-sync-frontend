/**
 * Typed API client for the Google Sheets Automation backend.
 * Uses the configured backend URL in production and the Vite /api proxy locally.
 *
 * The backend wraps every response as { code, message, data }.
 * `request()` unwraps `data` so callers receive the payload directly,
 * e.g. listIntegrations() resolves to { items, total, page, limit, totalPages }.
 */

type Envelope = {
  code?: string;
  message?: string;
  data?: unknown;
};

export type AuditAwareResponse = {
  auditWarning?: string;
};

export type FrontendRuntimeEnv = { VITE_API_BASE_URL?: string; PROD?: boolean };

export const resolveApiBaseUrl = (env: FrontendRuntimeEnv): string => {
  const configured = env.VITE_API_BASE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  if (env.PROD) throw new Error("VITE_API_BASE_URL is required for production builds");
  return "/api";
};

export class ApiError extends Error {
  code: string;
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, code: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.data = data;
  }
}

/** Convert any thrown value into a readable message for toasts. */
export function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const issues = err.data.issues;
    if (Array.isArray(issues) && issues.length > 0) {
      const details = issues
        .map((issue) => {
          const entry = issue as { path?: unknown; message?: unknown };
          const message = typeof entry.message === "string" ? entry.message : "";
          const path = typeof entry.path === "string" && entry.path ? `${entry.path}: ` : "";
          return `${path}${message}`.trim();
        })
        .filter(Boolean)
        .slice(0, 3)
        .join("; ");
      if (details) return details;
    }
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return "An unexpected error occurred.";
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export class ApiClient {
  private base = resolveApiBaseUrl(import.meta.env);
  private csrfToken: string | null = null;
  private csrfPromise: Promise<string> | null = null;

  private async ensureCsrf(force = false): Promise<string> {
    if (force) this.csrfToken = null;
    if (this.csrfToken) return this.csrfToken;
    if (this.csrfPromise) return this.csrfPromise;
    this.csrfPromise = (async () => {
      const res = await fetch(`${this.base}/v1/auth/csrf`, { credentials: "include", cache: "no-store" });
      const parsed = await parseBody(res) as Envelope | null;
      const token = parsed?.data && typeof parsed.data === "object"
        ? (parsed.data as { csrfToken?: unknown }).csrfToken
        : undefined;
      if (!res.ok || typeof token !== "string") throw new ApiError("Could not establish a secure request token.", "CSRF_FAILED", res.status);
      this.csrfToken = token;
      return token;
    })();
    try {
      return await this.csrfPromise;
    } finally {
      this.csrfPromise = null;
    }
  }

  clearCsrf(): void { this.csrfToken = null; }

  private async request<T>(input: string, init: RequestInit = {}, unwrap = true): Promise<T> {
    const method = (init.method || "GET").toUpperCase();
    const stateChanging = ["POST", "PUT", "PATCH", "DELETE"].includes(method);
    let res: Response = new Response(null, { status: 599 });
    let parsedBody: unknown;
    let bodyAlreadyParsed = false;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const csrf = stateChanging ? await this.ensureCsrf(attempt === 1) : undefined;
      try {
        res = await fetch(`${this.base}${input}`, {
          ...init,
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(csrf ? { "X-CSRF-Token": csrf } : {}),
            ...(init.headers as Record<string, string> | undefined),
          },
        });
      } catch {
        throw new ApiError("Could not reach the server. Check that the backend is running.", "NETWORK_ERROR", 0);
      }
      if (!(stateChanging && attempt === 0 && res.status === 403)) break;
      parsedBody = await parseBody(res);
      bodyAlreadyParsed = true;
      if ((parsedBody as Envelope | null)?.code !== "CSRF_REJECTED") break;
      this.clearCsrf();
    }

    const parsed = bodyAlreadyParsed ? parsedBody : await parseBody(res);
    const body: Envelope = parsed !== null && typeof parsed === "object" ? (parsed as Envelope) : {};

    if (!res.ok) {
      throw new ApiError(
        body.message || `Request failed with status ${res.status}`,
        body.code || "REQUEST_FAILED",
        res.status,
        (body.data as Record<string, unknown>) || {}
      );
    }

    if (parsed === null) {
      throw new ApiError("The server returned an invalid response.", "INVALID_RESPONSE", res.status);
    }

    return (unwrap ? body.data : parsed) as T;
  }

  get<T>(input: string): Promise<T> {
    return this.request<T>(input, { method: "GET" });
  }

  post<T>(input: string, body?: unknown): Promise<T> {
    return this.request<T>(input, {
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  patch<T>(input: string, body?: unknown): Promise<T> {
    return this.request<T>(input, {
      method: "PATCH",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  /** The health endpoint is not wrapped in the standard envelope. */
  health() {
    return this.request<{ success: boolean; message: string; database: string }>(
      "/health",
      { method: "GET" },
      false
    );
  }

  async login(identity: string, password: string) {
    const result = await this.post<{ user: AuthUser }>("/v1/auth/login", { identity, password });
    this.clearCsrf();
    await this.ensureCsrf();
    return result;
  }

  getSession() { return this.get<{ user: AuthUser }>('/v1/auth/session'); }

  async logout() {
    const result = await this.post<Record<string, never>>("/v1/auth/logout");
    this.clearCsrf();
    return result;
  }

  register(body: { username: string; email: string; password: string }) {
    return this.post<{ user: AuthUser }>("/v1/auth/register", body);
  }

  // Dashboard
  getDashboardSummary() {
    return this.get<DashboardSummary>("/v1/dashboard/summary");
  }

  // Integrations
  listIntegrations(params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    sortBy?: string;
    sortOrder?: string;
  }) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.search) qs.set("search", params.search);
    if (params?.status) qs.set("status", params.status);
    if (params?.sortBy) qs.set("sortBy", params.sortBy);
    if (params?.sortOrder) qs.set("sortOrder", params.sortOrder);
    return this.get<Paginated<Integration>>(`/v1/integrations?${qs}`);
  }

  listIntegrationRows(params?: { page?: number; limit?: number; q?: string; integrationId?: string }) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.q) qs.set("q", params.q);
    if (params?.integrationId) qs.set("integrationId", params.integrationId);
    return this.get<Paginated<IntegrationRecord>>(`/v1/integration-rows?${qs}`);
  }

  createIntegration(body: {
    name: string;
    description?: string;
    leadSource: string;
    sheetName: string;
    spreadsheetId?: string;
    dataRange?: string;
    googleCredentialRef?: string;
    headerRow: number;
    fieldMappings: Array<{ sheetColumn: string; leadField: string }>;
    assignment: { type: string; rule: string };
    syncPolicy: { policy: string; pollingIntervalMinutes: number };
  }) {
    return this.post<{
      integration: Integration;
      token: string;
      tokenWarning: string;
      auditWarning?: string;
    }>("/v1/integrations", body);
  }

  getIntegration(id: string) {
    return this.get<{ integration: Integration }>(`/v1/integrations/${encodeURIComponent(id)}`);
  }

  updateIntegration(id: string, body: Partial<Integration>) {
    return this.patch<{ integration: Integration } & AuditAwareResponse>(
      `/v1/integrations/${encodeURIComponent(id)}`,
      body
    );
  }

  pauseIntegration(id: string) {
    return this.post<{ integration: Integration } & AuditAwareResponse>(
      `/v1/integrations/${encodeURIComponent(id)}/pause`
    );
  }

  resumeIntegration(id: string) {
    return this.post<{ integration: Integration } & AuditAwareResponse>(
      `/v1/integrations/${encodeURIComponent(id)}/resume`
    );
  }

  archiveIntegration(id: string) {
    return this.post<{ integration: Integration } & AuditAwareResponse>(
      `/v1/integrations/${encodeURIComponent(id)}/archive`
    );
  }

  deleteIntegration(id: string) {
    return this.request<{ integrationId: string } & AuditAwareResponse>(
      `/v1/integrations/${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
  }

  rotateToken(id: string) {
    return this.post<{ token: string; tokenWarning: string } & AuditAwareResponse>(
      `/v1/integrations/${encodeURIComponent(id)}/rotate-token`
    );
  }

  // Sync runs
  listSyncRuns(params?: {
    page?: number;
    limit?: number;
    integrationId?: string;
    status?: string;
  }) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.integrationId) qs.set("integrationId", params.integrationId);
    if (params?.status) qs.set("status", params.status);
    return this.get<Paginated<SyncRun>>(`/v1/sync-runs?${qs}`);
  }

  listSyncRunsForIntegration(
    id: string,
    params?: { page?: number; limit?: number; status?: string }
  ) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.status) qs.set("status", params.status);
    return this.get<Paginated<SyncRun>>(
      `/v1/integrations/${encodeURIComponent(id)}/sync-runs?${qs}`
    );
  }

  syncIntegration(id: string) {
    return this.post<{ sync: SyncSummary }>(`/v1/integrations/${encodeURIComponent(id)}/sync`);
  }

  getIntegrationSyncStatus(id: string) {
    return this.get<SyncStatus>(`/v1/integrations/${encodeURIComponent(id)}/sync-status`);
  }

  testIntegrationConnection(id: string) {
    return this.post<SyncReadiness & AuditAwareResponse>(`/v1/integrations/${encodeURIComponent(id)}/test-connection`);
  }

  getIntegrationSyncReadiness(id: string) {
    return this.get<SyncReadiness & AuditAwareResponse>(`/v1/integrations/${encodeURIComponent(id)}/sync-readiness`);
  }

  // Audit events
  listAuditEvents(params?: {
    page?: number;
    limit?: number;
    integrationId?: string;
    eventType?: string;
  }) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.integrationId) qs.set("integrationId", params.integrationId);
    if (params?.eventType) qs.set("eventType", params.eventType);
    return this.get<Paginated<AuditEvent>>(`/v1/audit-events?${qs}`);
  }
}

export const api = new ApiClient();

// Shared types mirroring backend models
export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type IntegrationRecord = {
  id: string;
  recordType: "integration_record";
  crmLeadStatus: "not_verified";
  integrationId: string;
  integrationName?: string;
  spreadsheetId?: string;
  sheetName: string;
  rowNumber: number;
  externalRecordId?: string;
  fields: Record<string, unknown>;
  record: Record<string, string | number | boolean | null>;
  createdAt: string;
  updatedAt: string;
};

export type IntegrationStatus = "draft" | "active" | "paused" | "archived";
export type LeadSource = "website" | "google_sheets";
export type SyncRunStatus = "running" | "success" | "partial" | "failed" | "skipped";

export type FieldMapping = {
  sheetColumn: string;
  leadField: string;
};

export type AssignmentConfig = {
  type: "configured" | "unassigned";
  rule: string;
};

export type SyncPolicy = {
  policy: "newrows";
  pollingIntervalMinutes: number;
};

export type CursorMetadata = {
  lastRowIndex?: number;
  lastRowFingerprint?: string;
  lastSyncedAt?: string;
  externalRowIds?: string[];
};

export type Integration = {
  _id?: string;
  integrationId: string;
  name: string;
  description: string;
  status: IntegrationStatus;
  leadSource: LeadSource;
  sheetName: string;
  spreadsheetId?: string;
  dataRange?: string;
  googleCredentialRef?: string;
  headerRow: number;
  fieldMappings: FieldMapping[];
  assignment: AssignmentConfig;
  syncPolicy: SyncPolicy;
  cursor: CursorMetadata;
  lastSyncAt?: string;
  lastSyncAttemptAt?: string;
  lastSyncStatus?: SyncRunStatus;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
};

export type SyncRun = {
  _id?: string;
  runId?: string;
  baselineInitialized?: boolean;
  integrationId: string;
  status: SyncRunStatus;
  startedAt: string;
  finishedAt?: string;
  rowsRead: number;
  rowsImported: number;
  rowsCreated: number;
  rowsUpdated: number;
  rowsSkipped: number;
  duplicateCount: number;
  errorCount: number;
  errorSummary?: string;
  cursorBefore?: Record<string, unknown>;
  cursorAfter?: Record<string, unknown>;
  createdAt: string;
};

export type SyncSummary = Omit<SyncRun, "createdAt"> & { finishedAt: string; auditWarning?: string };

export type SyncStatus = {
  integrationId: string;
  status: SyncRunStatus | "never";
  lastAttemptAt?: string;
  lastSuccessAt?: string;
  latestRun?: SyncRun | null;
};

export type SyncReadiness = {
  status: "ready" | "not_configured" | "blocked" | "permission_denied" | "not_found" | "rate_limited" | "transient_failure" | "invalid_configuration";
  canSync: boolean;
  blockers: string[];
  diagnostics: {
    credentialConfigured: boolean;
    spreadsheetConfigured: boolean;
    headerUsable: boolean;
    mappedColumnsUsable: boolean;
    identityIndexStatus: "not_verified" | "not_required";
  };
};

export type AuditEvent = {
  _id?: string;
  eventType: string;
  integrationId?: string;
  actorId?: string;
  timestamp: string;
  metadata: Record<string, unknown>;
};

export type DashboardSummary = {
  totalIntegrations: number;
  activeIntegrations: number;
  pausedIntegrations: number;
  recentSyncErrors: number;
  lastSyncAt?: string | null;
};

export type AuthUser = { username: string; email: string; role: "admin" };
