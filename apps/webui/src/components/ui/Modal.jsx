/*
[INPUT]  ：isOpen, onClose, title, children
[OUTPUT] ：Animated, accessible Modal Component
[POS]    ：UI Kit
[DECISION]：Framer Motion driven modal with backdrop blur. Handles Esc, focus
            move/restore, theme-aware background and safe overlay dismissal
            (only closes when both mousedown and mouseup land on the overlay,
            so selecting text inside an input and releasing outside won't
            discard a form).
*/
import React, { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  MODAL_OVERLAY,
  MODAL_CONTENT,
  MOTION_DURATION_FAST,
  MOTION_EASE,
} from "../../styles/motion";
import { X } from "lucide-react";

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Stack so Esc only closes the top-most modal
const openStack = [];

const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  style = {},
  showCloseIcon = true,
  zIndex = 2000,
  closeLabel = "关闭",
}) => {
  const contentRef = useRef(null);
  const downOnOverlay = useRef(false);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  const tokenRef = useRef(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const token = {};
    tokenRef.current = token;
    openStack.push(token);
    const previouslyFocused = document.activeElement;

    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      if (openStack[openStack.length - 1] !== token) return;
      e.stopPropagation();
      onCloseRef.current?.();
    };
    window.addEventListener("keydown", onKeyDown);

    // Move focus into the dialog (prefer first form field, else the dialog)
    const raf = requestAnimationFrame(() => {
      const root = contentRef.current;
      if (!root || root.contains(document.activeElement)) return;
      const field = root.querySelector(
        "input:not([type=hidden]):not([disabled]), textarea, select",
      );
      (field || root).focus({ preventScroll: true });
    });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      const idx = openStack.indexOf(token);
      if (idx >= 0) openStack.splice(idx, 1);
      if (
        previouslyFocused &&
        typeof previouslyFocused.focus === "function" &&
        document.contains(previouslyFocused)
      ) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  // Basic focus trap
  const handleKeyDown = (e) => {
    if (e.key !== "Tab" || !contentRef.current) return;
    const nodes = Array.from(contentRef.current.querySelectorAll(FOCUSABLE));
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (typeof document === "undefined") return null;

  const closeButtonStyle = {
    background: "transparent",
    border: "none",
    cursor: "pointer",
    padding: 4,
    color: "var(--text-main)",
    display: "flex",
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="modal-overlay"
          variants={MODAL_OVERLAY}
          transition={{ duration: MOTION_DURATION_FAST }}
          initial="initial"
          animate="animate"
          exit="exit"
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(0,0,0,0.5)",
            zIndex,
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            overflowY: "auto",
            padding: "40px 20px",
            backdropFilter: "blur(8px)",
          }}
          onMouseDown={(e) => {
            downOnOverlay.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (downOnOverlay.current && e.target === e.currentTarget) {
              onClose?.();
            }
            downOnOverlay.current = false;
          }}
        >
          <motion.div
            key="modal-content"
            ref={contentRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            onKeyDown={handleKeyDown}
            variants={MODAL_CONTENT}
            transition={{
              type: "tween",
              duration: MOTION_DURATION_FAST,
              ease: MOTION_EASE,
            }}
            className="brutalist-card"
            style={{
              padding: "24px",
              minWidth: "320px",
              maxWidth: "90vw",
              margin: "auto 0",
              background: "var(--bg-secondary)",
              color: "var(--text-main)",
              position: "relative",
              outline: "none",
              ...style,
            }}
          >
            {title ? (
              <div
                style={{
                  marginBottom: "24px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 16,
                }}
              >
                <h3
                  id={titleId}
                  style={{ margin: 0, fontWeight: 800, fontSize: "1.5rem" }}
                >
                  {title}
                </h3>
                {showCloseIcon && (
                  <button
                    type="button"
                    onClick={onClose}
                    style={closeButtonStyle}
                    aria-label={closeLabel}
                    title={closeLabel}
                  >
                    <X size={24} />
                  </button>
                )}
              </div>
            ) : (
              showCloseIcon && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={closeLabel}
                  title={closeLabel}
                  style={{
                    ...closeButtonStyle,
                    position: "absolute",
                    right: 16,
                    top: 16,
                    zIndex: 10,
                  }}
                >
                  <X size={24} />
                </button>
              )
            )}

            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default Modal;
