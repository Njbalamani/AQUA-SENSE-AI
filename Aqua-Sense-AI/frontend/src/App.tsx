import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Droplets } from "lucide-react";
import { Layout } from "./components/Layout";
import { Card, EmptyState, Spinner } from "./components/ui";
import { useAuth } from "./lib/auth";
import { ADMIN_ROLES } from "./lib/constants";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { DashboardPage } from "./pages/DashboardPage";
import { SourcesPage } from "./pages/SourcesPage";
import { SamplesPage } from "./pages/SamplesPage";
import { QualityPage } from "./pages/QualityPage";
import { PredictionsPage } from "./pages/PredictionsPage";
import { RiskPage } from "./pages/RiskPage";
import { ConsumptionPage } from "./pages/ConsumptionPage";
import { AnomaliesPage } from "./pages/AnomaliesPage";
import { ReservoirsPage } from "./pages/ReservoirsPage";
import { DistributionPage } from "./pages/DistributionPage";
import { ForecastingPage } from "./pages/ForecastingPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { ModelsPage } from "./pages/ModelsPage";
import { AuditPage } from "./pages/AuditPage";
import { UsersPage } from "./pages/UsersPage";
import { ProfilePage } from "./pages/ProfilePage";
import { ReportsPage } from "./pages/ReportsPage";
import { NotFoundPage } from "./pages/NotFoundPage";

function BootScreen() {
  return (
    <div className="boot-screen">
      <div className="brand-mark">
        <Droplets size={24} />
      </div>
      <Spinner large />
      <div className="small faint">Loading AquaSense AI…</div>
    </div>
  );
}

function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <BootScreen />;
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }
  return <Layout />;
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <BootScreen />;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function RequireRole({ roles, children }: { roles: string[]; children: React.ReactNode }) {
  const { hasRole, loading } = useAuth();
  if (loading) return null;
  if (!hasRole(roles)) {
    return (
      <Card>
        <EmptyState
          title="Access denied"
          hint="Your role does not have permission to view this page. Contact an administrator if you believe this is an error."
        />
      </Card>
    );
  }
  return <>{children}</>;
}

export function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnly>
            <LoginPage />
          </PublicOnly>
        }
      />
      <Route
        path="/register"
        element={
          <PublicOnly>
            <RegisterPage />
          </PublicOnly>
        }
      />

      <Route element={<RequireAuth />}>
        <Route index element={<DashboardPage />} />
        <Route path="sources" element={<SourcesPage />} />
        <Route path="samples" element={<SamplesPage />} />
        <Route path="quality" element={<QualityPage />} />
        <Route path="predictions" element={<PredictionsPage />} />
        <Route path="risk" element={<RiskPage />} />
        <Route path="consumption" element={<ConsumptionPage />} />
        <Route path="anomalies" element={<AnomaliesPage />} />
        <Route path="reservoirs" element={<ReservoirsPage />} />
        <Route path="distribution" element={<DistributionPage />} />
        <Route path="forecasting" element={<ForecastingPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="models" element={<ModelsPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route
          path="users"
          element={
            <RequireRole roles={ADMIN_ROLES}>
              <UsersPage />
            </RequireRole>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
