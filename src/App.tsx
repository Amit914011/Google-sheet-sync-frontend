import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import * as React from "react";
import { AuthProvider, useAuth } from "@/auth/AuthContext";

// Page components (lazy loaded)
const OverviewPage = React.lazy(() => import("@/pages/OverviewPage"));
const IntegrationsPage = React.lazy(() => import("@/pages/IntegrationsPage"));
const LeadsPage = React.lazy(() => import("@/pages/LeadsPage"));
const CreateIntegrationPage = React.lazy(() => import("@/pages/CreateIntegrationPage"));
const SyncHistoryPage = React.lazy(() => import("@/pages/SyncHistoryPage"));
const ScriptTemplatesPage = React.lazy(() => import("@/pages/ScriptTemplatesPage"));
const IntegrationDetailPage = React.lazy(() => import("@/pages/IntegrationDetailPage"));
const SettingsPage = React.lazy(() => import("@/pages/SettingsPage"));
const LoginPage = React.lazy(() => import("@/pages/LoginPage"));

function Layout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const location = useLocation();

  return (
    <div className="app-shell min-h-screen text-gray-900 md:pl-64">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <Header
        title={getPageTitle(location.pathname)}
        onMenuToggle={() => setSidebarOpen((prev) => !prev)}
      />
      <main className="app-main max-w-7xl mx-auto px-6 py-8">
        <ErrorBoundary>
          <React.Suspense
            fallback={
              <div className="flex items-center justify-center p-8" role="status" aria-label="Loading page">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
              </div>
            }
          >
            {children}
          </React.Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}

function ProtectedDashboard() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="auth-loading" role="status">Checking your session…</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Layout><Routes>
    <Route path="/" element={<OverviewPage />} />
    <Route path="/integrations" element={<IntegrationsPage />} />
    <Route path="/leads" element={<LeadsPage />} />
    <Route path="/integrations/create" element={<CreateIntegrationPage />} />
    <Route path="/integrations/:id" element={<IntegrationDetailPage />} />
    <Route path="/sync-history" element={<SyncHistoryPage />} />
    <Route path="/script-templates" element={<ScriptTemplatesPage />} />
    <Route path="/settings" element={<SettingsPage />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Layout>;
}

function getPageTitle(path: string): string {
  if (path === "/") return "Overview";
  if (path === "/integrations") return "Integrations";
  if (path === "/leads") return "Leads";
  if (path.startsWith("/integrations/create")) return "Create Integration";
  if (path.startsWith("/integrations/")) return "Integration Details";
  if (path === "/sync-history") return "Sync History";
  if (path === "/script-templates") return "Script Templates";
  if (path === "/settings") return "Settings";
  return "Dashboard";
}

export default function App() {
  return (
    <ToastProvider><BrowserRouter basename="/"><AuthProvider>
      <Routes>
        <Route path="/login" element={<React.Suspense fallback={<div className="auth-loading">Loading…</div>}><LoginPage /></React.Suspense>} />
        <Route path="/*" element={<ProtectedDashboard />} />
      </Routes>
    </AuthProvider></BrowserRouter></ToastProvider>
  );
}
