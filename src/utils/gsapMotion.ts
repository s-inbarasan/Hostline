import { useEffect, type DependencyList, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Attaches smooth GPU-accelerated GSAP choreography without ever leaving
 * above-the-fold or scrolled sections stuck at opacity: 0 on slow frames.
 */
export function useGsapMotion(
  rootRef: RefObject<HTMLElement | null>,
  deps: DependencyList = []
) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (prefersReducedMotion()) return;

    let refreshTimer = 0;

    const ctx = gsap.context(() => {
      // 1. Subtle above-the-fold entrance (never hides content from initial paint)
      const heroItems = gsap.utils.toArray<HTMLElement>('[data-gsap="hero"]', root);
      if (heroItems.length > 0) {
        gsap.fromTo(
          heroItems,
          { y: 12 },
          {
            y: 0,
            duration: 0.55,
            stagger: 0.045,
            ease: 'power3.out',
            clearProps: 'transform',
          }
        );
      }

      // 2. Scroll-triggered section settle
      const revealBlocks = gsap.utils.toArray<HTMLElement>('[data-gsap="reveal"]', root);
      revealBlocks.forEach((el) => {
        gsap.fromTo(
          el,
          { y: 16, opacity: 0.92 },
          {
            y: 0,
            opacity: 1,
            duration: 0.48,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 92%',
              once: true,
            },
          }
        );
      });

      // 3. Staggered Bento / grid items
      const staggerGroups = gsap.utils.toArray<HTMLElement>('[data-gsap="stagger-group"]', root);
      staggerGroups.forEach((group) => {
        const items = gsap.utils.toArray<HTMLElement>('[data-gsap="stagger-item"]', group);
        if (items.length === 0) return;
        gsap.fromTo(
          items,
          { y: 14, opacity: 0.94 },
          {
            y: 0,
            opacity: 1,
            duration: 0.46,
            stagger: 0.04,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: group,
              start: 'top 91%',
              once: true,
            },
          }
        );
      });

      // 4. Scroll progress hairline
      const progressBar = root.querySelector<HTMLElement>('[data-gsap="scroll-progress"]');
      if (progressBar) {
        gsap.fromTo(
          progressBar,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: document.documentElement,
              start: 'top top',
              end: 'bottom bottom',
              scrub: true,
            },
          }
        );
      }
    }, root);

    refreshTimer = window.setTimeout(() => {
      try {
        ScrollTrigger.refresh();
      } catch {
        // Ignore ScrollTrigger refresh errors on rapid unmount
      }
    }, 180);

    return () => {
      window.clearTimeout(refreshTimer);
      ctx.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
