import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  CreditCard,
  Receipt,
  Tag,
  Baby,
  HandCoins,
  FileJson,
  Moon,
  Sun,
  MonitorCog,
  LogOut,
  CircleUser,
} from "lucide-react";
import brandIcon from "../assets/favicon.svg";
import { useThemePreference } from "../hooks/useThemePreference";
import { useAuth } from "../context/auth";
import { isDemoMode } from "../config/appMode";

// lucide-react has no brand marks, so these two are small inline SVGs —
// just enough to read as "GitHub" / "Microsoft" at 18px in the footer.
function GitHubMark({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}
function MicrosoftMark({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 21 21" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

// Single nav list shared by every shell (Dashboard, Editor) so moving between
// pages doesn't depend on a page-specific "Add/Edit" shortcut — this mirrors
// the consistent sidebar in the reference redesign the user liked.
const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/expenses", label: "Expenses", icon: CreditCard },
  { to: "/payments", label: "Payments", icon: Receipt },
  { to: "/categories", label: "Categories", icon: Tag },
  { to: "/children", label: "Children", icon: Baby },
  { to: "/contributors", label: "Contributors", icon: HandCoins },
];

// All six real pages fit directly on the mobile bottom tab bar now that JSON
// — the one genuinely "advanced" page — is dropped from mobile entirely
// rather than tucked behind a "More" sheet. It's still reachable from the
// desktop sidebar's "Advanced" section.
const MOBILE_PRIMARY_ITEMS = NAV_ITEMS;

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
          to="/json"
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

// Dark-mode toggle + signed-in identity chip, pinned at the bottom of every
// sidebar — same spot as the reference design's "Dark Mode" row + user pill.
// The identity chip reflects who's actually signed in (via Azure Static Web
// Apps' /.auth/me, see src/context/auth.jsx) rather than the family's member
// names — those stay in SidebarBrand's subtitle instead.
export function SidebarFooter({ familyNames, onLogout }) {
  const { preference, setPreference } = useThemePreference();
  const { user } = useAuth() || {};
  const next = { light: "dark", dark: "system", system: "light" }[preference];
  const ThemeIcon = preference === "light" ? Sun : preference === "dark" ? Moon : MonitorCog;
  const themeLabel =
    preference === "light" ? "Light mode" : preference === "dark" ? "Dark mode" : "System theme";

  const demo = isDemoMode();
  const provider = user?.identityProvider;
  const isGitHub = !demo && provider === "github";
  const isMicrosoft = !demo && provider === "aad";
  const identityLabel = demo ? "Demo mode" : user?.userDetails || "Signed in";
  const initial = (familyNames || "Family").trim().charAt(0).toUpperCase() || "F";

  return (
    <div className="d-flex flex-column gap-1 pt-2 mt-2 border-top border-white border-opacity-10 flex-shrink-0">
      <button
        type="button"
        className="btn btn-sm d-flex align-items-center gap-2 text-white-50 bg-transparent border-0 text-start px-2 py-2 rounded-3"
        onClick={() => setPreference(next)}
        aria-label={`Theme: ${themeLabel}. Click to switch to ${next}.`}
      >
        <ThemeIcon size={18} className="flex-shrink-0" />
        <span className="fw-semibold">{themeLabel}</span>
      </button>

      <div className="d-flex align-items-center gap-2 px-2 py-1">
        {isGitHub || isMicrosoft ? (
          <span
            className="rounded-circle d-flex align-items-center justify-content-center bg-white flex-shrink-0"
            style={{ width: 30, height: 30 }}
          >
            {isGitHub ? <GitHubMark size={17} /> : <MicrosoftMark size={17} />}
          </span>
        ) : demo ? (
          <span
            className="rounded-circle d-flex align-items-center justify-content-center bg-primary text-white fw-bold flex-shrink-0"
            style={{ width: 30, height: 30, fontSize: "0.8rem" }}
          >
            {initial}
          </span>
        ) : (
          <span
            className="rounded-circle d-flex align-items-center justify-content-center bg-secondary bg-opacity-50 text-white flex-shrink-0"
            style={{ width: 30, height: 30 }}
          >
            <CircleUser size={18} />
          </span>
        )}
        <span className="fw-semibold text-white text-truncate flex-grow-1" style={{ fontSize: "0.85rem" }}>
          {identityLabel}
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
// / AppShell.jsx) so content doesn't render underneath it.
export function MobileNavBar({ payload }) {
  // fw-semibold stays constant between states — toggling it on just the
  // active tab changes that label's rendered width (bold vs regular), which
  // nudges the whole flex-fill row by a pixel when you switch tabs.
  const tabClass = ({ isActive }) =>
    `flex-fill d-flex flex-column align-items-center justify-content-center gap-1 py-2 text-decoration-none fw-semibold ${
      isActive ? "text-primary" : "text-muted"
    }`;

  return (
    <div
      className="d-lg-none bg-white border-top shadow-lg position-fixed bottom-0 start-0 end-0 d-flex"
      style={{ zIndex: 1030, paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {MOBILE_PRIMARY_ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} state={{ payload }} className={tabClass} style={{ fontSize: "0.65rem" }}>
          <Icon size={20} />
          <span>{label}</span>
        </NavLink>
      ))}
    </div>
  );
}
