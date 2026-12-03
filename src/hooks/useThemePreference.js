import { useEffect, useState } from "react";

const STORAGE_KEY = "theme-preference"; // "light" | "dark" | "system"

function systemPrefersDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolve(preference) {
  return preference === "system" ? (systemPrefersDark() ? "dark" : "light") : preference;
}

// Three-way theme preference (light / dark / follow system), persisted so a
// manual choice survives a reload. Only one instance of this hook should be
// mounted (in App.jsx) to actually apply the attribute — anything else that
// needs to know the resolved theme should read document.documentElement or
// take it as a prop, to avoid two instances fighting over localStorage.
export function useThemePreference() {
  const [preference, setPreferenceState] = useState(
    () => localStorage.getItem(STORAGE_KEY) || "system"
  );
  const resolved = resolve(preference);

  useEffect(() => {
    document.documentElement.setAttribute("data-bs-theme", resolve(preference));
    if (preference !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      document.documentElement.setAttribute("data-bs-theme", resolve("system"));
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [preference]);

  const setPreference = (value) => {
    localStorage.setItem(STORAGE_KEY, value);
    setPreferenceState(value);
  };

  return { preference, resolved, setPreference };
}
