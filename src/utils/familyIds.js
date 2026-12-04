// Shared by every page that creates a child/contributor: derives a stable
// slug id from a display name, and a one-letter badge initial.
export const generateId = (name) =>
  name.toLowerCase().trim().replace(/\s+/g, "_") || `item_${Date.now()}`;

export const generateInitial = (name) => (name.trim().charAt(0) || "?").toUpperCase();
