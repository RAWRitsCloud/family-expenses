import brandIcon from "../assets/favicon.svg";
import { LogOut } from "lucide-react";
import 'bootstrap/dist/css/bootstrap.min.css';
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function AccessDenied() {
  useDocumentTitle("Access denied");
  const handleLogout = () => {
    window.location.href = `/.auth/logout`;
  };

  return (
    <div className="container-fluid login-page min-vh-100 d-flex align-items-center justify-content-center p-3">
      <div className="card border-0 shadow-sm rounded-4 p-4 p-md-5 w-100" style={{ maxWidth: "420px" }}>

        {/* Brand Header */}
        <div className="text-center mb-4">
          <img src={brandIcon} alt="" width="56" height="56" className="mb-3" />
          <h1 className="h4 fw-bold text-dark mb-1">Our Family Money</h1>
          <p className="text-danger small fw-semibold mb-1">Access denied</p>
          <p className="text-muted small mb-0">You are not authorised to use this application. If you believe you should be able to sign in, contact the site owner.</p>
        </div>

        {/* Identity Providers */}
        <div className="d-flex flex-column gap-2 mb-4">
          <button
            type="button"
            onClick={() => handleLogout()}
            className="btn btn-dark d-flex align-items-center justify-content-center gap-2 py-2 fw-semibold shadow-sm"
          >
            <LogOut size={18} />
            <span>Sign out</span>
          </button>

        </div>

      </div>
    </div>
  );
}