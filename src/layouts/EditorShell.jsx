import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { CheckCircle2, CloudUpload, LogOut } from "lucide-react";
import { getExpenses, getFamilyDisplayNames, saveExpenses } from "../api/expensesApi";
import LoadingSpinner from "../components/LoadingSpinner";
import { SidebarBrand, SidebarNav, SidebarFooter, MobileNavBar, MobileTopHeader } from "../components/Sidebar";

export default function EditorShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [payload, setPayload] = useState(location.state?.payload || null);
  const [loading, setLoading] = useState(!location.state?.payload);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [lastSaved, setLastSaved] = useState(null);
  const [exitPromptOpen, setExitPromptOpen] = useState(false);
  // Snapshot of the last saved/loaded payload, used to detect unsaved changes.
  const savedSnapshotRef = useRef(null);
  const rememberSnapshot = (data) => {
    savedSnapshotRef.current = JSON.stringify(data ?? null);
  };

  useEffect(() => {
    if (location.state?.payload) {
      setPayload(location.state.payload);
      // Only baseline on first load, not on tab-to-tab navigation (which carries
      // the in-progress payload) — otherwise dirty tracking would reset.
      if (savedSnapshotRef.current === null) rememberSnapshot(location.state.payload);
    } else {
      async function loadPayload() {
        try {
          const data = await getExpenses();
          setPayload(data);
          rememberSnapshot(data);
        } catch {
          setPayload(null);
        } finally {
          setLoading(false);
        }
      }
      loadPayload();
    }
  }, [location.state]);

  const familyNames = getFamilyDisplayNames(payload || {});

  const isDirty =
    Boolean(payload) &&
    savedSnapshotRef.current !== null &&
    JSON.stringify(payload) !== savedSnapshotRef.current;

  const doSave = async () => {
    if (!payload || isSaving) return false;
    setIsSaving(true);
    setSaveError(null);
    try {
      const result = await saveExpenses(payload);
      // The API returns { saved: false } when GitHub persistence isn't configured
      // (live server without settings) — surface it and treat as not saved.
      if (result && result.saved === false) {
        setSaveError(
          result.message ||
            "Changes were validated but not saved to GitHub — persistence is not configured on the server."
        );
        return false;
      }
      setLastSaved(new Date());
      rememberSnapshot(payload);
      return true;
    } catch (err) {
      setSaveError(err.message || "Could not save changes.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    const ok = await doSave();
    if (ok) navigate("/Dashboard", { state: { payload } });
  };

  const handleLogout = () => {
    window.location.href = `/.auth/logout`;
  };

  const handleExit = () => {
    if (isDirty) {
      setExitPromptOpen(true);
      return;
    }
    navigate("/Dashboard", { state: { payload } });
  };

  const handleDiscardExit = () => {
    setExitPromptOpen(false);
    // Discard edits; the dashboard reloads the last saved data.
    navigate("/Dashboard");
  };

  const handleSaveExit = async () => {
    const ok = await doSave();
    if (ok) {
      setExitPromptOpen(false);
      navigate("/Dashboard", { state: { payload } });
    }
  };

  const saveStatusLabel = saveError
    ? "Not saved"
    : isDirty
    ? "Unsaved changes"
    : lastSaved
    ? "All changes saved"
    : "Loaded";
  const saveStatusDetail = lastSaved
    ? lastSaved.toLocaleTimeString()
    : isDirty
    ? "Save to commit to GitHub"
    : "No changes yet";
  const saveStatusIconClass = saveError
    ? "text-danger"
    : isDirty
    ? "text-secondary"
    : lastSaved
    ? "text-success"
    : "text-secondary";

  return (
    <div className="container-fluid bg-light px-0">
      <div className="row g-0">

        {/* MOBILE TOP HEADER (< lg) — Exit is dropped here: the bottom tab bar's
            Dashboard tab already gets you out, so a dedicated button was just a
            second path to the same place. Logout takes its slot instead, same
            iconography/size as Dashboard's header so the two stay identical.
            Logout is last (rightmost) here too, matching its only position on
            Dashboard's header — otherwise it'd visibly jump left on this screen. */}
        <MobileTopHeader familyNames={familyNames}>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="btn btn-sm btn-primary d-flex align-items-center justify-content-center"
            aria-label={isSaving ? "Saving" : "Save"}
            title={isSaving ? "Saving..." : "Save"}
            style={{ width: "2.25rem", height: "2.25rem" }}
          >
            {isSaving ? (
              <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
            ) : (
              <CloudUpload size={16} />
            )}
          </button>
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

        {/* 2. MOBILE NAVIGATION (< lg) - fixed to the bottom, see Sidebar.jsx */}
        <MobileNavBar payload={payload} />

        {/* 3. DESKTOP SIDEBAR - Fixed height block using sticky positioning so items never push down */}
        <aside
          className="col-lg-3 col-xl-2 bg-dark text-white p-3 d-none d-lg-flex flex-column justify-content-between"
          style={{ height: "100vh", position: "sticky", top: 0, overflowY: "auto" }}
        >
          <div>
            <div className="mb-4">
              <SidebarBrand familyNames={familyNames} />
            </div>

            <div className="text-uppercase text-white-50 fw-bold px-2 mb-2" style={{ fontSize: "0.65rem", letterSpacing: "0.05em" }}>
              Edit Centre
            </div>

            <SidebarNav payload={payload} />
          </div>

          <div className="d-flex flex-column flex-shrink-0">
            <div className="mt-4 pt-3 border-top border-secondary border-opacity-25 d-flex flex-column gap-2">
              <div className="d-flex align-items-center gap-2 px-2 text-muted small">
                <CheckCircle2 size={16} className={`flex-shrink-0 ${saveStatusIconClass}`} />
                <div>
                  <div className="text-white small fw-semibold" style={{ fontSize: "0.8rem" }}>
                    {saveStatusLabel}
                  </div>
                  <div style={{ fontSize: "0.70rem", color: "#6c757d" }}>{saveStatusDetail}</div>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-sm w-100 d-flex align-items-center justify-content-center gap-2 py-2 fw-semibold shadow-sm border-0"
                onClick={handleSave}
                disabled={isSaving}
              >
                <CloudUpload size={16} />
                <span>{isSaving ? "Saving..." : "Save to GitHub"}</span>
              </button>

              <button
                type="button"
                className="btn btn-dark btn-sm w-100 d-flex align-items-center justify-content-center gap-2 py-2 border border-secondary border-opacity-50 text-light bg-transparent"
                onClick={handleExit}
              >
                <LogOut size={16} />
                <span>Exit</span>
              </button>
            </div>

            <SidebarFooter familyNames={familyNames} onLogout={handleLogout} />
          </div>
        </aside>

        {/* 4. MAIN CONTENT AREA — bottom padding clears the fixed mobile tab bar */}
        <main className="col-12 col-lg p-3 p-lg-4 overflow-hidden pb-mobile-nav">
          {saveError && (
            <div className="alert alert-danger alert-dismissible d-flex align-items-start gap-2 p-3 small mb-3" role="alert">
              <div className="flex-grow-1">
                <strong>Couldn't save:</strong> {saveError}
              </div>
              <button type="button" className="btn-close" aria-label="Dismiss" onClick={() => setSaveError(null)} />
            </div>
          )}
          {loading ? (
            <LoadingSpinner />
          ) : (
            <Outlet context={{ payload, setPayload }} />
          )}
        </main>

      </div>

      {/* Unsaved-changes prompt on exit (styled in-app modal, not window.confirm) */}
      {exitPromptOpen && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" style={{ zIndex: 1055 }}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow rounded-4">
                <div className="modal-header border-0 pb-0">
                  <h5 className="modal-title fw-bold">Unsaved changes</h5>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Keep editing"
                    onClick={() => setExitPromptOpen(false)}
                  />
                </div>
                <div className="modal-body pt-2">
                  <p className="text-muted mb-0">
                    You have unsaved changes. Do you want to save them before leaving?
                  </p>
                  {saveError && (
                    <div className="alert alert-danger py-2 px-3 small mt-3 mb-0">{saveError}</div>
                  )}
                </div>
                <div className="modal-footer border-0 pt-0 flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-light"
                    onClick={() => setExitPromptOpen(false)}
                  >
                    Keep editing
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-danger"
                    onClick={handleDiscardExit}
                    disabled={isSaving}
                  >
                    Exit without saving
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary d-inline-flex align-items-center gap-2"
                    onClick={handleSaveExit}
                    disabled={isSaving}
                  >
                    <CloudUpload size={16} />
                    {isSaving ? "Saving…" : "Save & exit"}
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div
            className="modal-backdrop fade show"
            style={{ zIndex: 1050 }}
            onClick={() => setExitPromptOpen(false)}
          />
        </>
      )}
    </div>
  );
}