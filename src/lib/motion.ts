import { useCallback, useEffect, useState } from 'react';

const REDUCE_MOTION_KEY = 'my_cbe_reduce_motion';
const MOTION_EVENT = 'my-cbe-motion-change';

export function readReduceMotion(): boolean {
  try {
    return localStorage.getItem(REDUCE_MOTION_KEY) === '1';
  } catch {
    return false;
  }
}

export function applyReduceMotion(reduced: boolean): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';
  }
  try {
    localStorage.setItem(REDUCE_MOTION_KEY, reduced ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<boolean>(MOTION_EVENT, { detail: reduced }));
  }
}

export function isMotionReduced(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.documentElement.dataset.motion === 'reduced') return true;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

export function useReduceMotion() {
  const [reduced, setReduced] = useState<boolean>(() => readReduceMotion());

  useEffect(() => {
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';
  }, [reduced]);

  useEffect(() => {
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<boolean>).detail;
      setReduced(Boolean(next));
    };
    window.addEventListener(MOTION_EVENT, onChange);
    return () => window.removeEventListener(MOTION_EVENT, onChange);
  }, []);

  const toggle = useCallback(() => {
    const next = !readReduceMotion();
    applyReduceMotion(next);
    setReduced(next);
  }, []);

  const set = useCallback((next: boolean) => {
    applyReduceMotion(next);
    setReduced(next);
  }, []);

  return { reduced, toggle, set };
}
