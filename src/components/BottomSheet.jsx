import { useEffect, useRef, useState } from "react";

const SETTLE_TRANSITION = "transform 280ms cubic-bezier(0.32, 0.72, 0, 1)";

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// A real draggable bottom sheet (Pointer Events + transform, no animation
// library): the handle tracks the finger 1:1 while dragging, and a flick or a
// drag past ~30% of the sheet's height dismisses it; otherwise it springs
// back open. Closing (by drag, backdrop, Escape, or Cancel) always plays the
// same slide-down settle before the content unmounts, so every dismissal path
// looks the same. Respects prefers-reduced-motion by skipping the animation.
export default function BottomSheet({ open, onClose, title, children, className = "" }) {
  const sheetRef = useRef(null);
  const [mounted, setMounted] = useState(open);
  const [prevOpen, setPrevOpen] = useState(open);
  const dragState = useRef(null);

  // Render-time state sync ("previous render" pattern, not an effect): opening
  // needs to mark the sheet mounted immediately, before the paint that should
  // show it sliding in.
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setMounted(true);
  }

  const finishClose = () => {
    setMounted(false);
    onClose();
  };

  const animateClosed = () => {
    const sheet = sheetRef.current;
    if (!sheet || prefersReducedMotion()) {
      finishClose();
      return;
    }
    sheet.style.transition = SETTLE_TRANSITION;
    sheet.style.transform = "translateY(100%)";
    setTimeout(finishClose, 300);
  };

  const springBackOpen = () => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    if (prefersReducedMotion()) {
      sheet.style.transition = "none";
      sheet.style.transform = "translateY(0)";
      return;
    }
    sheet.style.transition = SETTLE_TRANSITION;
    sheet.style.transform = "translateY(0)";
  };

  useEffect(() => {
    if (!open && mounted) animateClosed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || !mounted) return;
    const sheet = sheetRef.current;
    if (!sheet) return;
    if (prefersReducedMotion()) {
      sheet.style.transition = "none";
      sheet.style.transform = "translateY(0)";
      return;
    }
    sheet.style.transition = "none";
    sheet.style.transform = "translateY(100%)";
    requestAnimationFrame(() => {
      sheet.style.transition = SETTLE_TRANSITION;
      sheet.style.transform = "translateY(0)";
    });
  }, [open, mounted]);

  useEffect(() => {
    if (!mounted) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") animateClosed();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  const onHandlePointerDown = (e) => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.setPointerCapture?.(e.pointerId);
    dragState.current = { startY: e.clientY, lastY: e.clientY, lastT: performance.now(), velocity: 0 };
    sheet.style.transition = "none";
  };

  const onHandlePointerMove = (e) => {
    const drag = dragState.current;
    const sheet = sheetRef.current;
    if (!drag || !sheet) return;
    const delta = Math.max(0, e.clientY - drag.startY);
    const now = performance.now();
    const dt = now - drag.lastT;
    if (dt > 0) drag.velocity = (e.clientY - drag.lastY) / dt;
    drag.lastY = e.clientY;
    drag.lastT = now;
    sheet.style.transform = `translateY(${delta}px)`;
  };

  const onHandlePointerUp = () => {
    const drag = dragState.current;
    const sheet = sheetRef.current;
    dragState.current = null;
    if (!drag || !sheet) return;
    const delta = Math.max(0, drag.lastY - drag.startY);
    const sheetHeight = sheet.getBoundingClientRect().height || 1;
    const flung = drag.velocity > 0.5;
    if (flung || delta > sheetHeight * 0.3) {
      animateClosed();
    } else {
      springBackOpen();
    }
  };

  if (!mounted) return null;

  return (
    <div className={`position-fixed top-0 start-0 end-0 bottom-0 ${className}`} style={{ zIndex: 1080 }}>
      <div
        className="position-absolute top-0 start-0 end-0 bottom-0 bg-dark bg-opacity-50"
        onClick={animateClosed}
      />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="position-absolute bottom-0 start-0 end-0 bg-white rounded-top-4 shadow-lg"
        style={{ maxHeight: "85vh", overflowY: "auto" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="d-flex justify-content-center py-2"
          style={{ touchAction: "none", cursor: "grab" }}
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={onHandlePointerUp}
          onPointerCancel={onHandlePointerUp}
        >
          <span className="bg-secondary bg-opacity-50 rounded-pill" style={{ width: "40px", height: "5px" }} />
        </div>
        {title && <h6 className="fw-bold text-center mb-2">{title}</h6>}
        <div className="px-3 pb-4">{children}</div>
      </div>
    </div>
  );
}
