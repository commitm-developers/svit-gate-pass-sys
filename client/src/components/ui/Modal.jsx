import { useEffect } from "react";
import { X } from "lucide-react";
import Button from "./Button.jsx";

/**
 * Accessible dialog modal on a solid white surface with Escape and backdrop dismissal.
 *
 * @param {object} props
 * @param {boolean} props.open - Controls modal visibility.
 * @param {string} props.title - Dialog heading text.
 * @param {() => void} [props.onClose] - Callback invoked when closing the modal.
 * @param {import("react").ReactNode} props.children - Modal body content.
 */
export default function Modal({
  open,
  title,
  onClose,
  className = "",
  preventBackdropClose = false,
  children,
}) {
  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(event) {
      if (event.key === "Escape" && !preventBackdropClose) onClose?.();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, preventBackdropClose]);

  if (!open) return null;
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !preventBackdropClose) onClose?.();
      }}
    >
      <section
        className={`modal solid${className ? ` ${className}` : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div className="row-between">
          <h2 id="modal-title">{title}</h2>
          <Button variant="ghost" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </Button>
        </div>
        {children}
      </section>
    </div>
  );
}
