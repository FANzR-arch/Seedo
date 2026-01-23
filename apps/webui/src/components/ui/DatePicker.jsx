/*
[INPUT]  ：mode ('day'|'week'|'month'|'year'), value (Date), onChange (callback)
[OUTPUT] ：日期选择器弹窗，支持日/周/月/年四种模式
[POS]    ：Dashboard 时间范围选择器左侧
[DECISION]：自定义实现以匹配 Neubrutalism 风格，避免引入重型日期库
*/
import React, { useState, useRef, useEffect } from 'react';
import { Calendar } from 'lucide-react';
import { UIcolor } from '../../UIcolor';

const DatePicker = ({ mode, value, onChange, t, style, className }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [tempDate, setTempDate] = useState(value || new Date());
    const popoverRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (popoverRef.current && !popoverRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
            return () => document.removeEventListener('mousedown', handleClickOutside);
        }
    }, [isOpen]);

    const formatDisplay = () => {
        const d = value || new Date();
        if (mode === 'day') return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
        if (mode === 'week') return `${d.getFullYear()}.W${getWeekNumber(d)}`;
        if (mode === 'month') return `${d.getFullYear()}.${d.getMonth() + 1}`;
        if (mode === 'year') return `${d.getFullYear()}`;
        return '';
    };

    const getWeekNumber = (date) => {
        const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
        const dayNum = d.getUTCDay() || 7;
        d.setUTCDate(d.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
        return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    };

    const handleConfirm = () => {
        onChange(tempDate);
        setIsOpen(false);
    };

    return (
        <div style={{ position: 'relative', ...style }} className={className}>
            <button
                className="brutalist-btn"
                onClick={() => setIsOpen(!isOpen)}
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center', // Center text
                    gap: '8px',
                    padding: '0 16px', // Remove vertical padding to let height control centering
                    fontSize: '0.9rem',
                    width: '100%',
                    height: '100%',
                    whiteSpace: 'nowrap' // Prevent wrapping
                }}
            >
                <Calendar size={20} style={{ flexShrink: 0, minWidth: '20px', minHeight: '20px' }} />
                {formatDisplay()}
            </button>

            {isOpen && (
                <div
                    ref={popoverRef}
                    style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        marginTop: '8px',
                        background: 'var(--bg-secondary)',
                        border: `2px solid ${UIcolor.基础色.纯黑}`,
                        borderRadius: '0px',
                        boxShadow: `5px 5px 0 0 ${UIcolor.基础色.纯黑}`,
                        padding: '16px',
                        zIndex: 1000,
                        minWidth: '320px',
                        color: 'var(--text-main)'
                    }}
                >
                    {mode === 'day' && <DayPicker date={tempDate} setDate={setTempDate} />}
                    {mode === 'week' && <WeekPicker date={tempDate} setDate={setTempDate} t={t} />}
                    {mode === 'month' && <MonthPicker date={tempDate} setDate={setTempDate} />}
                    {mode === 'year' && <YearPicker date={tempDate} setDate={setTempDate} />}

                    <button
                        className="brutalist-btn"
                        onClick={handleConfirm}
                        style={{ width: '100%', marginTop: '12px' }}
                    >
                        {t?.confirm || '确认'}
                    </button>
                </div>
            )}
        </div>
    );
};

// Day Picker (Calendar Grid)
const DayPicker = ({ date, setDate }) => {
    // Use a Date object to track the current view (Year/Month) to handle rollovers automatically
    const [viewDate, setViewDate] = useState(new Date(date.getFullYear(), date.getMonth(), 1));

    const viewYear = viewDate.getFullYear();
    const viewMonth = viewDate.getMonth();

    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const days = [];

    for (let i = 0; i < firstDayOfMonth; i++) {
        days.push(null);
    }
    for (let i = 1; i <= daysInMonth; i++) {
        days.push(i);
    }

    const changeMonth = (offset) => {
        // Date object handles keeping the correct year when month goes < 0 or > 11
        setViewDate(new Date(viewYear, viewMonth + offset, 1));
    };

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                <button className="brutalist-btn" onClick={() => changeMonth(-1)}>←</button>
                <span style={{ fontWeight: 700 }}>{viewYear} 年 {viewMonth + 1} 月</span>
                <button className="brutalist-btn" onClick={() => changeMonth(1)}>→</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
                {['日', '一', '二', '三', '四', '五', '六'].map(d => (
                    <div key={d} style={{ textAlign: 'center', fontWeight: 700, fontSize: '0.8rem' }}>{d}</div>
                ))}
                {days.map((day, idx) => (
                    <button
                        key={idx}
                        disabled={!day}
                        onClick={() => day && setDate(new Date(viewYear, viewMonth, day))}
                        style={{
                            padding: '8px',
                            border: `2px solid ${UIcolor.基础色.纯黑}`,
                            background: day && date.getDate() === day && date.getMonth() === viewMonth && date.getFullYear() === viewYear ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                            color: day && date.getDate() === day && date.getMonth() === viewMonth && date.getFullYear() === viewYear ? 'var(--color-black)' : 'var(--text-main)',
                            cursor: day ? 'pointer' : 'default',
                            fontWeight: 700,
                            opacity: day ? 1 : 0
                        }}
                    >
                        {day || ''}
                    </button>
                ))}
            </div>
        </div>
    );
};

// Week Picker (Reuses Day Picker for simplicity - picking a day selects the containing week)
const WeekPicker = ({ date, setDate, t }) => {
    return (
        <div>
            <div style={{ padding: '0 0 12px 0', fontSize: '0.8rem', color: 'var(--text-dim)', textAlign: 'center' }}>
                {t?.selectWeekByDay || '选择日期以查看所在周'}
            </div>
            <DayPicker date={date} setDate={setDate} />
        </div>
    );
};

// Month Picker
const MonthPicker = ({ date, setDate }) => {
    const [viewYear, setViewYear] = useState(date.getFullYear());

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                <button className="brutalist-btn" onClick={() => setViewYear(viewYear - 1)}>←</button>
                <span style={{ fontWeight: 700 }}>{viewYear} 年</span>
                <button className="brutalist-btn" onClick={() => setViewYear(viewYear + 1)}>→</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                {Array.from({ length: 12 }, (_, i) => (
                    <button
                        key={i}
                        className="brutalist-btn"
                        onClick={() => setDate(new Date(viewYear, i, 1))}
                        style={{
                            background: date.getFullYear() === viewYear && date.getMonth() === i ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                            color: date.getFullYear() === viewYear && date.getMonth() === i ? 'var(--color-black)' : 'var(--text-main)'
                        }}
                    >
                        {i + 1}月
                    </button>
                ))}
            </div>
        </div>
    );
};

// Year Picker
const YearPicker = ({ date, setDate }) => {
    const currentYear = new Date().getFullYear();
    const [startYear, setStartYear] = useState(Math.floor(currentYear / 10) * 10);

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                <button className="brutalist-btn" onClick={() => setStartYear(startYear - 10)}>←</button>
                <span style={{ fontWeight: 700 }}>{startYear} - {startYear + 9}</span>
                <button className="brutalist-btn" onClick={() => setStartYear(startYear + 10)}>→</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                {Array.from({ length: 10 }, (_, i) => {
                    const year = startYear + i;
                    return (
                        <button
                            key={year}
                            className="brutalist-btn"
                            onClick={() => setDate(new Date(year, 0, 1))}
                            style={{
                                background: date.getFullYear() === year ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                                color: date.getFullYear() === year ? 'var(--color-black)' : 'var(--text-main)'
                            }}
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
