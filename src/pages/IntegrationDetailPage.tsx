import { useCallback, useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../lib/api";
import type { Integration, IntegrationStatus } from "../lib/api";
import { Button } from "../components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/Table";
import { useToast } from "../components/ui/ToastProvider";
import { TokenModal } from "../components/TokenModal";

type BadgeVariant = "default" | "secondary" | "success" | "warning" | "destructive";

const STATUS_CONFIG: Record<IntegrationStatus, { label: string; variant: BadgeVariant }> = {
  draft: { label: "Draft", variant: "secondary" },
  active: { label: "Active", variant: "success" },
  paused: { label: "Paused", variant: "warning" },
  archived: { label: "Archived", variant: "destructive" },
};

export default function IntegrationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { success, error } = useToast();
  const navigate = useNavigate();
  const [integration, setIntegration] = useState<Integration | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [newToken, setNewToken] = useState<string | null>(null);

  const load = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      if (!id) return;
      try {
        const res = await api.getIntegration(id);
        if (!isCancelled()) setIntegration(res?.integration ?? null);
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

  const runAction = async (action: () => Promise<unknown>, successMessage: string, failureMessage: string) => {
    setBusy(true);
    try {
      await action();
      success(successMessage);
      await load();
    } catch (err) {
      error(failureMessage, getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleArchive = async () => {
    if (!id || !integration) return;
    if (!window.confirm(`Archive "${integration.name}"? Its credentials will be revoked.`)) return;

    setBusy(true);
    try {
      await api.archiveIntegration(id);
      success("Integration archived");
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
    } catch (err) {
      error("Failed to rotate token", getErrorMessage(err));
    } finally {
      setBusy(false);
    }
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
                    disabled={busy}
                    onClick={() => void runAction(() => api.pauseIntegration(id), "Integration paused", "Failed to pause integration")}
                  >
                    Pause
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={busy}
                    onClick={() => void runAction(() => api.resumeIntegration(id), "Integration resumed", "Failed to resume integration")}
                  >
                    Resume
                  </Button>
                )}
                {/* No edit page exists yet; the backend PATCH endpoint is ready for one. */}
                <Button variant="outline" className="w-full" disabled title="Editing is not available yet">
                  Edit Configuration
                </Button>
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
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {integration.lastSyncAt && (
        <Card>
          <CardHeader>
            <CardTitle>Last Sync</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4 text-sm">
              <span className={`font-medium ${integration.lastSyncStatus === "success" ? "text-green-600" : "text-red-600"}`}>
                {integration.lastSyncStatus ?? "unknown"}
              </span>
              <span className="text-gray-500">{new Date(integration.lastSyncAt).toLocaleString()}</span>
            </div>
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
