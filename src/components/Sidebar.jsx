import { NavLink } from "react-router-dom";
import { LayoutDashboard, CreditCard, Tag, Users, FileJson, Moon, Sun, MonitorCog, LogOut } from "lucide-react";
import brandIcon from "../assets/favicon.svg";
import { useThemePreference } from "../hooks/useThemePreference";

// Single nav list shared by every shell (Dashboard, Editor) so moving between
// pages doesn't depend on a page-specific "Add/Edit" shortcut — this mirrors
// the consistent sidebar in the reference redesign the user liked.
const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/editor/expenses", label: "Expenses", icon: CreditCard },
  { to: "/editor/categories", label: "Categories", icon: Tag },
  { to: "/editor/family", label: "Family", icon: Users },
];

function navLinkClass({ isActive }) {
  return `nav-link d-flex align-items-center gap-2 rounded-3 fw-semibold text-decoration-none ${
    isActive ? "text-white bg-primary shadow-sm" : "text-white-50"
  }`;
}

// Shared mobile top bar for every shell (Dashboard, Editor) — same brand
// markup, same padding, same row height, regardless of what each page needs
// on the right (a logout icon here, Exit/Save there). Hand-duplicating this
// per page is exactly how Dashboard and Editor ended up with different header
// heights and a visible jump switching between them.
export function MobileTopHeader({ familyNames, children }) {
  return (
    <div className="col-12 bg-dark text-white p-3 d-flex align-items-center justify-content-between d-lg-none flex-shrink-0 shadow-sm">
      <SidebarBrand familyNames={familyNames} />
      <div className="d-flex align-items-center gap-2 flex-shrink-0">{children}</div>
    </div>
  );
}

export function SidebarBrand({ familyNames }) {
  return (
    <NavLink to="/dashboard" className="d-flex align-items-center gap-2 text-white text-decoration-none">
      <img src={brandIcon} alt="" width="38" height="38" />
      <span>
        <strong className="d-block">Our Family Money</strong>
        <small className="text-white-50">{familyNames || "Family"}</small>
      </span>
    </NavLink>
  );
}

export function SidebarNav({ payload }) {
  return (
    <ul className="nav nav-pills flex-column gap-1 mb-auto">
      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <li key={to}>
          <NavLink to={to} state={{ payload }} className={navLinkClass}>
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        </li>
      ))}

      <li className="mt-2 pt-2 border-top border-white border-opacity-10">
        <div
          className="text-uppercase text-white-50 fw-bold px-2 mb-1"
          style={{ fontSize: "0.6rem", letterSpacing: "0.05em", opacity: 0.6 }}
        >
          Advanced
        </div>
        <NavLink
          to="/editor/json"
          state={{ payload }}
          title="Edit the raw data file directly — for advanced use"
          className={({ isActive }) =>
            `nav-link d-flex align-items-center gap-2 rounded-3 text-decoration-none ${
              isActive ? "text-white bg-primary shadow-sm fw-semibold" : "text-white-50 opacity-75"
            }`
          }
        >
          <FileJson size={18} />
          <span>JSON</span>
        </NavLink>
      </li>
    </ul>
  );
}

// Dark-mode toggle + signed-in family chip, pinned at the bottom of every
// sidebar — same spot as the reference design's "Dark Mode" row + user pill.
export function SidebarFooter({ familyNames, onLogout }) {
  const { preference, setPreference } = useThemePreference();
  const next = { light: "dark", dark: "system", system: "light" }[preference];
  const Icon = preference === "light" ? Sun : preference === "dark" ? Moon : MonitorCog;
  const label =
    preference === "light" ? "Light mode" : preference === "dark" ? "Dark mode" : "System theme";
  const initial = (familyNames || "Family").trim().charAt(0).toUpperCase() || "F";

  return (
    <div className="d-flex flex-column gap-1 pt-2 mt-2 border-top border-white border-opacity-10 flex-shrink-0">
      <button
        type="button"
        className="btn btn-sm d-flex align-items-center gap-2 text-white-50 bg-transparent border-0 text-start px-2 py-2 rounded-3"
        onClick={() => setPreference(next)}
        aria-label={`Theme: ${label}. Click to switch to ${next}.`}
      >
        <Icon size={18} className="flex-shrink-0" />
        <span className="fw-semibold">{label}</span>
      </button>

      <div className="d-flex align-items-center gap-2 px-2 py-1">
        <span
          className="rounded-circle d-flex align-items-center justify-content-center bg-primary text-white fw-bold flex-shrink-0"
          style={{ width: 30, height: 30, fontSize: "0.8rem" }}
        >
          {initial}
        </span>
        <span className="fw-semibold text-white text-truncate flex-grow-1" style={{ fontSize: "0.85rem" }}>
          {familyNames || "Family"}
        </span>
        {onLogout && (
          <button
            type="button"
            className="btn btn-sm btn-dark border-0 bg-transparent text-white-50 p-1 d-inline-flex flex-shrink-0"
            onClick={onLogout}
            aria-label="Logout"
            title="Logout"
          >
            <LogOut size={16} />
          </button>
        )}
      </div>
    </div>
  );
}

// Bottom tab bar on mobile (< lg) — the primary nav affordance belongs in the
// thumb zone, not a top pill bar that's a reach on tall phones. Fixed so it
// stays put regardless of where it's mounted in the page; pages using it must
// reserve matching bottom padding on their scroll container (see dashboard.jsx
// / EditorShell.jsx) so content doesn't render underneath it.
export function MobileNavBar({ payload }) {
  const tabClass = ({ isActive }) =>
    `flex-fill d-flex flex-column align-items-center justify-content-center gap-1 py-2 text-decoration-none ${
      isActive ? "text-primary fw-semibold" : "text-muted"
    }`;

  return (
    <div
      className="d-lg-none bg-white border-top shadow-lg position-fixed bottom-0 start-0 end-0 d-flex"
      style={{ zIndex: 1030, paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} state={{ payload }} className={tabClass} style={{ fontSize: "0.65rem" }}>
          <Icon size={20} />
          <span>{label}</span>
        </NavLink>
      ))}
      <NavLink
        to="/editor/json"
        state={{ payload }}
        title="Advanced: edit the raw data file"
        className={tabClass}
        style={{ fontSize: "0.65rem" }}
      >
        <FileJson size={20} />
        <span>JSON</span>
      </NavLink>
    </div>
  );
}
