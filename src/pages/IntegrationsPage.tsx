import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUpRight, Plus, RefreshCw, Sheet, Workflow } from "lucide-react";
import { api, getErrorMessage } from "../lib/api";
import type { AuditAwareResponse } from "../lib/api";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { useToast } from "../components/ui/ToastProvider";
import { Modal } from "../components/ui/Modal";

type IntegrationStatus = "draft" | "active" | "paused" | "archived";

interface Integration {
  integrationId: string;
  name?: string | null;
  leadSource?: string | null;
  status?: IntegrationStatus | null;
  lastSyncAt?: string | null;
}

const STATUS_CONFIG: Record<IntegrationStatus, { label: string; variant: "secondary" | "success" | "warning" | "destructive"; className: string }> = {
  draft: { label: "Draft", variant: "secondary", className: "integration-status-draft" },
  active: { label: "Active", variant: "success", className: "integration-status-active" },
  paused: { label: "Paused", variant: "warning", className: "integration-status-paused" },
  archived: { label: "Archived", variant: "destructive", className: "integration-status-archived" },
};

interface ArchiveTarget { id: string; name: string }

export default function IntegrationsPage() {
  const { success, warning, error } = useToast();
  const navigate = useNavigate();
  const [items, setItems] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [deleteModal, setDeleteModal] = useState<ArchiveTarget | null>(null);

  const load = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    try {
      const res = await api.listIntegrations({ page: 1, limit: 20 });
      setLoadError(false);
      const received: unknown = res?.items;
      const safeItems = Array.isArray(received)
        ? received.filter((item): item is Integration => item !== null && typeof item === "object" && typeof item.integrationId === "string" && item.integrationId.length > 0)
        : [];
      setItems(safeItems);
    } catch (err) {
      setItems([]);
      setLoadError(true);
      error("Failed to load integrations", getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [error]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(false); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const handleStatusChange = async (integration: Integration, action: "pause" | "resume") => {
    const id = integration.integrationId;
    setActionLoading(id);
    try {
      const result: AuditAwareResponse = action === "resume"
        ? await api.resumeIntegration(id)
        : await api.pauseIntegration(id);
      success(action === "resume" ? "Integration resumed successfully" : "Integration paused successfully");
      if (result.auditWarning) warning("Mutation completed with an audit warning", result.auditWarning);
      await load();
    } catch (err) {
      error(action === "resume" ? "Failed to resume integration" : "Failed to pause integration", getErrorMessage(err));
    } finally {
      setActionLoading(null);
    }
  };

  const handleArchive = async () => {
    if (!deleteModal) return;
    setActionLoading(deleteModal.id);
    try {
      const result = await api.archiveIntegration(deleteModal.id);
      success("Integration archived successfully");
      if (result.auditWarning) warning("Mutation completed with an audit warning", result.auditWarning);
      setDeleteModal(null);
      await load();
    } catch (err) {
      error("Failed to archive integration", getErrorMessage(err));
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="integration-page">
      <header className="integration-page-header">
        <div>
          <p className="integration-eyebrow">WORKSPACE</p>
          <h2 className="integration-page-title">Integrations</h2>
          <p className="integration-page-description">Connect your tools and keep every data flow easy to manage.</p>
        </div>
        <Button className="integration-create-button" onClick={() => navigate("/integrations/create")}>
          <Plus className="mr-2 h-4 w-4" /> Create Integration
        </Button>
      </header>

      <section className="integration-list-panel" aria-labelledby="connections-title">
        <div className="integration-list-heading">
          <div>
            <h3 id="connections-title">Your connections</h3>
            <p>Review status, activity, and settings for each integration.</p>
          </div>
          {!loading && !loadError && <span className="integration-count">{items.length} shown</span>}
        </div>

        {loading ? (
          <div className="integration-loading" role="status" aria-label="Loading integrations">
            <span className="integration-spinner" />
            <span>Loading your integrations…</span>
          </div>
        ) : loadError ? (
          <div className="integration-empty-state" role="alert">
            <div className="integration-empty-icon"><RefreshCw size={20} /></div>
            <h4>We couldn’t load your integrations</h4>
            <p>Check your connection and try again.</p>
            <Button variant="outline" onClick={() => void load()}><RefreshCw size={15} className="mr-2" /> Try again</Button>
          </div>
        ) : items.length === 0 ? (
          <div className="integration-empty-state">
            <div className="integration-empty-icon"><Workflow size={21} /></div>
            <h4>No integrations yet</h4>
            <p>Create your first connection to start managing sheet data flows.</p>
            <Button className="integration-create-button" onClick={() => navigate("/integrations/create")}><Plus size={16} className="mr-2" /> Create Integration</Button>
          </div>
        ) : (
          <>
            <div className="integration-list-columns" aria-hidden="true">
              <span>Integration</span><span>Source</span><span>Status</span><span>Last sync</span><span className="integration-actions-label">Actions</span>
            </div>
            <ul className="integration-list">
              {items.map((integration) => {
                const id = integration.integrationId;
                const name = integration.name?.trim() || "Unnamed Integration";
                const source = integration.leadSource?.replaceAll("_", " ") || "Unknown source";
                const status: IntegrationStatus = integration.status && integration.status in STATUS_CONFIG ? integration.status : "draft";
                const config = STATUS_CONFIG[status];
                const busy = actionLoading === id;
                const SourceIcon = integration.leadSource === "google_sheets" ? Sheet : Workflow;
                return (
                  <li className="integration-list-row" key={id}>
                    <div className="integration-identity">
                      <span className="integration-source-icon" aria-hidden="true"><SourceIcon size={18} /></span>
                      <div className="integration-name-block">
                        <Link className="integration-name" to={`/integrations/${id}`}>{name}<ArrowUpRight size={14} aria-hidden="true" /></Link>
                        <span className="integration-id">ID · {id}</span>
                      </div>
                    </div>
                    <div className="integration-source-cell"><span className="integration-mobile-label">Source</span><span>{source}</span></div>
                    <div className="integration-status-cell"><span className="integration-mobile-label">Status</span><Badge variant={config.variant} className={`integration-status-badge ${config.className}`}><span className="status-dot" />{config.label}</Badge></div>
                    <div className="integration-sync-cell"><span className="integration-mobile-label">Last sync</span><span className="integration-sync-value">{integration.lastSyncAt ? new Date(integration.lastSyncAt).toLocaleString() : "Never synced"}</span></div>
                    <div className="integration-actions">
                      <Button variant="outline" size="sm" onClick={() => navigate(`/integrations/${id}`)}>View</Button>
                      {status !== "archived" && status !== "active" && <Button variant="outline" size="sm" disabled={busy} onClick={() => void handleStatusChange(integration, "resume")}>{busy ? "Please wait…" : "Resume"}</Button>}
                      {status === "active" && <Button variant="outline" size="sm" disabled={busy} onClick={() => void handleStatusChange(integration, "pause")}>{busy ? "Please wait…" : "Pause"}</Button>}
                      {status !== "archived" && <Button variant="danger" size="sm" disabled={busy} onClick={() => setDeleteModal({ id, name })}>Archive</Button>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <Modal isOpen={deleteModal !== null} onClose={() => { if (actionLoading === null) setDeleteModal(null); }} title="Archive Integration">
        <p className="mb-4 text-gray-700">Archive <strong>{deleteModal?.name ?? "Unnamed Integration"}</strong>?</p>
        <p className="mb-4 text-sm text-gray-500">This action may affect the integration’s availability.</p>
        <div className="flex justify-end gap-3">
          <Button variant="outline" disabled={actionLoading !== null} onClick={() => setDeleteModal(null)}>Cancel</Button>
          <Button variant="danger" disabled={deleteModal === null || actionLoading !== null} onClick={() => void handleArchive()}>{actionLoading !== null ? "Archiving…" : "Archive"}</Button>
        </div>
      </Modal>
    </div>
  );
}
