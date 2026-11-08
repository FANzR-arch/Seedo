/*
[INPUT]  ：Any component (no React context needed)
[OUTPUT] ：toast() / confirmDialog() helpers backed by window CustomEvents
[POS]    ：Global feedback layer (rendered by AIToast + ConfirmHost in App.jsx)
[DECISION]：Replace native alert()/confirm() with in-app, themed, i18n-friendly UI.
*/

let seq = 0;

/**
 * Show a transient toast.
 * @param {string} message
 * @param {{type?: "success"|"error"|"info", duration?: number}} [opts]
 */
export function toast(message, opts = {}) {
  if (!message) return;
  window.dispatchEvent(
    new CustomEvent("seedo_toast", {
      detail: {
        id: `t${Date.now()}_${++seq}`,
        message: String(message),
        type: opts.type || "info",
        duration: opts.duration ?? 4000,
      },
    }),
  );
}

toast.success = (message, opts) => toast(message, { ...opts, type: "success" });
toast.error = (message, opts) =>
  toast(message, { duration: 6000, ...opts, type: "error" });
toast.info = (message, opts) => toast(message, { ...opts, type: "info" });

/**
 * Promise-based replacement for window.confirm().
 * @param {{title?: string, message?: string, confirmText?: string, cancelText?: string, danger?: boolean}} opts
 * @returns {Promise<boolean>}
 */
export function confirmDialog(opts = {}) {
  return new Promise((resolve) => {
    const handled = { done: false };
    const finish = (value) => {
      if (handled.done) return;
      handled.done = true;
      resolve(Boolean(value));
    };
    const event = new CustomEvent("seedo_confirm", {
      detail: { ...opts, id: `c${Date.now()}_${++seq}`, resolve: finish },
    });
    window.dispatchEvent(event);
    // No host mounted (e.g. isolated popup window): fall back to native confirm
    if (!event.detail.__accepted) {
      finish(window.confirm(opts.message || opts.title || ""));
    }
  });
}
