import { lazy, Suspense, useEffect, useRef, useState } from "react";

// Lazy-loaded so the (sizeable) emoji dataset is only fetched when a picker is
// actually opened, keeping the initial app bundle small.
const EmojiPicker = lazy(() => import("emoji-picker-react"));

// A small emoji button that opens a searchable picker in a centered modal.
// Rendering the picker in a modal avoids clipping by the editor's overflow-hidden
// containers and works well on mobile. Uses native emoji (no external images).
export default function EmojiField({
  value,
  onSelect,
  size = 38,
  ariaLabel = "Choose emoji",
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const closeButtonRef = useRef(null);
  const modalContentRef = useRef(null);

  const close = () => {
    setOpen(false);
    // Hand focus back to the button that opened the picker.
    triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;

    // emoji-picker-react autofocuses its own search input once it mounts
    // (it may still be loading behind the Suspense fallback). Only fall
    // back to the close button if nothing inside the modal grabbed focus.
    const focusTimer = setTimeout(() => {
      if (!modalContentRef.current?.contains(document.activeElement)) {
        closeButtonRef.current?.focus();
      }
    }, 0);

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        close();
        return;
      }
      if (e.key !== "Tab" || !modalContentRef.current) return;

      const focusable = modalContentRef.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-light border bg-white d-inline-flex align-items-center justify-content-center p-0"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.5), lineHeight: 1 }}
        aria-label={ariaLabel}
        onClick={() => setOpen(true)}
      >
        {value || "📌"}
      </button>

      {open && (
        <>
          <div
            className="modal fade show d-block"
            tabIndex="-1"
            role="dialog"
            aria-modal="true"
            aria-label="Pick an emoji"
            style={{ zIndex: 1075 }}
          >
            <div className="modal-dialog modal-dialog-centered modal-lg">
              <div ref={modalContentRef} className="modal-content border-0 shadow rounded-4 overflow-hidden">
                <div className="d-flex align-items-center justify-content-between px-3 py-2 border-bottom">
                  <span className="fw-semibold small">Pick an emoji</span>
                  <button
                    ref={closeButtonRef}
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    onClick={close}
                  />
                </div>
                <Suspense
                  fallback={<div className="p-4 text-center small text-muted">Loading emojis…</div>}
                >
                  <EmojiPicker
                    onEmojiClick={(emojiData) => {
                      onSelect(emojiData.emoji);
                      close();
                    }}
                    emojiStyle="native"
                    width="100%"
                    height="60vh"
                    lazyLoadEmojis
                    autoFocusSearch
                    previewConfig={{ showPreview: false }}
                  />
                </Suspense>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" style={{ zIndex: 1070 }} onClick={close} />
        </>
      )}
    </>
  );
}
