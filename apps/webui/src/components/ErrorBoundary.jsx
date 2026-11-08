/*
[INPUT]  ：Children components (React Node)
[OUTPUT] ：Fallback UI or Children
[POS]    ：Global Error Handler Wrapper
[DECISION]：Simple class component to catch rendering errors and prevent white screens.
            Offers retry / reload, and in the standalone AFK popup window makes
            sure the (initially hidden) window becomes visible and closable.
*/
import React from "react";

const isPopupMode = () =>
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("mode") === "popup";

const getStrings = () => {
  let lang = "zh";
  try {
    lang = localStorage.getItem("seedo-lang") || "zh";
  } catch (e) {}
  return lang === "en"
    ? {
        title: "Something went wrong.",
        desc: "An unexpected error occurred in this view.",
        retry: "Try again",
        reload: "Reload",
        close: "Close window",
        details: "Error details",
      }
    : {
        title: "页面出错了",
        desc: "当前界面发生了意外错误。",
        retry: "重试",
        reload: "重新加载",
        close: "关闭窗口",
        details: "错误详情",
      };
};

const withWindow = (fn) =>
  import("@tauri-apps/api/window")
    .then(({ getCurrentWindow }) => fn(getCurrentWindow()))
    .catch(() => {});

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
    this.setState({ error, errorInfo });
    // The popup window starts hidden and only shows itself after rendering;
    // if rendering crashed, show it so the user can close it.
    if (isPopupMode()) {
      withWindow((win) => {
        win.show();
        win.setFocus();
      });
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      const s = getStrings();
      const btn = {
        padding: "8px 16px",
        border: "1px solid var(--border-color, #111)",
        background: "var(--bg-secondary, #fff)",
        color: "var(--text-main, #111)",
        fontWeight: 700,
        cursor: "pointer",
      };
      return (
        <div
          role="alert"
          style={{
            padding: "32px",
            color: "var(--text-main, #111)",
            background: "var(--bg-primary, #faf8f3)",
            fontFamily: "monospace",
            height: "100vh",
            overflow: "auto",
          }}
        >
          <h1 style={{ fontSize: "1.4rem", marginBottom: 8, color: "var(--red-main, #c0392b)" }}>
            {s.title}
          </h1>
          <p style={{ marginBottom: 20, color: "var(--text-dim, #666)" }}>{s.desc}</p>
          <div style={{ display: "flex", gap: 12, marginBottom: 24 }}>
            <button type="button" style={btn} onClick={this.handleRetry}>
              {s.retry}
            </button>
            <button type="button" style={btn} onClick={() => window.location.reload()}>
              {s.reload}
            </button>
            {isPopupMode() && (
              <button type="button" style={btn} onClick={() => withWindow((win) => win.close())}>
                {s.close}
              </button>
            )}
          </div>
          <details style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>
            <summary style={{ cursor: "pointer", marginBottom: 8 }}>{s.details}</summary>
            {this.state.error && this.state.error.toString()}
            <br />
            {this.state.errorInfo && this.state.errorInfo.componentStack}
          </details>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
