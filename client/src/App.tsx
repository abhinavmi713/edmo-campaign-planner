import { Loader2 } from "lucide-react";
import { useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useParams } from "react-router-dom";
import { AccessDenied } from "./components/AccessDenied";
import { AppShell } from "./components/AppShell";
import { AuditLog } from "./components/AuditLog";
import { NewPlan } from "./components/plans/NewPlan";
import { PlanList } from "./components/plans/PlanList";
import { PlanWorkspace } from "./components/plans/PlanWorkspace";
import { PageHeader } from "./components/ui";
import { api } from "./lib/api";
import { useSession } from "./lib/session";
import { LoginPage } from "./pages/LoginPage";

function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Loader2 className="size-6 animate-spin text-brand-700" />
    </div>
  );
}

function PlannerGate() {
  const { session, signedOut, isLoading } = useSession();
  const denied = session !== undefined && !session.canUsePlanner;

  useEffect(() => {
    if (denied) api("/api/auth/planner-access").catch(() => undefined);
  }, [denied]);

  if (signedOut) return <Navigate to="/login" replace />;
  if (isLoading || !session) return <FullPageSpinner />;
  if (denied) return <AccessDenied user={session.user} />;
  return (
    <AppShell user={session.user}>
      <Outlet />
    </AppShell>
  );
}

function PlanRoute() {
  const { id } = useParams();
  return <PlanWorkspace key={id} planId={id!} />;
}

function AuditPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Compliance"
        title="Audit log"
        description="Every edit, approval, launch and denied access attempt, newest first."
      />
      <AuditLog />
    </div>
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<PlannerGate />}>
        <Route index element={<PlanList />} />
        <Route path="plans/new" element={<NewPlan />} />
        <Route path="plans/:id" element={<PlanRoute />} />
        <Route path="audit" element={<AuditPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
