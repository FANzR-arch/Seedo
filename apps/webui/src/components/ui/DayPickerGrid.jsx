import React, { useState } from 'react';
import { UIcolor } from '../../UIcolor';

/**
 * [INPUT] : date (Selected Date), setDate (onChange callback), renderDay (optional custom day cell renderer)
 * [OUTPUT]: Standard Seedo v2 Calendar Grid
 * [POS]   : Reusable UI component for DatePicker and HistoryPage
 */
const DayPickerGrid = ({ date, setDate, renderDay }) => {
    const [viewDate, setViewDate] = useState(new Date(date.getFullYear(), date.getMonth(), 1));

    const viewYear = viewDate.getFullYear();
    const viewMonth = viewDate.getMonth();

    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    
    const prevMonthLastDate = new Date(viewYear, viewMonth, 0).getDate();

    const days = [];

    // Previous Month Days (Padding)
    for (let i = 0; i < firstDayOfMonth; i++) {
        const dayNum = prevMonthLastDate - firstDayOfMonth + 1 + i;
        days.push({
            val: dayNum,
            isCurrentMonth: false,
            dateObj: new Date(viewYear, viewMonth - 1, dayNum)
        });
    }

    // Current Month Days
    for (let i = 1; i <= daysInMonth; i++) {
        days.push({
            val: i,
            isCurrentMonth: true,
            dateObj: new Date(viewYear, viewMonth, i)
        });
    }

    const changeMonth = (offset) => {
        setViewDate(new Date(viewYear, viewMonth + offset, 1));
    };

    return (
        <div className="day-picker-grid-wrap">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px', alignItems: 'center' }}>
                <button className="brutalist-btn" style={{ padding: '4px 12px' }} onClick={() => changeMonth(-1)}>←</button>
                <span style={{ fontWeight: 800, fontSize: '1rem' }}>{viewYear} 年 {viewMonth + 1} 月</span>
                <button className="brutalist-btn" style={{ padding: '4px 12px' }} onClick={() => changeMonth(1)}>→</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
                {['日', '一', '二', '三', '四', '五', '六'].map(d => (
                    <div key={d} style={{ textAlign: 'center', fontWeight: 800, fontSize: '0.75rem', color: 'var(--text-dim)', paddingBottom: '4px' }}>{d}</div>
                ))}

                {days.map((dayItem, idx) => {
                    // Compare dates ignoring time
                    const isSelected = date.getDate() === dayItem.dateObj.getDate() && 
                                     date.getMonth() === dayItem.dateObj.getMonth() && 
                                     date.getFullYear() === dayItem.dateObj.getFullYear();

                    if (renderDay) {
                        return (
                            <div key={idx} onClick={() => setDate(dayItem.dateObj)}>
                                {renderDay({ 
                                    day: dayItem.val, 
                                    viewYear, 
                                    viewMonth, 
                                    isSelected,
                                    isCurrentMonth: dayItem.isCurrentMonth,
                                    dateObj: dayItem.dateObj
                                })}
                            </div>
                        );
                    }

                    return (
                        <button
                            key={idx}
                            onClick={() => setDate(dayItem.dateObj)}
                            style={{
                                aspectRation: '1',
                                padding: '8px 0',
                                border: `2px solid ${UIcolor.基础色.纯黑}`,
                                background: isSelected ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                                color: isSelected ? 'var(--color-black)' : (dayItem.isCurrentMonth ? 'var(--text-main)' : 'var(--text-dim)'),
                                cursor: 'pointer',
                                fontWeight: 800,
                                opacity: dayItem.isCurrentMonth ? 1 : 0.6,
                                transition: 'all 0.1s'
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
