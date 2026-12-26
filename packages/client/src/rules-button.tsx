import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { RulesText } from "./rules-text.js";

function RulesPopUp({ onClose }: { readonly onClose: () => void }): ReactNode {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    // jsdom has no showModal.
    if (dialog === null || !("showModal" in dialog)) {
      return undefined;
    }
    dialog.showModal();
    return () => {
      // The browser gives the focus back to the button that opened the dialog only when the dialog
      // is closed, not when it's only taken out of the page.
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={dialogRef}
      className="rules"
      data-rules
      aria-label="Rules"
      // The browser sends this for the Escape key.
      onCancel={onClose}
    >
      <div className="rules-top">
        <h2>Rules</h2>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
      {/* Safari's keyboard can scroll only a box that takes the focus. */}
      <div className="rules-scroll" tabIndex={0}>
        <RulesText />
      </div>
    </dialog>
  );
}

// Meets FR-122-1.
export function RulesButton(): ReactNode {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        Rules
      </button>
      {isOpen && (
        <RulesPopUp
          onClose={() => {
            setIsOpen(false);
          }}
        />
      )}
    </>
  );
}
