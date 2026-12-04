import { useState, useEffect, useCallback } from "react";
import { api, getErrorMessage } from "@/lib/api";
import type { SyncRun, SyncRunStatus } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { Input } from "@/components/ui/Input";
import { Search, History, RefreshCw } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

type BadgeVariant = "default" | "secondary" | "success" | "warning" | "destructive";

const STATUS_CONFIG: Record<SyncRunStatus, { label: string; variant: BadgeVariant }> = {
  running: { label: "Running", variant: "warning" },
  success: { label: "Success", variant: "success" },
  partial: { label: "Partial", variant: "warning" },
  failed: { label: "Failed", variant: "destructive" },
  skipped: { label: "Skipped", variant: "secondary" },
};

export default function SyncHistoryPage() {
  const { error } = useToast();
  const [items, setItems] = useState<SyncRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [integrationIdInput, setIntegrationIdInput] = useState("");
  const [integrationIdFilter, setIntegrationIdFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listSyncRuns({
        page: 1,
        limit: 50,
        status: statusFilter || undefined,
        integrationId: integrationIdFilter || undefined,
      });
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      setItems([]);
      error("Failed to load sync runs", getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, integrationIdFilter, error]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Sync History</h2>
          <p className="text-gray-500 mt-1">Monitor synchronization runs.</p>
        </div>
        <Button onClick={() => void load()}><RefreshCw className="w-4 h-4 mr-2" /> Refresh</Button>
      </div>
      <Card className="p-0">
        <CardHeader className="p-5 border-b border-gray-100">
          <div className="flex items-center gap-4">
            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Filter by integration ID, press Enter..."
                className="pl-9"
                value={integrationIdInput}
                onChange={(e) => setIntegrationIdInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") setIntegrationIdFilter(integrationIdInput.trim());
                }}
                onBlur={() => setIntegrationIdFilter(integrationIdInput.trim())}
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-indigo-600">
              <option value="">All statuses</option>
              <option value="success">Success</option>
              <option value="partial">Partial</option>
              <option value="failed">Failed</option>
              <option value="skipped">Skipped</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="p-8 flex items-center justify-center"><div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" /></div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center"><div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4"><History className="w-6 h-6 text-gray-400" /></div><h3 className="text-lg font-semibold text-gray-900">No sync runs</h3><p className="text-gray-500 mt-2">Sync runs appear once integrations are active.</p></div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Integration</TableHead><TableHead className="text-center">Status</TableHead><TableHead className="text-right">Rows Read</TableHead><TableHead className="text-right">Created</TableHead><TableHead className="text-right">Updated</TableHead><TableHead className="text-right">Skipped</TableHead><TableHead className="text-right">Duplicates</TableHead><TableHead className="text-right">Errors</TableHead><TableHead>Started</TableHead><TableHead>Finished</TableHead><TableHead>Error summary</TableHead></TableRow></TableHeader>
                <TableBody>
                  {items.map((run, index) => {
                    const cfg = STATUS_CONFIG[run.status] ?? STATUS_CONFIG.success;
                    return (
                      <TableRow key={run._id ?? `${run.integrationId}-${run.startedAt}-${index}`}>
                        <TableCell className="font-medium">{run.integrationId}</TableCell>
                        <TableCell className="text-center"><Badge variant={cfg.variant}>{cfg.label}</Badge></TableCell>
                        <TableCell className="text-right">{run.rowsRead}</TableCell>
                        <TableCell className="text-right">{run.rowsCreated}</TableCell>
                        <TableCell className="text-right">{run.rowsUpdated}</TableCell>
                        <TableCell className="text-right">{run.rowsSkipped}</TableCell>
                        <TableCell className="text-right">{run.duplicateCount}</TableCell>
                        <TableCell className="text-right">{run.errorCount}</TableCell>
                        <TableCell className="text-sm text-gray-500">{new Date(run.startedAt).toLocaleString()}</TableCell>
                        <TableCell className="text-sm text-gray-500">{run.finishedAt ? new Date(run.finishedAt).toLocaleString() : "In progress"}</TableCell>
                        <TableCell className="max-w-xs whitespace-normal text-sm text-red-700">{run.errorSummary || "-"}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}