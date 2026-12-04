import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../lib/api";
import type { AuditAwareResponse, Integration, IntegrationStatus, SyncReadiness } from "../lib/api";
import { Button } from "../components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/Table";
import { useToast } from "../components/ui/ToastProvider";
import { TokenModal } from "../components/TokenModal";
import { Modal } from "../components/ui/Modal";

type BadgeVariant = "default" | "secondary" | "success" | "warning" | "destructive";

const STATUS_CONFIG: Record<IntegrationStatus, { label: string; variant: BadgeVariant }> = {
  draft: { label: "Draft", variant: "secondary" },
  active: { label: "Active", variant: "success" },
  paused: { label: "Paused", variant: "warning" },
  archived: { label: "Archived", variant: "destructive" },
};

export default function IntegrationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { success, warning, error } = useToast();
  const navigate = useNavigate();
  const [integration, setIntegration] = useState<Integration | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [readiness, setReadiness] = useState<SyncReadiness | null>(null);
  const [testingConnection, setTestingConnection] = useState(false);
  const [latestSyncRun, setLatestSyncRun] = useState<import("../lib/api").SyncRun | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    description: "",
    spreadsheetId: "",
    sheetName: "",
    headerRow: 1,
    fieldMappingsText: "[]",
    assignmentType: "unassigned" as "configured" | "unassigned",
    assignmentRule: "",
    pollingIntervalMinutes: 5,
  });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      if (!id) return;
      try {
        const res = await api.getIntegration(id);
        if (!isCancelled()) {
          setIntegration(res?.integration ?? null);
          if (res?.integration?.leadSource === "google_sheets") {
            const [readinessResult, statusResult, runsResult] = await Promise.all([
              api.getIntegrationSyncReadiness(id),
              api.getIntegrationSyncStatus(id),
              api.listSyncRunsForIntegration(id, { page: 1, limit: 1 }),
            ]);
            if (!isCancelled()) {
              setReadiness(readinessResult);
              setLatestSyncRun(statusResult.latestRun ?? runsResult.items[0] ?? null);
            }
          }
        }
      } catch (err) {
        if (!isCancelled()) {
          error("Failed to load integration", getErrorMessage(err));
          navigate("/integrations");
        }
      } finally {
        if (!isCancelled()) setLoading(false);
      }
    },
    [id, error, navigate]
  );

  useEffect(() => {
    let cancelled = false;
    void load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [load]);

  const reportAuditWarning = (result: AuditAwareResponse) => {
    if (result.auditWarning) warning("Mutation completed with an audit warning", result.auditWarning);
  };

  const runAction = async (
    action: () => Promise<AuditAwareResponse>,
    successMessage: string,
    failureMessage: string,
  ) => {
    setBusy(true);
    try {
      const result = await action();
      success(successMessage);
      reportAuditWarning(result);
      await load();
    } catch (err) {
      error(failureMessage, getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const openEdit = () => {
    if (!integration) return;
    setEditError(null);
    setEditForm({
      name: integration.name,
      description: integration.description ?? "",
      spreadsheetId: integration.spreadsheetId ?? "",
      sheetName: integration.sheetName,
      headerRow: integration.headerRow,
      fieldMappingsText: JSON.stringify(integration.fieldMappings ?? [], null, 2),
      assignmentType: integration.assignment?.type ?? "unassigned",
      assignmentRule: integration.assignment?.rule ?? "",
      pollingIntervalMinutes: integration.syncPolicy?.pollingIntervalMinutes ?? 5,
    });
    setEditOpen(true);
  };

  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!id || !integration || editSaving) return;

    if (!editForm.name.trim()) {
      setEditError("Integration name is required.");
      return;
    }
    if (!editForm.sheetName.trim()) {
      setEditError("Sheet name is required.");
      return;
    }
    if (!Number.isInteger(editForm.headerRow) || editForm.headerRow < 1) {
      setEditError("Header row must be a whole number greater than 0.");
      return;
    }
    if (!Number.isInteger(editForm.pollingIntervalMinutes) || editForm.pollingIntervalMinutes < 5 || editForm.pollingIntervalMinutes > 1440) {
      setEditError("Polling interval must be between 5 and 1440 minutes.");
      return;
    }
    if (editForm.assignmentType === "configured" && !editForm.assignmentRule.trim()) {
      setEditError("Assignment rule is required for configured assignments.");
      return;
    }

    let fieldMappings: Integration["fieldMappings"];
    try {
      const parsed = JSON.parse(editForm.fieldMappingsText) as unknown;
      if (!Array.isArray(parsed) || parsed.length === 0) {
        setEditError("Add at least one field mapping.");
        return;
      }
      fieldMappings = parsed as Integration["fieldMappings"];
      if (fieldMappings.some((mapping) => !mapping.sheetColumn?.trim() || !mapping.leadField)) {
        setEditError("Every field mapping needs a sheet column and lead field.");
        return;
      }
    } catch {
      setEditError("Field mappings must be valid JSON.");
      return;
    }

    setEditSaving(true);
    setEditError(null);
    try {
      const result = await api.updateIntegration(id, {
        name: editForm.name.trim(),
        description: editForm.description.trim(),
        spreadsheetId: editForm.spreadsheetId.trim() || integration.spreadsheetId,
        sheetName: editForm.sheetName.trim(),
        headerRow: editForm.headerRow,
        fieldMappings,
        assignment: {
          type: editForm.assignmentType,
          rule: editForm.assignmentType === "configured" ? editForm.assignmentRule.trim() : "",
        },
        syncPolicy: {
          policy: "newrows",
          pollingIntervalMinutes: editForm.pollingIntervalMinutes,
        },
        dataRange: integration.dataRange,
        googleCredentialRef: integration.googleCredentialRef,
      });
      setIntegration(result.integration);
      reportAuditWarning(result);
      success("Integration configuration saved");
      setEditOpen(false);
      await load();
    } catch (err) {
      setEditError(getErrorMessage(err));
    } finally {
      setEditSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!id || !integration || deleteBusy) return;
    setDeleteBusy(true);
    try {
      const result = await api.deleteIntegration(id);
      reportAuditWarning(result);
      success("Integration deleted");
      setDeleteOpen(false);
      navigate("/integrations");
    } catch (err) {
      error("Failed to delete integration", getErrorMessage(err));
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleArchive = async () => {
    if (!id || !integration) return;
    if (!window.confirm(`Archive "${integration.name}"? Its credentials will be revoked.`)) return;

    setBusy(true);
    try {
      const result = await api.archiveIntegration(id);
      success("Integration archived");
      reportAuditWarning(result);
      navigate("/integrations");
    } catch (err) {
      error("Failed to archive integration", getErrorMessage(err));
      setBusy(false);
    }
  };

  const handleRotate = async () => {
    if (!id) return;
    if (!window.confirm("Rotate the token? The current token will stop working immediately.")) return;

    setBusy(true);
    try {
      const res = await api.rotateToken(id);
      setNewToken(res.token);
      reportAuditWarning(res);
    } catch (err) {
      error("Failed to rotate token", getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    if (!id) return;
    setSyncing(true);
    try {
      const result = await api.syncIntegration(id);
      const sync = result.sync;
      if (sync.status === "success") success(`Sync completed: ${sync.rowsImported} rows imported`);
      else if (sync.baselineInitialized) warning("Baseline initialized", sync.errorSummary || "Historical rows were skipped");
      else warning("Sync completed with issues", sync.errorSummary || `${sync.rowsSkipped} rows skipped`);
      if (sync.auditWarning) warning("Sync completed with an audit warning", sync.auditWarning);
      await load();
    } catch (err) {
      error("Sync failed", getErrorMessage(err));
    } finally { setSyncing(false); }
  };

  const handleTestConnection = async () => {
    if (!id) return;
    setTestingConnection(true);
    try {
      const result = await api.testIntegrationConnection(id);
      setReadiness(result);
      if (result.status === "ready") success("Google Sheets connection is ready");
      else warning("Google Sheets connection is not ready", result.blockers[0] || "Review the integration configuration");
      reportAuditWarning(result);
    } catch (err) {
      error("Connection test failed", getErrorMessage(err));
    } finally { setTestingConnection(false); }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="mt-3 text-sm text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!integration || !id) return null;

  const cfg = STATUS_CONFIG[integration.status] ?? STATUS_CONFIG.draft;
  const fieldMappings = Array.isArray(integration.fieldMappings) ? integration.fieldMappings : [];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Link to="/integrations">
            <Button variant="outline" size="sm" className="h-8 px-3">
              <span>← Back</span>
            </Button>
          </Link>
          <h2 className="text-2xl font-bold text-gray-900 mt-2">{integration.name}</h2>
          <p className="text-gray-500 mt-1">{integration.description || "No description"}</p>
        </div>
        <Badge variant={cfg.variant}>{cfg.label}</Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Field label="Lead Source" value={integration.leadSource} />
              <Field label="Sheet" value={integration.sheetName} />
              <Field label="Header Row" value={integration.headerRow} />
              <Field
                label="Polling Interval"
                value={
                  integration.syncPolicy?.pollingIntervalMinutes != null
                    ? `${integration.syncPolicy.pollingIntervalMinutes} min`
                    : "—"
                }
              />
              <Field label="Assignment" value={integration.assignment?.type} />
              <Field label="Sync Policy" value={integration.syncPolicy?.policy} />
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase mb-2">Field Mappings</p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sheet Column</TableHead>
                    <TableHead>Lead Field</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fieldMappings.map((m, index) => (
                    <TableRow key={`${m.sheetColumn}-${m.leadField}-${index}`}>
                      <TableCell>{m.sheetColumn}</TableCell>
                      <TableCell>{m.leadField}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {integration.status !== "archived" && (
              <>
                {integration.status === "active" ? (
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={busy || syncing}
                    onClick={() => void runAction(() => api.pauseIntegration(id), "Integration paused", "Failed to pause integration")}
                  >
                    Pause
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={busy || syncing}
                    onClick={() => void runAction(() => api.resumeIntegration(id), "Integration resumed", "Failed to resume integration")}
                  >
                    Resume
                  </Button>
                )}
                <Button variant="outline" className="w-full" disabled={busy || editSaving} onClick={openEdit}>
                  Edit Configuration
                </Button>
                {integration.leadSource === "google_sheets" && (
                  <>
                    <Button variant="outline" className="w-full" disabled={busy || syncing || testingConnection} onClick={() => void handleTestConnection()}>
                      {testingConnection ? "Testing..." : "Test connection"}
                    </Button>
                    <Button variant="default" className="w-full" disabled={busy || syncing || testingConnection || readiness === null || readiness.canSync === false} onClick={() => void handleSync()}>
                      {syncing ? "Syncing..." : "Sync now"}
                    </Button>
                  </>
                )}
                <Button
                  variant="outline"
                  className="w-full text-red-600 hover:bg-red-50 border-red-200"
                  disabled={busy}
                  onClick={() => void handleRotate()}
                >
                  Rotate Token
                </Button>
                <Button variant="danger" className="w-full" disabled={busy} onClick={() => void handleArchive()}>
                  Archive Integration
                </Button>
                <Button variant="danger" className="w-full" disabled={busy || deleteBusy} onClick={() => setDeleteOpen(true)}>
                  Delete Integration
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal isOpen={editOpen} onClose={() => { if (!editSaving) setEditOpen(false); }} title="Edit Configuration">
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {editError && <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{editError}</div>}
          <div>
            <label htmlFor="edit-name" className="mb-1 block text-sm font-medium">Integration name *</label>
            <input id="edit-name" value={editForm.name} onChange={(event) => setEditForm((form) => ({ ...form, name: event.target.value }))} disabled={editSaving} className="w-full rounded-md border px-3 py-2" />
          </div>
          <div>
            <label htmlFor="edit-description" className="mb-1 block text-sm font-medium">Description</label>
            <textarea id="edit-description" value={editForm.description} onChange={(event) => setEditForm((form) => ({ ...form, description: event.target.value }))} disabled={editSaving} rows={2} className="w-full rounded-md border px-3 py-2" />
          </div>
          <div>
            <label htmlFor="edit-spreadsheet" className="mb-1 block text-sm font-medium">Spreadsheet ID</label>
            <input id="edit-spreadsheet" value={editForm.spreadsheetId} onChange={(event) => setEditForm((form) => ({ ...form, spreadsheetId: event.target.value }))} disabled={editSaving} className="w-full rounded-md border px-3 py-2" placeholder="Google spreadsheet ID" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-sheet" className="mb-1 block text-sm font-medium">Sheet name *</label>
              <input id="edit-sheet" value={editForm.sheetName} onChange={(event) => setEditForm((form) => ({ ...form, sheetName: event.target.value }))} disabled={editSaving} className="w-full rounded-md border px-3 py-2" />
            </div>
            <div>
              <label htmlFor="edit-header" className="mb-1 block text-sm font-medium">Header row *</label>
              <input id="edit-header" type="number" min={1} step={1} value={editForm.headerRow} onChange={(event) => setEditForm((form) => ({ ...form, headerRow: event.target.value === "" ? 0 : Number(event.target.value) }))} disabled={editSaving} className="w-full rounded-md border px-3 py-2" />
            </div>
          </div>
          <div>
            <label htmlFor="edit-mappings" className="mb-1 block text-sm font-medium">Field mappings (JSON)</label>
            <textarea id="edit-mappings" value={editForm.fieldMappingsText} onChange={(event) => setEditForm((form) => ({ ...form, fieldMappingsText: event.target.value }))} disabled={editSaving} rows={5} spellCheck={false} className="w-full rounded-md border px-3 py-2 font-mono text-sm" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-assignment" className="mb-1 block text-sm font-medium">Assignment</label>
              <select id="edit-assignment" value={editForm.assignmentType} onChange={(event) => setEditForm((form) => ({ ...form, assignmentType: event.target.value as "configured" | "unassigned" }))} disabled={editSaving} className="w-full rounded-md border px-3 py-2">
                <option value="unassigned">Unassigned</option>
                <option value="configured">Configured</option>
              </select>
            </div>
            <div>
              <label htmlFor="edit-polling" className="mb-1 block text-sm font-medium">Polling interval (minutes)</label>
              <input id="edit-polling" type="number" min={5} max={1440} step={1} value={editForm.pollingIntervalMinutes} onChange={(event) => setEditForm((form) => ({ ...form, pollingIntervalMinutes: event.target.value === "" ? 0 : Number(event.target.value) }))} disabled={editSaving} className="w-full rounded-md border px-3 py-2" />
            </div>
          </div>
          {editForm.assignmentType === "configured" && (
            <div>
              <label htmlFor="edit-rule" className="mb-1 block text-sm font-medium">Assignment rule *</label>
              <input id="edit-rule" value={editForm.assignmentRule} onChange={(event) => setEditForm((form) => ({ ...form, assignmentRule: event.target.value }))} disabled={editSaving} className="w-full rounded-md border px-3 py-2" />
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" disabled={editSaving} onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" variant="default" disabled={editSaving}>{editSaving ? "Saving..." : "Save Configuration"}</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={deleteOpen} onClose={() => { if (!deleteBusy) setDeleteOpen(false); }} title="Delete Integration">
        <p className="mb-3 text-gray-700">Delete <strong>{integration.name}</strong> permanently?</p>
        <p className="mb-5 text-sm text-gray-500">This removes the integration configuration. Imported integration rows, sync history and audit events are retained. Google Sheets data and credentials for other integrations are not affected.</p>
        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" disabled={deleteBusy} onClick={() => setDeleteOpen(false)}>Cancel</Button>
          <Button type="button" variant="danger" disabled={deleteBusy} onClick={() => void handleDelete()}>{deleteBusy ? "Deleting..." : "Delete Integration"}</Button>
        </div>
      </Modal>

      {latestSyncRun && (
        <Card>
          <CardHeader>
            <CardTitle>Latest Sync</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <span className={`font-medium ${latestSyncRun.status === "success" ? "text-green-600" : latestSyncRun.status === "running" ? "text-amber-700" : "text-red-600"}`}>
                {latestSyncRun.status}
              </span>
              <span className="text-gray-500">Started {new Date(latestSyncRun.startedAt).toLocaleString()}</span>
              <span className="text-gray-500">Read {latestSyncRun.rowsRead}</span>
              <span className="text-gray-500">Created {latestSyncRun.rowsCreated}</span>
              <span className="text-gray-500">Updated {latestSyncRun.rowsUpdated}</span>
              <span className="text-gray-500">Skipped {latestSyncRun.rowsSkipped}</span>
              <span className="text-gray-500">Duplicates {latestSyncRun.duplicateCount}</span>
              <span className="text-gray-500">Errors {latestSyncRun.errorCount}</span>
            </div>
            {latestSyncRun.errorSummary && <p className="mt-3 text-sm text-red-700">{latestSyncRun.errorSummary}</p>}
          </CardContent>
        </Card>
      )}

      {integration.leadSource === "google_sheets" && readiness && (
        <Card>
          <CardHeader><CardTitle>Sync readiness</CardTitle></CardHeader>
          <CardContent>
            <p className={readiness.canSync ? "text-green-600" : "text-amber-700"}>{readiness.canSync ? "Ready for synchronization" : "Synchronization blocked"}</p>
            {!readiness.canSync && <ul className="mt-2 list-disc pl-5 text-sm text-gray-600">{readiness.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul>}
          </CardContent>
        </Card>
      )}

      <TokenModal
        token={newToken}
        title="New integration token"
        warning="The previous token is now revoked. Store this token securely; it cannot be retrieved again."
        onClose={() => setNewToken(null)}
      />
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-500 uppercase">{label}</p>
      <p className="text-gray-900">{value ?? "—"}</p>
    </div>
  );
}
