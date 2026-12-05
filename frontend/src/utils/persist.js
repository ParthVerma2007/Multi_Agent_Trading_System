import { useCallback, useEffect, useState } from 'react';

export function readStorage(key, fallback = null) {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeStorage(key, value) {
  try {
    if (value === undefined) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore QuotaExceededError or private-mode storage blocks
  }
}

export function clearAppStorage() {
  try {
    const toRemove = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('vt.')) toRemove.push(k);
    }
    toRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function usePersistentState(key, initialValue) {
  const [state, setState] = useState(() => readStorage(key, initialValue));

  useEffect(() => {
    setState(readStorage(key, initialValue));
    // Only re-hydrate when the key changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const setPersistent = useCallback(
    (updater) => {
      setState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        writeStorage(key, next);
        return next;
      });
    },
    [key]
  );

  return [state, setPersistent];
}

/**
 * Safely convert any backend value to renderable text.
 * Prevents React "Objects are not valid as a React child" crashes.
 */
export function safeText(val, fallback = '—') {
  if (val === null || val === undefined || val === '') return fallback;
  if (typeof val === 'string') return val;
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : fallback;
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (Array.isArray(val)) return val.map((v) => safeText(v, '')).filter(Boolean).join(', ') || fallback;
  if (typeof val === 'object') {
    const candidate = val.title ?? val.headline ?? val.name ?? val.event ?? val.message ?? val.summary ?? val.label;
    if (candidate != null && typeof candidate !== 'object') return String(candidate);
    try {
      return JSON.stringify(val);
    } catch {
      return fallback;
    }
  }
  return String(val);
}

/**
 * Safely extract a finite number or return null.
 */
export function safeNum(val) {
  if (val === null || val === undefined || val === '' || typeof val === 'object') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export function formatInr(val, digits = 2, fallback = '—') {
  const n = safeNum(val);
  if (n === null) return fallback;
  return n.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}
