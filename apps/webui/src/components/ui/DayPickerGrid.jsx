import React, { useEffect, useRef, useState } from "react";

/**
 * [INPUT] : date (Selected Date), setDate (onChange callback), renderDay (optional custom day cell renderer),
 *           onViewChange(year, monthIndex) (optional, fired on mount and whenever the displayed month changes),
 *           t (optional translations)
 * [OUTPUT]: Standard Seedo v2 Calendar Grid (Monday-first, matching backend week semantics)
 * [POS]   : Reusable UI component for DatePicker and HistoryPage
 */
const FALLBACK_WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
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

const isSameDay = (a, b) =>
  a.getDate() === b.getDate() &&
  a.getMonth() === b.getMonth() &&
  a.getFullYear() === b.getFullYear();

const DayPickerGrid = ({ date, setDate, renderDay, onViewChange, t = {} }) => {
  const safeDate = date instanceof Date && !isNaN(date) ? date : new Date();
  const [viewDate, setViewDate] = useState(
    new Date(safeDate.getFullYear(), safeDate.getMonth(), 1),
  );

  const viewYear = viewDate.getFullYear();
  const viewMonth = viewDate.getMonth();

  // Follow external date changes (e.g. "Today" button) to another month
  const selYear = safeDate.getFullYear();
  const selMonth = safeDate.getMonth();
  useEffect(() => {
    setViewDate((prev) =>
      prev.getFullYear() === selYear && prev.getMonth() === selMonth
        ? prev
        : new Date(selYear, selMonth, 1),
    );
  }, [selYear, selMonth]);

  const onViewChangeRef = useRef(onViewChange);
  useEffect(() => {
    onViewChangeRef.current = onViewChange;
  }, [onViewChange]);
  useEffect(() => {
    onViewChangeRef.current?.(viewYear, viewMonth);
  }, [viewYear, viewMonth]);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  // Monday-first: 0 = Monday ... 6 = Sunday
  const leadingDays = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
  const prevMonthLastDate = new Date(viewYear, viewMonth, 0).getDate();

  const days = [];
  for (let i = 0; i < leadingDays; i++) {
    const dayNum = prevMonthLastDate - leadingDays + 1 + i;
    days.push({
      val: dayNum,
      isCurrentMonth: false,
      dateObj: new Date(viewYear, viewMonth - 1, dayNum),
    });
  }
  for (let i = 1; i <= daysInMonth; i++) {
    days.push({
      val: i,
      isCurrentMonth: true,
      dateObj: new Date(viewYear, viewMonth, i),
    });
  }

  const changeMonth = (offset) => {
    setViewDate(new Date(viewYear, viewMonth + offset, 1));
  };

  const weekdayLabels = [t.mon, t.tue, t.wed, t.thu, t.fri, t.sat, t.sun].map(
    (label, i) => (label ? label.replace(/^周/, "") : FALLBACK_WEEKDAYS[i]),
  );
  const monthLabel = t[MONTH_KEYS[viewMonth]] || `${viewMonth + 1} 月`;
  const title = /月$/.test(monthLabel)
    ? `${viewYear} 年 ${monthLabel.replace(/月$/, " 月")}`
    : `${monthLabel} ${viewYear}`;
  const today = new Date();

  return (
    <div className="day-picker-grid-wrap">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: "12px",
          alignItems: "center",
        }}
      >
        <button
          type="button"
          className="brutalist-btn"
          style={{ padding: "4px 12px" }}
          onClick={() => changeMonth(-1)}
          aria-label={t.prevMonth || "上个月"}
          title={t.prevMonth || "上个月"}
        >
          ←
        </button>
        <span style={{ fontWeight: 800, fontSize: "1rem" }} aria-live="polite">
          {title}
        </span>
        <button
          type="button"
          className="brutalist-btn"
          style={{ padding: "4px 12px" }}
          onClick={() => changeMonth(1)}
          aria-label={t.nextMonth || "下个月"}
          title={t.nextMonth || "下个月"}
        >
          →
        </button>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7, 1fr)",
          gap: "4px",
        }}
      >
        {weekdayLabels.map((d, i) => (
          <div
            key={`wd-${i}`}
            style={{
              textAlign: "center",
              fontWeight: 800,
              fontSize: "0.75rem",
              color: i >= 5 ? "var(--text-secondary)" : "var(--text-dim)",
              paddingBottom: "4px",
            }}
          >
            {d}
          </div>
        ))}

        {days.map((dayItem) => {
          const isSelected = isSameDay(safeDate, dayItem.dateObj);
          const isToday = isSameDay(today, dayItem.dateObj);
          const key = dayItem.dateObj.toDateString();

          if (renderDay) {
            return (
              <div
                key={key}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                onClick={() => setDate(dayItem.dateObj)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setDate(dayItem.dateObj);
                  }
                }}
              >
                {renderDay({
                  day: dayItem.val,
                  viewYear,
                  viewMonth,
                  isSelected,
                  isToday,
                  isCurrentMonth: dayItem.isCurrentMonth,
                  dateObj: dayItem.dateObj,
                })}
              </div>
            );
          }

          return (
            <button
              type="button"
              key={key}
              onClick={() => setDate(dayItem.dateObj)}
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              className="day-picker-cell"
              style={{
                aspectRatio: "1",
                padding: "8px 0",
                boxShadow: "none",
                border:
                  isToday && !isSelected
                    ? "2px solid var(--border-color)"
                    : "1px solid var(--border-soft)",
                background: isSelected
                  ? "var(--green-main)"
                  : "var(--bg-tertiary)",
                color: isSelected
                  ? "var(--text-on-accent)"
                  : dayItem.isCurrentMonth
                    ? "var(--text-main)"
                    : "var(--text-dim)",
                cursor: "pointer",
                fontWeight: 800,
                opacity: dayItem.isCurrentMonth ? 1 : 0.6,
                transition:
                  "background-color 0.15s ease-out, color 0.15s ease-out",
              }}
            >
              {dayItem.val}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default DayPickerGrid;
