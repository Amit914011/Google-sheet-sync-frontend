
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../lib/api";
import { Button } from "../components/ui/Button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/Card";
import { useToast } from "../components/ui/ToastProvider";

interface DashboardSummary {
  totalIntegrations?: number;
  activeIntegrations?: number;
  pausedIntegrations?: number;
  recentSyncErrors?: number;
  lastSyncAt?: string | null;
}

type ApiStatus = "checking" | "connected" | "error";

function isDashboardSummary(value: unknown): value is DashboardSummary {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const summary = value as Record<string, unknown>;

  const numericFields = [
    "totalIntegrations",
    "activeIntegrations",
    "pausedIntegrations",
    "recentSyncErrors",
  ];

  return (
    numericFields.every(
      (field) =>
        summary[field] === undefined ||
        (typeof summary[field] === "number" &&
          Number.isFinite(summary[field])),
    ) &&
    (summary.lastSyncAt === undefined ||
      summary.lastSyncAt === null ||
      typeof summary.lastSyncAt === "string")
  );
}

function formatLastSync(value?: string | null): string {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString();
}

export default function SettingsPage() {
  const { error } = useToast();
  const navigate = useNavigate();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");

  useEffect(() => {
    let cancelled = false;

    async function loadSummary() {
      setLoading(true);
      setApiStatus("checking");

      try {
        const data: unknown = await api.getDashboardSummary();

        if (data != null && !isDashboardSummary(data)) {
          throw new Error("Dashboard summary contains invalid data.");
        }

        if (!cancelled) {
          setSummary((data as DashboardSummary | null) ?? null);
          setApiStatus("connected");
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setSummary(null);
          setApiStatus("error");

          error("Failed to load settings", getErrorMessage(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadSummary();

    return () => {
      cancelled = true;
    };
  }, [error]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">
          Settings
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          View dashboard statistics and check your API connection.
        </p>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Dashboard Summary</CardTitle>
          </CardHeader>

          <CardContent>
            {loading ? (
              <div
                className="flex items-center gap-3 py-6"
                role="status"
                aria-live="polite"
              >
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
                <p className="text-sm text-gray-500">
                  Loading dashboard summary...
                </p>
              </div>
            ) : summary ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs font-medium uppercase text-gray-500">
                    Total Integrations
                  </p>
                  <p className="mt-1 text-3xl font-bold text-gray-900">
                    {summary.totalIntegrations ?? 0}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase text-gray-500">
                    Active
                  </p>
                  <p className="mt-1 text-3xl font-bold text-green-600">
                    {summary.activeIntegrations ?? 0}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase text-gray-500">
                    Paused
                  </p>
                  <p className="mt-1 text-3xl font-bold text-amber-600">
                    {summary.pausedIntegrations ?? 0}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase text-gray-500">
                    Recent Errors
                  </p>
                  <p className="mt-1 text-3xl font-bold text-red-600">
                    {summary.recentSyncErrors ?? 0}
                  </p>
                </div>
              </div>
            ) : (
              <div className="py-4">
                <p className="text-sm text-gray-600">
                  Summary data is currently unavailable.
                </p>

                <Button
                  type="button"
                  variant="outline"
                  className="mt-4"
                  onClick={() => window.location.reload()}
                >
                  Retry
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>API Status</CardTitle>
          </CardHeader>

          <CardContent>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-gray-700">
                Dashboard Summary API:
              </span>

              <span
                className={
                  apiStatus === "connected"
                    ? "rounded-full bg-green-100 px-3 py-1 text-sm font-medium text-green-700"
                    : apiStatus === "error"
                      ? "rounded-full bg-red-100 px-3 py-1 text-sm font-medium text-red-700"
                      : "rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-700"
                }
              >
                {apiStatus === "connected"
                  ? "Connected"
                  : apiStatus === "error"
                    ? "Connection failed"
                    : "Checking..."}
              </span>
            </div>

            <p className="mt-3 text-sm text-gray-500">
              {apiStatus === "connected"
                ? "The dashboard summary endpoint responded successfully."
                : apiStatus === "error"
                  ? "The summary request failed. Check the backend and API route."
                  : "Checking the dashboard summary endpoint..."}
            </p>

            {summary && (
              <p className="mt-3 text-sm text-gray-500">
                <span className="font-medium text-gray-700">
                  Last sync:
                </span>{" "}
                {formatLastSync(summary.lastSyncAt)}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>About</CardTitle>
          </CardHeader>

          <CardContent className="space-y-2 text-sm text-gray-600">
            <p>Google Sheets Automation Dashboard</p>
            <p>Version 0.1.0</p>
            <p>
              Manage and monitor your Google Sheets integrations.
            </p>
          </CardContent>
        </Card>

        <div className="flex justify-start pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/")}
          >
            ← Back to Dashboard
          </Button>
        </div>
      </div>
    </main>
  );
}
