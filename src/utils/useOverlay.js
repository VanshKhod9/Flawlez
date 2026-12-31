import { useEffect, useRef } from "react";

// While an overlay is open: Escape closes it, the page behind stops scrolling,
// and keyboard focus moves in and returns to where it was afterwards.
export default function useOverlay(isOpen, onClose) {
  const overlayRef = useRef(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const getFocusable = () =>
      Array.from(
        overlayRef.current?.querySelectorAll("a[href], button:not(:disabled), input, select, textarea") || []
      );

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closeRef.current();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = getFocusable();
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    if (!overlayRef.current?.contains(document.activeElement)) {
      getFocusable()[0]?.focus();
    }

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [isOpen]);

  return overlayRef;
}
