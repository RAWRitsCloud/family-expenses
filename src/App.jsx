import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Sun, Moon, MonitorCog } from "lucide-react";
import { AuthProvider } from "./context/auth";
import { ToastProvider } from "./context/toast";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { useThemePreference } from "./hooks/useThemePreference";

import Login from "./pages/login";
import AccessDenied from "./pages/access-denied";
import Dashboard from "./pages/dashboard";
import AppShell from "./layouts/AppShell";
import Expenses from "./pages/editor/expenses";
import Payments from "./pages/editor/payments";
import Categories from "./pages/editor/categories";
import Children from "./pages/editor/children";
import Contributors from "./pages/editor/contributors";
import JsonEditor from "./pages/editor/json";

// Cycles light -> dark -> system (follow OS), so a desktop user can check
// dark mode without having to change their OS/browser setting. Floating and
// global (rendered once here) rather than duplicated per page. Small and
// icon-only (not the wide text pill this started as) so it reads as a
// corner badge rather than something overlapping real content.
function ThemeToggle({ preference, setPreference }) {
  const next = { light: "dark", dark: "system", system: "light" }[preference];
  const icon =
    preference === "light" ? <Sun size={16} /> : preference === "dark" ? <Moon size={16} /> : <MonitorCog size={16} />;
  const label =
    preference === "light" ? "Light" : preference === "dark" ? "Dark" : "System";

  return (
    <button
      type="button"
      className="btn btn-sm btn-dark d-flex align-items-center justify-content-center shadow rounded-circle position-fixed"
      style={{ bottom: "1rem", right: "1rem", width: "36px", height: "36px", zIndex: 1100, opacity: 0.85 }}
      onClick={() => setPreference(next)}
      aria-label={`Theme: ${label}. Click to switch to ${next}.`}
      title={`Theme: ${label} (click to switch to ${next})`}
    >
      {icon}
    </button>
  );
}

// Every signed-in page now carries the theme toggle in its sidebar footer
// (see SidebarFooter) — this floating button is only needed where there's no
// sidebar at all, i.e. the public login/access-denied pages.
function PublicThemeToggle({ preference, setPreference }) {
  const location = useLocation();
  const isPublicPage = location.pathname === "/login" || location.pathname === "/access-denied";
  if (!isPublicPage) return null;
  return <ThemeToggle preference={preference} setPreference={setPreference} />;
}

export default function App() {
  const { preference, setPreference } = useThemePreference();
  return (
    <AuthProvider>
      <ToastProvider>
      <BrowserRouter>
        <PublicThemeToggle preference={preference} setPreference={setPreference} />
        <Routes>
          {/* Public Login Route */}
          <Route path="/login" element={<Login />} />
          <Route path="/access-denied" element={<AccessDenied />} />

          {/* Protected Routes (Requires 'family' role) — all share one AppShell
              (sidebar/nav/autosave), Dashboard included, so there's one shell
              implementation instead of two drifting copies. */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/expenses" element={<Expenses />} />
              <Route path="/payments" element={<Payments />} />
              <Route path="/categories" element={<Categories />} />
              <Route path="/children" element={<Children />} />
              <Route path="/contributors" element={<Contributors />} />
              <Route path="/json" element={<JsonEditor />} />

              {/* Legacy /editor/* links — these pages used to live in a separate
                  "editing mode" section; now every page is a flat, equal peer in
                  the nav, so redirect any old bookmark/link to its new home. */}
              <Route path="/editor">
                <Route index element={<Navigate to="/expenses" replace />} />
                <Route path="expenses" element={<Navigate to="/expenses" replace />} />
                <Route path="payments" element={<Navigate to="/payments" replace />} />
                <Route path="categories" element={<Navigate to="/categories" replace />} />
                <Route path="children" element={<Navigate to="/children" replace />} />
                <Route path="contributors" element={<Navigate to="/contributors" replace />} />
                <Route path="family" element={<Navigate to="/children" replace />} />
                <Route path="json" element={<Navigate to="/json" replace />} />
              </Route>
            </Route>
          </Route>

          {/* Catch-all Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}