import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "@/lib/api";
import type { DashboardSummary, Integration } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { Plus, Clock, AlertCircle, CheckCircle, TrendingUp, Sheet, Workflow, ArrowUpRight } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

function SkeletonLine({ h = 16, w = "100%" }: { h?: number | string; w?: number | string }) {
  return (
    <div className="animate-pulse rounded-md bg-gray-200" style={{ height: h, width: w }} />
  );
}

export default function OverviewPage() {
  const { error } = useToast();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      // Load independently so one failing request does not blank the other.
      const [listResult, summaryResult] = await Promise.allSettled([
        api.listIntegrations({ limit: 5 }),
        api.getDashboardSummary(),
      ]);

      if (cancelled) return;

      if (listResult.status === "fulfilled") {
        setIntegrations(Array.isArray(listResult.value?.items) ? listResult.value.items : []);
      } else {
        error("Failed to load integrations", getErrorMessage(listResult.reason));
      }

      if (summaryResult.status === "fulfilled") {
        setSummary(summaryResult.value ?? null);
      } else {
        error("Failed to load dashboard summary", getErrorMessage(summaryResult.reason));
      }

      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [error]);

  const handleCreate = () => navigate("/integrations/create");

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Overview</h2>
          <p className="text-gray-500 mt-1">
            Monitor your Google Sheets integrations and sync activity.
          </p>
        </div>
        <Button onClick={handleCreate}>
          <Plus className="w-4 h-4 mr-2" /> Create Integration
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          title="Total Integrations"
          value={loading ? <SkeletonLine w={48} /> : summary?.totalIntegrations ?? 0}
          subtitle="All configured integrations"
          icon={<TrendingUp className="w-5 h-5" />}
        />
        <SummaryCard
          title="Active"
          value={loading ? <SkeletonLine w={48} /> : summary?.activeIntegrations ?? 0}
          subtitle="Integrations currently running"
          icon={<CheckCircle className="w-5 h-5 text-green-600" />}
        />
        <SummaryCard
          title="Paused"
          value={loading ? <SkeletonLine w={48} /> : summary?.pausedIntegrations ?? 0}
          subtitle="Paused integrations"
          icon={<Clock className="w-5 h-5 text-amber-600" />}
        />
        <SummaryCard
          title="Recent Errors"
          value={loading ? <SkeletonLine w={48} /> : summary?.recentSyncErrors ?? 0}
          subtitle="Sync errors in last 24h"
          icon={<AlertCircle className="w-5 h-5 text-red-600" />}
        />
      </div>
      {loading ? (
        <div className="space-y-4">
          <SkeletonLine h={100} w="60%" />
          <SkeletonLine h={100} w="80%" />
        </div>
      ) : integrations.length === 0 ? (
        <EmptyState
          title="No integrations yet"
          description="Get started by creating your first Google Sheets integration."
          actionLabel="Create Integration"
          onAction={handleCreate}
        />
      ) : (
        <RecentIntegrationsTable integrations={integrations} />
      )}
    </div>
  );
}

function SummaryCard({
  title,
  value,
  subtitle,
  icon,
}: {
  title: string;
  value: React.ReactNode;
  subtitle: string;
  icon: React.ReactNode;
}) {
  return (
    <Card className="p-5">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium text-gray-500">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-end gap-2">
          <span className="text-3xl font-bold text-gray-900">{value}</span>
        </div>
        <p className="text-xs text-gray-500 mt-2">{subtitle}</p>
        <div className="absolute right-5 top-5 text-gray-200">{icon}</div>
      </CardContent>
    </Card>
  );
}

function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <Card className="flex flex-col items-center justify-center py-16 text-center border-dashed border-gray-200">
      <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-4">
        <Plus className="w-6 h-6 text-gray-400" />
      </div>
      <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
      <p className="text-gray-500 mt-2 max-w-md">{description}</p>
      <Button onClick={onAction} className="mt-4">
        {actionLabel}
      </Button>
    </Card>
  );
}

function RecentIntegrationsTable({ integrations }: { integrations: Integration[] }) {
  const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "success" | "warning" | "destructive"; className: string }> = {
    draft: { label: "Draft", variant: "secondary", className: "integration-status-draft" },
    active: { label: "Active", variant: "success", className: "integration-status-active" },
    paused: { label: "Paused", variant: "warning", className: "integration-status-paused" },
    archived: { label: "Archived", variant: "destructive", className: "integration-status-archived" },
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-4">
        <div>
        <CardTitle>Recent Integrations</CardTitle>
        <CardDescription>Last {Math.min(integrations.length, 5)} integrations</CardDescription>
        </div>
        <Link className="integration-all-link" to="/integrations">View all <ArrowUpRight size={14} /></Link>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last Sync</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {integrations.slice(0, 5).map((int) => {
              const cfg = statusConfig[int.status] ?? statusConfig.draft;
              const SourceIcon = int.leadSource === "google_sheets" ? Sheet : Workflow;
              return (
                <TableRow key={int.integrationId}>
                  <TableCell className="font-medium"><span className="recent-integration-name"><span className="integration-source-icon"><SourceIcon size={16} /></span><span>{int.name || "Unnamed Integration"}</span></span></TableCell>
                  <TableCell className="capitalize">{int.leadSource?.replaceAll("_", " ") || "Unknown source"}</TableCell>
                  <TableCell>
                    <Badge variant={cfg.variant} className={`integration-status-badge ${cfg.className}`}><span className="status-dot" />{cfg.label}</Badge>
                  </TableCell>
                  <TableCell>
                    {int.lastSyncAt ? (
                      <span className="text-sm text-gray-500">
                        {new Date(int.lastSyncAt).toLocaleDateString()}
                      </span>
                    ) : (
                      <span className="text-sm text-gray-400">Never</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Link className="integration-view-link" to={`/integrations/${int.integrationId}`}>
                      View <ArrowUpRight size={14} />
                    </Link>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
