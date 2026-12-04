import { useCallback, useEffect, useRef, useState } from "react";
import { saveExpenses } from "../api/expensesApi";

// One autosave policy shared by Dashboard and every other page: local
// state updates instantly (no typing lag, no save-gate), the actual
// saveExpenses() network write is debounced so a burst of edits (typing,
// repeated clicks) coalesces into a single write instead of one per
// keystroke. Flushes immediately on tab-hide/unload so closing the tab
// mid-edit doesn't silently drop the last couple of seconds of changes.
export function useAutosave(initialPayload, { delay = 1500 } = {}) {
  const [payload, setPayload] = useState(initialPayload ?? null);
  const [status, setStatus] = useState("idle"); // idle | saving | saved | error
  const [error, setError] = useState(null);

  const payloadRef = useRef(payload);
  payloadRef.current = payload;
  const timerRef = useRef(null);
  const pendingRef = useRef(false);

  useEffect(() => {
    setPayload(initialPayload ?? null);
    pendingRef.current = false;
  }, [initialPayload]);

  const flush = useCallback(async () => {
    clearTimeout(timerRef.current);
    if (!pendingRef.current || !payloadRef.current) return;
    pendingRef.current = false;
    setStatus("saving");
    setError(null);
    try {
      const result = await saveExpenses(payloadRef.current);
      if (result && result.saved === false) {
        setStatus("error");
        setError(result.message || "Changes were validated but not saved.");
        return;
      }
      setStatus("saved");
    } catch (err) {
      setStatus("error");
      setError(err.message || "Could not save changes.");
    }
  }, []);

  const update = useCallback(
    (next) => {
      setPayload(next);
      pendingRef.current = true;
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(flush, delay);
    },
    [flush, delay]
  );

  // Best-effort flush when the tab is hidden/closed — a debounce timer alone
  // would otherwise lose up to `delay` ms of edits on an abrupt close.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", flush);
      clearTimeout(timerRef.current);
    };
  }, [flush]);

  return { payload, update, status, error };
}
