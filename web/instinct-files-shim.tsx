// Local stand-in for the hosting-only `@instinct/files` module, so the app can run
// on any static host (Netlify, Vercel, GitHub Pages, nginx).
//   useLocalState(key, initial) -> [value, setValue, saved]  (localStorage, JSON)
//   FileRouter                  -> passthrough (the hosting used it for ?file= routing)
import React, { useCallback, useEffect, useRef, useState } from 'react';

export function useLocalState<T>(key: string, initial: T) {
    const [value, setValue] = useState<T>(() => {
        try {
            const raw = window.localStorage.getItem(key);
            return raw === null ? initial : (JSON.parse(raw) as T);
        } catch {
            return initial;
        }
    });
    const [saved, setSaved] = useState(true);
    const first = useRef(true);
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        try {
            window.localStorage.setItem(key, JSON.stringify(value));
            setSaved(true);
        } catch {
            setSaved(false);
        }
    }, [key, value]);
    const set = useCallback((next: T | ((prev: T) => T)) => setValue(next as T), []);
    return [value, set, saved] as const;
}

export function FileRouter({ children }: { children?: React.ReactNode }) {
    return <>{children}</>;
}
