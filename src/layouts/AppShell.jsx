import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { CheckCircle2, CloudUpload, AlertTriangle, LogOut } from "lucide-react";
import { getExpenses, getFamilyDisplayNames } from "../api/expensesApi";
import { useAutosave } from "../hooks/useAutosave";
import LoadingSpinner from "../components/LoadingSpinner";
import { SidebarBrand, SidebarNav, SidebarFooter, MobileNavBar, MobileTopHeader } from "../components/Sidebar";

// The one shell every signed-in page (Dashboard, Expenses, Payments,
// Categories, Children, Contributors, JSON) renders inside — see the nested
// routes in App.jsx. Owns the payload fetch and the autosave hook once, so
// every page gets identical sidebar/nav chrome and identical save behavior
// instead of two drifting implementations.
export default function AppShell() {
  const location = useLocation();
  const [initialPayload, setInitialPayload] = useState(location.state?.payload || null);
  const [loading, setLoading] = useState(!location.state?.payload);

  useEffect(() => {
    if (location.state?.payload) {
      setInitialPayload(location.state.payload);
      setLoading(false);
      return;
    }
    if (initialPayload !== null) return; // already loaded once this mount
    let ignore = false;
    (async () => {
      try {
        const data = await getExpenses();
        if (!ignore) setInitialPayload(data);
      } catch {
        if (!ignore) setInitialPayload(null);
      } finally {
        if (!ignore) setLoading(false);
      }
    })();
    return () => { ignore = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  const { payload, update: setPayload, status, error } = useAutosave(initialPayload);

  const familyNames = getFamilyDisplayNames(payload || {});
  const handleLogout = () => { window.location.href = `/.auth/logout`; };

  const statusLabel = status === "saving" ? "Saving…" : status === "error" ? "Couldn't save" : "Saved";
  const StatusIcon = status === "saving" ? CloudUpload : status === "error" ? AlertTriangle : CheckCircle2;
  const statusIconClass = status === "saving" ? "text-secondary" : status === "error" ? "text-danger" : "text-success";

  return (
    <div className="container-fluid bg-light px-0">
      <div className="row g-0">

        {/* MOBILE TOP HEADER (< lg) */}
        <MobileTopHeader familyNames={familyNames}>
          <button
            type="button"
            onClick={handleLogout}
            className="btn btn-sm btn-outline-light d-flex align-items-center justify-content-center"
            aria-label="Logout"
            title="Logout"
            style={{ width: "2.25rem", height: "2.25rem" }}
          >
            <LogOut size={16} />
          </button>
        </MobileTopHeader>

        {/* MOBILE NAVIGATION (< lg) - fixed to the bottom, see Sidebar.jsx */}
        <MobileNavBar payload={payload} />

        {/* DESKTOP SIDEBAR - one shape shared by every page: brand, nav,
            save-status, identity. No page-specific widgets here; Dashboard's
            own stats/cards live in its main content, not the sidebar. */}
        <aside
          className="col-lg-3 col-xl-2 bg-dark text-white p-3 d-none d-lg-flex flex-column justify-content-between"
          style={{ height: "100dvh", position: "sticky", top: 0, overflowY: "auto" }}
        >
          <div>
            <div className="mb-4">
              <SidebarBrand familyNames={familyNames} />
            </div>
            <SidebarNav payload={payload} />
          </div>

          <div className="d-flex flex-column flex-shrink-0">
            <div className="mt-4 pt-3 border-top border-secondary border-opacity-25 d-flex align-items-center gap-2 px-2 text-muted small">
              <StatusIcon size={16} className={`flex-shrink-0 ${statusIconClass}`} />
              <span className="text-white-50">{statusLabel}</span>
            </div>

            <SidebarFooter familyNames={familyNames} onLogout={handleLogout} />
          </div>
        </aside>

        {/* MAIN CONTENT AREA — bottom padding clears the fixed mobile tab bar */}
        <main className="col-12 col-lg p-3 p-lg-4 overflow-hidden pb-mobile-nav">
          {status === "error" && error && (
            <div className="alert alert-danger alert-dismissible d-flex align-items-start gap-2 p-3 small mb-3" role="alert">
              <div className="flex-grow-1">
                <strong>Couldn't save:</strong> {error}
              </div>
            </div>
          )}
          {loading ? (
            <LoadingSpinner />
          ) : (
            <Outlet context={{ payload, setPayload }} />
          )}
        </main>

      </div>
    </div>
  );
}
