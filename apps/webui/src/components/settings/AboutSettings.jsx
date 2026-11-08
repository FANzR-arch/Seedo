import React, { useEffect, useState } from "react";
import { ExternalLink, FileText } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import Modal from "../ui/Modal";
import { toast } from "../../utils/toast";

// Fallback when the runtime version cannot be read (e.g. browser dev mode or
// missing `core:app:allow-version` permission)
const FALLBACK_VERSION = "4.3.4";

const AUTHOR_LINKS = [
  {
    key: "x",
    labelKey: "contactXAction",
    fallbackLabel: "X / @Formulasearch",
    href: "https://x.com/Formulasearch",
    fallbackUrl: "x.com/Formulasearch",
  },
  {
    key: "site",
    labelKey: "contactSiteAction",
    fallbackLabel: "Personal Site / rzcthink.top",
    href: "https://rzcthink.top/",
    fallbackUrl: "rzcthink.top",
  },
];

const AboutSettings = ({ t }) => {
  const [showContact, setShowContact] = useState(false);
  const [version, setVersion] = useState(FALLBACK_VERSION);

  useEffect(() => {
    let cancelled = false;
    import("@tauri-apps/api/app")
      .then(({ getVersion }) => getVersion())
      .then((v) => {
        if (!cancelled && v) setVersion(v);
      })
      .catch(() => {
        /* keep fallback */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const openLogs = async () => {
    try {
      // Call invoke directly so the real error reaches the user
      await invoke("open_logs_dir");
    } catch (err) {
      console.error("[About] open_logs_dir failed:", err);
      toast.error(
        `${t.openLogsFailed || "无法打开日志目录"}${err ? `: ${err}` : ""}`,
      );
    }
  };

  return (
    <>
      <div className="settings-page-grid">
        <section className="brutalist-card settings-card settings-about-hero">
          <h2 className="settings-about-title">SEEDO</h2>
          <p className="settings-about-slogan">{t.appSlogan}</p>
          <p className="settings-about-version">
            {t.version || "Version"} v{version}
          </p>

          <div className="settings-about-actions">
            <button
              type="button"
              onClick={openLogs}
              className="brutalist-btn settings-about-log-btn"
            >
              <FileText size={18} />
              {t.openLogs || "View Logs"}
            </button>

            <button
              type="button"
              onClick={() => setShowContact(true)}
              aria-haspopup="dialog"
              className="settings-about-contact-link"
            >
              {t.openSource || "Contact Me"}
            </button>
          </div>
        </section>
      </div>

      <Modal
        isOpen={showContact}
        onClose={() => setShowContact(false)}
        title={t.contactModalTitle || "Find Me Here"}
        closeLabel={t.close || "关闭"}
        style={{ width: "min(100%, 420px)", padding: 16 }}
      >
        <div className="settings-contact-modal" style={{ display: "grid", gap: 14 }}>
          <div className="settings-modal-media settings-contact-photo">
            <img
              src="/person.png"
              alt={t.contactPhotoAlt || "Author portrait"}
              style={{ width: "100%", height: "auto", display: "block" }}
            />
          </div>

          <p className="settings-desc settings-contact-desc">
            {t.contactModalDesc ||
              "Reach out through X or the personal site. Both links open in a new tab."}
          </p>

          <div className="settings-contact-links">
            {AUTHOR_LINKS.map((link) => (
              <a
                key={link.key}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="settings-modal-link"
              >
                <span>{t[link.labelKey] || link.fallbackLabel}</span>
                <span className="settings-modal-link-url">
                  {t[`${link.labelKey}Url`] || link.fallbackUrl}
                </span>
                <ExternalLink size={16} aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      </Modal>
    </>
  );
};

export default AboutSettings;
