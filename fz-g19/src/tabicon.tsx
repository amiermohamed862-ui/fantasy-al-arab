// أيقونات التابات في ملف لوحدها: شاشة المدربين (ملف منفصل) بتحتاجها كمان.
import React from 'react';

export type Tab = 'team' | 'stats' | 'scout' | 'absences' | 'table' | 'coaches' | 'create' | 'points' | 'mine' | 'leagues' | 'updates' | 'more';

export function TabIcon({ id }: { id: Tab }) {
    const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
    if (id === 'team') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8.5 3.5 L4 6 L5.6 10 L7.4 9.2 V20.5 H16.6 V9.2 L18.4 10 L20 6 L15.5 3.5 C14.6 5.6 9.4 5.6 8.5 3.5 Z" {...p} />
        </svg>;
    }
    if (id === 'stats') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 20 H20" {...p} />
            <rect x="5.4" y="12.4" width="3.6" height="5.4" rx="1.2" {...p} />
            <rect x="10.2" y="8.4" width="3.6" height="9.4" rx="1.2" {...p} />
            <rect x="15" y="4.6" width="3.6" height="13.2" rx="1.2" {...p} />
        </svg>;
    }
    if (id === 'scout') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6" {...p} />
            <path d="M15 15 L20.5 20.5" {...p} />
            <path d="M8.4 10.5 L10 12.2 L12.9 8.7" {...p} />
        </svg>;
    }
    if (id === 'absences') {
        // قميص وعليه علامة إصابة: نفس شكل قميص «انتقالات» بعلامة في النص.
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8.5 3.5 L4 6 L5.6 10 L7.4 9.2 V20.5 H16.6 V9.2 L18.4 10 L20 6 L15.5 3.5 C14.6 5.6 9.4 5.6 8.5 3.5 Z" {...p} />
            <path d="M12 10.8 V15.6 M9.6 13.2 H14.4" {...p} />
        </svg>;
    }
    if (id === 'create') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3.5 C7 3.5 3.5 7 3.5 11.5 C3.5 15 6 16.5 8.2 16.2 C9.8 16 10.4 17 10 18.4 C9.6 19.8 10.4 20.5 12 20.5 C16.9 20.5 20.5 17 20.5 12 C20.5 7.3 17 3.5 12 3.5 Z" {...p} />
            <circle cx="8.3" cy="10.4" r="1.1" {...p} /><circle cx="12" cy="7.7" r="1.1" {...p} /><circle cx="15.7" cy="10.4" r="1.1" {...p} />
        </svg>;
    }
    if (id === 'table') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5.5 H20 M4 12 H20 M4 18.5 H20" {...p} />
            <circle cx="7" cy="5.5" r="1.6" {...p} />
            <circle cx="7" cy="12" r="1.6" {...p} />
            <circle cx="7" cy="18.5" r="1.6" {...p} />
        </svg>;
    }
    if (id === 'coaches') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="4.5" width="14" height="16" rx="2" {...p} />
            <path d="M9 4.5 V3 H15 V4.5" {...p} />
            <path d="M8.5 10 H15.5 M8.5 13.5 H15.5 M8.5 17 H12.5" {...p} />
        </svg>;
    }
    if (id === 'points') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="9" cy="8" r="3" {...p} />
            <path d="M3.5 19.5 C3.5 15.9 6 13.8 9 13.8 C12 13.8 14.5 15.9 14.5 19.5" {...p} />
            <path d="M15.5 6.2 A3 3 0 0 1 15.5 11.6" {...p} />
            <path d="M17.5 14.4 C19.6 15.3 20.8 17.2 20.8 19.5" {...p} />
        </svg>;
    }
    if (id === 'mine') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3.2" y="5.2" width="17.6" height="13.6" rx="2" {...p} />
            <path d="M12 5.2 V18.8" {...p} />
            <circle cx="12" cy="12" r="2.6" {...p} />
        </svg>;
    }
    if (id === 'leagues') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="8" cy="8.5" r="2.6" {...p} />
            <circle cx="16" cy="8.5" r="2.6" {...p} />
            <path d="M2.8 19 C2.8 15.9 5 14 8 14 C11 14 13.2 15.9 13.2 19" {...p} />
            <path d="M14.8 14.3 C17.4 14.6 19.2 16.4 19.2 19" {...p} />
        </svg>;
    }
    if (id === 'updates') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3.6 L14.6 9 L20.4 9.8 L16.2 13.9 L17.2 19.7 L12 16.9 L6.8 19.7 L7.8 13.9 L3.6 9.8 L9.4 9 Z" {...p} />
        </svg>;
    }
    return <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 7 H20 M4 12 H20 M4 17 H20" {...p} />
    </svg>;
}

