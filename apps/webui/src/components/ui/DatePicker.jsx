/*
[INPUT]  ：mode ('day'|'week'|'month'|'year'), value (Date), onChange (callback)
[OUTPUT] ：日期选择器弹窗，支持日/周/月/年四种模式
[POS]    ：Dashboard 时间范围选择器左侧
[DECISION]：自定义实现以匹配 Neubrutalism 风格，避免引入重型日期库
*/
import React, { useState, useRef, useEffect } from "react";
import { Calendar } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import DayPickerGrid from "./DayPickerGrid";
import { MOTION_DURATION_FAST, MOTION_EASE } from "../../styles/motion";

const MONTH_KEYS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

// ISO-8601 week: returns both the ISO week-year and week number
// (e.g. 2027-01-01 belongs to 2026-W53, 2024-12-30 to 2025-W1).
const getIsoWeek = (date) => {
  const d = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const isoYear = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return { isoYear, week };
};

const selectedCellStyle = (selected) => ({
  boxShadow: "none",
  border: "1px solid var(--border-soft)",
  background: selected ? "var(--green-main)" : "var(--bg-tertiary)",
  color: selected ? "var(--text-on-accent)" : "var(--text-main)",
});

const DatePicker = ({ mode, value, onChange, t, style, className }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [tempDate, setTempDate] = useState(value || new Date());
  const rootRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    // The ref wraps both the trigger and the popover, so clicking the trigger
    // while open toggles it closed instead of closing+reopening.
    const handleClickOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [isOpen]);

  const formatDisplay = () => {
    const d = value || new Date();
    if (mode === "day")
      return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
    if (mode === "week") {
      const { isoYear, week } = getIsoWeek(d);
      return `${isoYear}.W${week}`;
    }
    if (mode === "month") return `${d.getFullYear()}.${d.getMonth() + 1}`;
    if (mode === "year") return `${d.getFullYear()}`;
    return "";
  };

  const toggleOpen = () => {
    // Re-sync the draft with the committed value every time it opens
    if (!isOpen) setTempDate(value || new Date());
    setIsOpen(!isOpen);
  };

  const handleConfirm = () => {
    onChange(tempDate);
    setIsOpen(false);
  };

  const handleGoToday = () => {
    const today = new Date();
    setTempDate(today);
    onChange(today);
    setIsOpen(false);
  };

  return (
    <div
      ref={rootRef}
      style={{ position: "relative", ...style }}
      className={className}
    >
      <button
        ref={triggerRef}
        type="button"
        className="brutalist-btn"
        onClick={toggleOpen}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        title={t?.selectDate || "选择日期"}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          padding: "0 16px",
          fontSize: "0.9rem",
          width: "100%",
          height: "100%",
          whiteSpace: "nowrap",
        }}
      >
        <Calendar
          size={20}
          style={{ flexShrink: 0, minWidth: "20px", minHeight: "20px" }}
        />
        {formatDisplay()}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="date-popover"
            role="dialog"
            aria-label={t?.selectDate || "选择日期"}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: MOTION_DURATION_FAST, ease: MOTION_EASE }}
            style={{
              position: "absolute",
              top: "100%",
              left: 0,
              marginTop: "8px",
              background: "var(--bg-secondary)",
              border: "2px solid var(--border-color)",
              borderRadius: "0px",
              boxShadow: "5px 5px 0 0 var(--shadow-color)",
              padding: "16px",
              zIndex: 1000,
              minWidth: "320px",
              color: "var(--text-main)",
            }}
          >
            {mode === "day" && (
              <DayPickerGrid date={tempDate} setDate={setTempDate} t={t} />
            )}
            {mode === "week" && (
              <WeekPicker date={tempDate} setDate={setTempDate} t={t} />
            )}
            {mode === "month" && (
              <MonthPicker date={tempDate} setDate={setTempDate} t={t} />
            )}
            {mode === "year" && (
              <YearPicker date={tempDate} setDate={setTempDate} t={t} />
            )}

            <div
              style={{
                display: "flex",
                gap: "8px",
                marginTop: "12px",
                width: "100%",
              }}
            >
              <button
                type="button"
                className="brutalist-btn"
                onClick={handleConfirm}
                style={{ flex: 1 }}
              >
                {t?.confirm || "确认"}
              </button>
              <button
                type="button"
                className="brutalist-btn"
                onClick={handleGoToday}
                style={{
                  flex: 1,
                  background: "var(--bg-tertiary)",
                  color: "var(--text-main)",
                }}
              >
                {t?.range_today || "今天"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// Week Picker (Reuses Day Picker for simplicity - picking a day selects the containing week)
const WeekPicker = ({ date, setDate, t }) => {
  return (
    <div>
      <div
        style={{
          padding: "0 0 12px 0",
          fontSize: "0.8rem",
          color: "var(--text-dim)",
          textAlign: "center",
        }}
      >
        {t?.selectWeekByDay || "选择日期以查看所在周"}
      </div>
      <DayPickerGrid date={date} setDate={setDate} t={t} />
    </div>
  );
};

const NavHeader = ({ label, onPrev, onNext, t }) => (
  <div
    style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: "12px",
    }}
  >
    <button
      type="button"
      className="brutalist-btn"
      onClick={onPrev}
      aria-label={t?.previous || "上一页"}
      title={t?.previous || "上一页"}
    >
      ←
    </button>
    <span style={{ fontWeight: 700 }} aria-live="polite">
      {label}
    </span>
    <button
      type="button"
      className="brutalist-btn"
      onClick={onNext}
      aria-label={t?.next || "下一页"}
      title={t?.next || "下一页"}
    >
      →
    </button>
  </div>
);

// Month Picker
const MonthPicker = ({ date, setDate, t }) => {
  const [viewYear, setViewYear] = useState(date.getFullYear());

  return (
    <div>
      <NavHeader
        label={viewYear}
        onPrev={() => setViewYear((y) => y - 1)}
        onNext={() => setViewYear((y) => y + 1)}
        t={t}
      />
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: "8px",
        }}
      >
        {Array.from({ length: 12 }, (_, i) => {
          const selected =
            date.getFullYear() === viewYear && date.getMonth() === i;
          return (
            <button
              type="button"
              key={i}
              className="brutalist-btn"
              aria-pressed={selected}
              onClick={() => setDate(new Date(viewYear, i, 1))}
              style={selectedCellStyle(selected)}
            >
              {t?.[MONTH_KEYS[i]] || `${i + 1}月`}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// Year Picker (opens on the decade containing the selected year)
const YearPicker = ({ date, setDate, t }) => {
  const [startYear, setStartYear] = useState(
    Math.floor(date.getFullYear() / 10) * 10,
  );

  return (
    <div>
      <NavHeader
        label={`${startYear} - ${startYear + 9}`}
        onPrev={() => setStartYear((y) => y - 10)}
        onNext={() => setStartYear((y) => y + 10)}
        t={t}
      />
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, 1fr)",
          gap: "8px",
        }}
      >
        {Array.from({ length: 10 }, (_, i) => {
          const year = startYear + i;
          const selected = date.getFullYear() === year;
          return (
            <button
              type="button"
              key={year}
              className="brutalist-btn"
              aria-pressed={selected}
              onClick={() => setDate(new Date(year, 0, 1))}
              style={selectedCellStyle(selected)}
            >
              {year}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default DatePicker;
