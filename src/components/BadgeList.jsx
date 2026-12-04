// Picks black or white badge text for a given background color, by relative luminance,
// so every colored chip stays readable regardless of how light or dark its color is.
export function readableTextColor(hex) {
  if (!hex) return undefined;
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.6 ? "#1f2937" : "#ffffff";
}

// Shared chip list used everywhere a contributor, child, or category is shown inline —
// Contributors Details, Payments, Dashboard's recent payments — so they all carry the
// same full-color-fill treatment instead of each page inventing its own badge style.
// Badges never wrap (a wrapped badge grows its row's height); any overflow is left to
// the table's own horizontal scroll.
export function BadgeList({ items, emptyLabel = "—" }) {
  if (!items || items.length === 0) {
    return <span className="text-muted small">{emptyLabel}</span>;
  }
  return (
    <div className="d-flex flex-nowrap gap-1">
      {items.map((item) => (
        <span
          key={item.key}
          className={`badge rounded-pill small fw-normal text-nowrap ${item.color ? "" : "text-bg-light border"}`}
          style={item.color ? { backgroundColor: item.color, color: readableTextColor(item.color) } : undefined}
        >
          {item.label}
        </span>
      ))}
    </div>
  );
}
