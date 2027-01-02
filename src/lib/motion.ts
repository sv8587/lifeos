import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP, ScrollTrigger);

export const MOTION_EASE = {
  primary: 'power3.out',
  soft: 'power2.out',
  exit: 'power2.in',
} as const;

export const MOTION_DUR = {
  micro: 0.16,
  fast: 0.24,
  base: 0.38,
  slow: 0.56,
  counter: 0.65,
} as const;

export const MOTION_STAGGER = {
  tight: 0.03,
  normal: 0.045,
  relaxed: 0.065,
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Ensures any previously hidden or transformed motion targets are immediately visible.
 */
export function resetMotionTargets(targets: gsap.TweenTarget): void {
  gsap.set(targets, { clearProps: 'transform,opacity,scale,x,y,scaleX' });
}

/**
 * Animates a subtle fade + upward entrance without leaving residual transforms.
 */
export function animateEntrance(
  targets: gsap.TweenTarget,
  options?: {
    y?: number;
    duration?: number;
    delay?: number;
    stagger?: number;
    ease?: string;
  },
): gsap.core.Tween | null {
  if (!targets) return null;
  if (prefersReducedMotion()) {
    resetMotionTargets(targets);
    return null;
  }
  return gsap.fromTo(
    targets,
    { opacity: 0, y: options?.y ?? 10 },
    {
      opacity: 1,
      y: 0,
      duration: options?.duration ?? MOTION_DUR.base,
      delay: options?.delay ?? 0,
      stagger: options?.stagger ?? 0,
      ease: options?.ease ?? MOTION_EASE.primary,
      clearProps: 'transform,opacity',
    },
  );
}

/**
 * Animates horizontal progress bars using scaleX so no layout thrashing occurs.
 */
export function animateProgressBars(container: Element | null, selector = '[data-gsap-bar]'): void {
  if (!container) return;
  const bars = container.querySelectorAll<HTMLElement>(selector);
  if (bars.length === 0) return;

  if (prefersReducedMotion()) {
    gsap.set(bars, { scaleX: 1, clearProps: 'transform' });
    return;
  }

  gsap.fromTo(
    bars,
    { scaleX: 0, transformOrigin: 'left center' },
    {
      scaleX: 1,
      duration: MOTION_DUR.slow,
      stagger: MOTION_STAGGER.tight,
      ease: MOTION_EASE.primary,
      clearProps: 'transform',
    },
  );
}

/**
 * Wires one-shot ScrollTrigger reveals for below-the-fold sections marked with [data-gsap-reveal].
 */
export function initScrollReveals(container: Element | null, selector = '[data-gsap-reveal]'): ScrollTrigger[] {
  if (!container) return [];
  const items = Array.from(container.querySelectorAll<HTMLElement>(selector));
  if (items.length === 0) return [];

  if (prefersReducedMotion()) {
    gsap.set(items, { clearProps: 'transform,opacity' });
    return [];
  }

  const triggers: ScrollTrigger[] = [];
  items.forEach((el) => {
    const rect = el.getBoundingClientRect();
    const alreadyInView = rect.top < window.innerHeight * 0.94;
    if (alreadyInView) {
      gsap.fromTo(
        el,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: MOTION_DUR.base,
          ease: MOTION_EASE.primary,
          clearProps: 'transform,opacity',
        },
      );
      return;
    }

    gsap.set(el, { opacity: 0, y: 16 });
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: 'top 92%',
      once: true,
      onEnter: () => {
        gsap.to(el, {
          opacity: 1,
          y: 0,
          duration: MOTION_DUR.base,
          ease: MOTION_EASE.primary,
          clearProps: 'transform,opacity',
        });
      },
    });
    triggers.push(trigger);
  });

  return triggers;
}

export { gsap, ScrollTrigger, useGSAP };
