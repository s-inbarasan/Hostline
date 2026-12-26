import { useEffect } from 'react';

/**
 * Tracks pointer coordinates locally on interactive `.hl-card` and `.hl-spotlight`
 * surfaces so radial surface sheen reacts cleanly on hover without rendering any
 * floating circle/ring/reticle DOM element behind the cursor.
 */
export function PrecisionCursor() {
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!finePointer.matches || reducedMotion.matches) return;

    let lastSurfaceEl: HTMLElement | null = null;

    const handleMove = (e: MouseEvent) => {
      if (!(e.target instanceof Element)) return;
      const surface = e.target.closest<HTMLElement>('.hl-card, .hl-spotlight');
      if (lastSurfaceEl && lastSurfaceEl !== surface) {
        lastSurfaceEl.style.removeProperty('--hx');
        lastSurfaceEl.style.removeProperty('--hy');
      }
      if (surface) {
        const rect = surface.getBoundingClientRect();
        surface.style.setProperty('--hx', `${Math.round(e.clientX - rect.left)}px`);
        surface.style.setProperty('--hy', `${Math.round(e.clientY - rect.top)}px`);
        lastSurfaceEl = surface;
      } else {
        lastSurfaceEl = null;
      }
    };

    const handleLeaveWindow = () => {
      if (lastSurfaceEl) {
        lastSurfaceEl.style.removeProperty('--hx');
        lastSurfaceEl.style.removeProperty('--hy');
        lastSurfaceEl = null;
      }
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    document.addEventListener('mouseleave', handleLeaveWindow);

    return () => {
      window.removeEventListener('mousemove', handleMove);
      document.removeEventListener('mouseleave', handleLeaveWindow);
      if (lastSurfaceEl) {
        lastSurfaceEl.style.removeProperty('--hx');
        lastSurfaceEl.style.removeProperty('--hy');
      }
    };
  }, []);

  return null;
}
