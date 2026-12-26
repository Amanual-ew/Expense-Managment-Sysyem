import { Navigate, Route, Routes } from "react-router";
import { useAuth } from "./store/auth";
import { AppShell } from "./components/layout/AppShell";
import Account from "./pages/Account";
import Approvals from "./pages/Approvals";
import Assets from "./pages/Assets";
import AuditLogs from "./pages/AuditLogs";
import Budgets from "./pages/Budgets";
import Categories from "./pages/Categories";
import Dashboard from "./pages/Dashboard";
import Departments from "./pages/Departments";
import ExpenseDetail from "./pages/ExpenseDetail";
import Expenses from "./pages/Expenses";
import Login from "./pages/Login";
import Maintenance from "./pages/Maintenance";
import Notifications from "./pages/Notifications";
import Payments from "./pages/Payments";
import Projects from "./pages/Projects";
import Reports from "./pages/Reports";
import ResourceRequests from "./pages/ResourceRequests";
import Users from "./pages/Users";

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-navy-50">
        <div className="text-sm text-navy-400">Loading…</div>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<AppShell />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/expense" element={<Navigate to="/expenses" replace />} />
        <Route path="/expenses" element={<Expenses />} />
        <Route path="/expenses/:id" element={<ExpenseDetail />} />
        <Route path="/approvals" element={<Approvals />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/budgets" element={user.role === "SUPER_ADMIN" ? <Navigate to="/" replace /> : <Budgets />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/assets" element={<Assets />} />
        <Route path="/resource-requests" element={<ResourceRequests />} />
        <Route path="/maintenance" element={<Maintenance />} />
        <Route path="/categories" element={<Categories />} />
        {/* Report generation is restricted to Finance and Resource Management (backend enforces the same rule). */}
        <Route
          path="/reports"
          element={user.role === "FINANCE_OFFICER" || user.role === "RESOURCE_MANAGER" ? <Reports /> : <Navigate to="/" replace />}
        />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/audit" element={<AuditLogs />} />
        {user.role === "SUPER_ADMIN" && (
          <>
            <Route path="/users" element={<Users />} />
            <Route path="/departments" element={<Departments />} />
          </>
        )}
        <Route path="/account" element={<Account />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
