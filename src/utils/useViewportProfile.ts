import { useEffect, useState } from 'react';

export type ViewportTier =
  | 'xs-phone'
  | 'phone'
  | 'tablet-portrait'
  | 'tablet-landscape'
  | 'laptop'
  | 'desktop'
  | 'ultrawide';

export interface ViewportProfile {
  width: number;
  height: number;
  dpr: number;
  tier: ViewportTier;
  orientation: 'portrait' | 'landscape';
  isTouch: boolean;
  isCompact: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isUltrawide: boolean;
  isShortHeight: boolean;
  buttonLayout: 'stack' | 'row';
  gutterPx: number;
  buttonMinHeightPx: number;
  heroTitlePx: number;
  heroTitleClamp: string;
  heroLeadPx: number;
  heroPadTopPx: number;
  heroPadBottomPx: number;
  heroMediaHeightPx: number;
  sectionPadYPx: number;
  cardRadiusPx: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function detectTouch(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const noHover = window.matchMedia?.('(hover: none)').matches ?? false;
  return coarse || noHover || navigator.maxTouchPoints > 0;
}

export function computeViewportProfile(
  width: number,
  height: number,
  dpr = 1,
  isTouch = false
): ViewportProfile {
  let tier: ViewportTier = 'desktop';
  if (width < 380) tier = 'xs-phone';
  else if (width < 640) tier = 'phone';
  else if (width < 768) tier = 'tablet-portrait';
  else if (width < 1024) tier = 'tablet-landscape';
  else if (width < 1440) tier = 'laptop';
  else if (width < 1820) tier = 'desktop';
  else tier = 'ultrawide';

  const isMobile = width < 640;
  const isCompact = width < 380;
  const isTablet = width >= 640 && width < 1024;
  const isDesktop = width >= 1024;
  const isUltrawide = width >= 1820;
  const isShortHeight = height < 700;
  const orientation: 'portrait' | 'landscape' = height >= width ? 'portrait' : 'landscape';
  const buttonLayout: 'stack' | 'row' = width < 480 ? 'stack' : 'row';

  // Continuous fluid math scaling across every viewport (320px phone -> 2560px ultrawide)
  const gutterPx = Math.round(clamp(width * 0.044, 16, 76));
  const buttonMinHeightPx = isTouch || isMobile ? 44 : isUltrawide ? 44 : 42;

  // Dynamic headline scaling tailored per device class and viewport height
  const widthHeadlineScale = isMobile
    ? clamp(31 + (width - 320) * 0.042, 31, 44)
    : isTablet
      ? clamp(44 + (width - 640) * 0.036, 44, 58)
      : clamp(54 + (width - 1024) * 0.035, 54, 82);
  const heightHeadlineCap = isDesktop
    ? clamp(height * 0.092, 48, 82)
    : isMobile
      ? clamp(height * 0.056, 31, 44)
      : 58;
  const heroTitlePx = Math.round(Math.min(widthHeadlineScale, heightHeadlineCap));
  const heroTitleClamp = `${heroTitlePx}px`;

  const heroLeadPx = Number(clamp(14.5 + (width - 320) * 0.0024, 14.5, 17.5).toFixed(1));
  const heroPadTopPx = Math.round(clamp(height * (isMobile ? 0.025 : 0.048), 16, 52));
  const heroPadBottomPx = Math.round(clamp(height * (isMobile ? 0.035 : 0.052), 24, 56));

  // Keep 3D processor stage proportional on phones, tablets, and desktops without fold clipping
  const heroMediaHeightPx = isDesktop
    ? Math.round(clamp(height * 0.76, 440, 675))
    : isTablet
      ? orientation === 'landscape'
        ? Math.round(clamp(height * 0.56, 310, 420))
        : Math.round(clamp(width * 0.52, 340, 450))
      : Math.round(clamp(Math.min(width * 0.74, height * 0.37), 245, 320));

  const sectionPadYPx = Math.round(clamp(width * 0.05, 44, 92));
  const cardRadiusPx = Math.round(clamp(width * 0.013, 14, 22));

  return {
    width,
    height,
    dpr,
    tier,
    orientation,
    isTouch,
    isCompact,
    isMobile,
    isTablet,
    isDesktop,
    isUltrawide,
    isShortHeight,
    buttonLayout,
    gutterPx,
    buttonMinHeightPx,
    heroTitlePx,
    heroTitleClamp,
    heroLeadPx,
    heroPadTopPx,
    heroPadBottomPx,
    heroMediaHeightPx,
    sectionPadYPx,
    cardRadiusPx,
  };
}

function applyProfileToRoot(profile: ViewportProfile) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.device = profile.tier;
  root.dataset.orientation = profile.orientation;
  root.dataset.input = profile.isTouch ? 'touch' : 'pointer';
  root.style.setProperty('--hl-gutter', `${profile.gutterPx}px`);
  root.style.setProperty('--hl-btn-h', `${profile.buttonMinHeightPx}px`);
  root.style.setProperty('--hl-hero-size', profile.heroTitleClamp);
  root.style.setProperty('--hl-hero-lead', `${profile.heroLeadPx}px`);
  root.style.setProperty('--hl-hero-pad-t', `${profile.heroPadTopPx}px`);
  root.style.setProperty('--hl-hero-pad-b', `${profile.heroPadBottomPx}px`);
  root.style.setProperty('--hl-hero-media-h', `${profile.heroMediaHeightPx}px`);
  root.style.setProperty('--hl-section-y', `${profile.sectionPadYPx}px`);
  root.style.setProperty('--hl-radius-lg', `${profile.cardRadiusPx}px`);
}

/**
 * Live responsive device & viewport detector.
 * Continuously observes window resize, visualViewport resize (keyboard/zoom),
 * orientation changes, and pointer-type media queries so button placement,
 * touch hit areas, container gutters, typography, and media heights scale dynamically.
 */
export function useViewportProfile(): ViewportProfile {
  const [profile, setProfile] = useState<ViewportProfile>(() => {
    if (typeof window === 'undefined') {
      return computeViewportProfile(1280, 800, 1, false);
    }
    const w = window.visualViewport?.width ?? window.innerWidth;
    const h = window.visualViewport?.height ?? window.innerHeight;
    return computeViewportProfile(Math.round(w), Math.round(h), window.devicePixelRatio || 1, detectTouch());
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let rafId = 0;
    const update = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const w = Math.round(window.visualViewport?.width ?? window.innerWidth);
        const h = Math.round(window.visualViewport?.height ?? window.innerHeight);
        const next = computeViewportProfile(w, h, window.devicePixelRatio || 1, detectTouch());
        applyProfileToRoot(next);
        setProfile((prev) =>
          prev.width === next.width &&
          prev.height === next.height &&
          prev.tier === next.tier &&
          prev.isTouch === next.isTouch &&
          prev.orientation === next.orientation
            ? prev
            : next
        );
      });
    };

    update();
    window.addEventListener('resize', update, { passive: true });
    window.addEventListener('orientationchange', update, { passive: true });
    window.visualViewport?.addEventListener('resize', update, { passive: true });

    const pointerQuery = window.matchMedia?.('(pointer: coarse)');
    pointerQuery?.addEventListener?.('change', update);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
      pointerQuery?.removeEventListener?.('change', update);
    };
  }, []);

  return profile;
}
