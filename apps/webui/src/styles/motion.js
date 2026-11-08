/*
[INPUT]  ：None
[OUTPUT] ：Framer Motion variants & spring configs
[POS]    ：Design System / Animation Tokens
[DECISION]：统一管理动效参数，确保 App 内物理手感一致。
*/

export const SPRING_STANDARD = {
  type: "tween",
  duration: 0.2,
  ease: "easeOut",
};
export const SPRING_STIFF = { type: "spring", stiffness: 500, damping: 25 };
export const SPRING_SOFT = { type: "spring", stiffness: 120, damping: 20 };
export const MOTION_DURATION_FAST = 0.15;
export const MOTION_DURATION_STANDARD = 0.2;
export const MOTION_EASE = "easeOut";

export const CHART_ANIMATION_DURATION = 280;
export const CHART_ANIMATION_EASING = "ease-out";

// Page switch: pages are absolutely positioned and overlap, so the old page
// fades out quickly (opacity only) while the new one slides in. No mode="wait"
// round-trip, which used to add ~400ms to every sidebar click.
export const PAGE_VARIANTS = {
  initial: { opacity: 0, x: 12 },
  animate: {
    opacity: 1,
    x: 0,
    transition: { type: "tween", duration: 0.2, ease: [0.22, 1, 0.36, 1] },
  },
  exit: {
    opacity: 0,
    transition: { type: "tween", duration: 0.1, ease: "easeIn" },
  },
};

export const MODAL_OVERLAY = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
};

export const MODAL_CONTENT = {
  initial: { opacity: 0, scale: 0.95, y: 10 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.95, y: 10 },
};
