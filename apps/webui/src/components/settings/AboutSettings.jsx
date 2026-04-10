import React, { useState } from "react";
import { ExternalLink, FileText } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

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

  const openLogs = () => {
    import("../../tauriAPI").then((module) => module.tauriAPI.openLogsDir());
  };

  return (
    <>
      <div className="settings-page-grid">
        <section className="brutalist-card settings-card settings-about-hero">
          <h2 className="settings-about-title">SEEDO</h2>
          <p className="settings-about-slogan">{t.appSlogan}</p>
          <p className="settings-about-version">
            {t.version || "Version"} v4.3.4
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
              className="settings-about-contact-link"
            >
              {t.openSource || "Contact Me"}
            </button>
          </div>
        </section>
      </div>

      <AnimatePresence>
        {showContact ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="settings-modal-overlay"
            onClick={() => setShowContact(false)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ type: "spring", damping: 26, stiffness: 260 }}
              className="settings-modal-card settings-contact-modal"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="settings-modal-media settings-contact-photo">
                <img
                  src="/person.png"
                  alt={t.contactPhotoAlt || "Author portrait"}
                  style={{ width: "100%", height: "auto", display: "block" }}
                />
              </div>

              <div className="settings-modal-copy">
                <h4 className="settings-modal-title">
                  {t.contactModalTitle || "Find Me Here"}
                </h4>
                <p className="settings-desc settings-contact-desc">
                  {t.contactModalDesc ||
                    "Reach out through X or the personal site. Both links open in a new tab."}
                </p>
              </div>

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
                    <ExternalLink size={16} />
                  </a>
                ))}
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
};

export default AboutSettings;
