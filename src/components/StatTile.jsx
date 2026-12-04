// A single stat card used across the dashboard-style pages (Contributors,
// Children, Payments, Categories): icon chip + label + bold value + optional
// sub-label. Shared so these pages' stat rows look and behave identically.
export default function StatTile({ icon, label, value, subLabel, color = "primary" }) {
  return (
    <div className="card border-0 shadow-sm rounded-4 bg-white h-100">
      <div className="card-body p-3 d-flex align-items-center gap-3">
        <span
          // text-{color}-emphasis (not text-{color}) — the plain color token is
          // tuned for full-opacity use and falls short of 3:1 against this
          // light bg-opacity-10 chip (e.g. info only reaches ~1.8:1).
          className={`d-inline-flex align-items-center justify-content-center rounded-3 bg-${color} bg-opacity-10 text-${color}-emphasis flex-shrink-0`}
          style={{ width: "42px", height: "42px" }}
        >
          {icon}
        </span>
        <div className="overflow-hidden flex-grow-1">
          <div className="text-muted small text-truncate">{label}</div>
          <div className="fw-bold text-dark text-truncate" style={{ fontSize: "1.25rem" }}>
            {value}
          </div>
          {subLabel && <div className="text-muted text-truncate" style={{ fontSize: "0.75rem" }}>{subLabel}</div>}
        </div>
      </div>
    </div>
  );
}
