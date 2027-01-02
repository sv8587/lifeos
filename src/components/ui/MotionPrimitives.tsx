import React, { useRef } from 'react';
import {
  MOTION_DUR,
  MOTION_EASE,
  MOTION_STAGGER,
  animateEntrance,
  animateProgressBars,
  gsap,
  initScrollReveals,
  prefersReducedMotion,
  useGSAP,
} from '../../lib/motion';

interface PageTransitionProps {
  transitionKey: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Subtle fade + slide wrapper for active module transitions.
 * Clears transform after completion so nested position:fixed modals always anchor to the viewport.
 */
export const PageTransition: React.FC<PageTransitionProps> = ({
  transitionKey,
  children,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!ref.current) return;
      animateEntrance(ref.current, { y: 8, duration: MOTION_DUR.base, ease: MOTION_EASE.primary });
    },
    { scope: ref, dependencies: [transitionKey] },
  );

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
};

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  duration?: number;
}

/**
 * Tabular-nums numerical counter powered by GSAP.
 * Falls back immediately to the target value when prefers-reduced-motion is enabled.
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
  duration = MOTION_DUR.counter,
}) => {
  const spanRef = useRef<HTMLSpanElement>(null);
  const prevRef = useRef<number>(0);

  const format = (n: number) => {
    const safe = Number.isFinite(n) ? n : 0;
    return `${prefix}${decimals > 0 ? safe.toFixed(decimals) : Math.round(safe)}${suffix}`;
  };

  useGSAP(
    () => {
      const el = spanRef.current;
      if (!el) return;
      const target = Number.isFinite(value) ? value : 0;
      if (prefersReducedMotion()) {
        el.textContent = format(target);
        prevRef.current = target;
        return;
      }

      const start = prevRef.current;
      if (start === target) {
        el.textContent = format(target);
        return;
      }

      const proxy = { val: start };
      gsap.to(proxy, {
        val: target,
        duration,
        ease: MOTION_EASE.soft,
        onUpdate: () => {
          if (spanRef.current) spanRef.current.textContent = format(proxy.val);
        },
        onComplete: () => {
          prevRef.current = target;
          if (spanRef.current) spanRef.current.textContent = format(target);
        },
      });
    },
    { dependencies: [value, decimals, prefix, suffix, duration] },
  );

  return (
    <span ref={spanRef} className={className}>
      {format(value)}
    </span>
  );
};

/**
 * Smooth entrance hook for centered modal dialogs (backdrop fade + panel scale/slide).
 */
export function useModalMotion(
  open: boolean,
  panelRef: React.RefObject<HTMLElement | null>,
  backdropRef?: React.RefObject<HTMLElement | null>,
) {
  useGSAP(
    () => {
      if (!open || prefersReducedMotion()) return;
      if (backdropRef?.current) {
        gsap.fromTo(
          backdropRef.current,
          { opacity: 0 },
          { opacity: 1, duration: MOTION_DUR.fast, ease: MOTION_EASE.soft, clearProps: 'opacity' },
        );
      }
      if (panelRef.current) {
        gsap.fromTo(
          panelRef.current,
          { opacity: 0, scale: 0.97, y: 10 },
          {
            opacity: 1,
            scale: 1,
            y: 0,
            duration: MOTION_DUR.fast,
            ease: MOTION_EASE.primary,
            clearProps: 'transform,opacity',
          },
        );
      }
    },
    { dependencies: [open] },
  );
}

/**
 * Smooth slide-over entrance hook for mobile/detail drawers.
 */
export function useDrawerMotion(
  open: boolean,
  panelRef: React.RefObject<HTMLElement | null>,
  backdropRef?: React.RefObject<HTMLElement | null>,
  side: 'right' | 'left' = 'right',
) {
  useGSAP(
    () => {
      if (!open || prefersReducedMotion()) return;
      if (backdropRef?.current) {
        gsap.fromTo(
          backdropRef.current,
          { opacity: 0 },
          { opacity: 1, duration: MOTION_DUR.fast, ease: MOTION_EASE.soft, clearProps: 'opacity' },
        );
      }
      if (panelRef.current) {
        const offset = side === 'right' ? 32 : -32;
        gsap.fromTo(
          panelRef.current,
          { opacity: 0, x: offset },
          {
            opacity: 1,
            x: 0,
            duration: MOTION_DUR.base,
            ease: MOTION_EASE.primary,
            clearProps: 'transform,opacity',
          },
        );
      }
    },
    { dependencies: [open, side] },
  );
}

/**
 * Subtle dropdown/popover entrance hook (fade + slight downward slide).
 */
export function usePopoverMotion(open: boolean, panelRef: React.RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      if (!open || !panelRef.current || prefersReducedMotion()) return;
      gsap.fromTo(
        panelRef.current,
        { opacity: 0, y: -6, scale: 0.985 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: MOTION_DUR.fast,
          ease: MOTION_EASE.primary,
          clearProps: 'transform,opacity',
        },
      );
    },
    { dependencies: [open] },
  );
}

/**
 * Scoped module motion hook:
 * - Animates header ([data-gsap-header]) or direct child blocks subtly on mount/tab switch.
 * - Staggers cards/rows tagged with [data-gsap-stagger].
 * - Animates progress bars tagged with [data-gsap-bar].
 * - Wires one-shot ScrollTriggers for [data-gsap-reveal] blocks.
 * Falls back cleanly to animating immediate surface-card children when no explicit data tags exist.
 */
export function useSectionMotion(
  containerRef: React.RefObject<HTMLElement | null>,
  deps: React.DependencyList = [],
  options?: {
    stagger?: number;
    animateCardsFallback?: boolean;
  },
) {
  useGSAP(
    () => {
      const root = containerRef.current;
      if (!root) return;

      const header = root.querySelectorAll<HTMLElement>('[data-gsap-header]');
      if (header.length > 0) {
        animateEntrance(header, { y: 8, duration: MOTION_DUR.base, ease: MOTION_EASE.primary });
      }

      const staggered = root.querySelectorAll<HTMLElement>('[data-gsap-stagger]');
      if (staggered.length > 0) {
        animateEntrance(staggered, {
          y: 10,
          duration: MOTION_DUR.base,
          delay: 0.04,
          stagger: options?.stagger ?? MOTION_STAGGER.normal,
          ease: MOTION_EASE.primary,
        });
      } else if (options?.animateCardsFallback !== false) {
        // Gentle automatic stagger for the first visible batch of panels inside a module
        const cards = Array.from(root.querySelectorAll<HTMLElement>('.surface-card, .life-panel'))
          .filter((el) => !el.closest('.fixed') && !el.hasAttribute('data-gsap-reveal') && !el.closest('[data-gsap-reveal]'))
          .slice(0, 8);
        if (cards.length > 0) {
          animateEntrance(cards, {
            y: 10,
            duration: MOTION_DUR.base,
            delay: 0.04,
            stagger: options?.stagger ?? MOTION_STAGGER.normal,
            ease: MOTION_EASE.primary,
          });
        }
      }

      animateProgressBars(root);
      const triggers = initScrollReveals(root);

      return () => {
        triggers.forEach((t) => t.kill());
      };
    },
    { scope: containerRef, dependencies: [...deps] },
  );
}
