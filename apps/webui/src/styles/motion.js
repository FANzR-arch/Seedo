/*
[INPUT]  ：None
[OUTPUT] ：Framer Motion variants & spring configs
[POS]    ：Design System / Animation Tokens
[DECISION]：统一管理动效参数，确保 App 内物理手感一致。
*/

export const SPRING_STANDARD = { type: "tween", duration: 0.2, ease: "easeOut" };
export const SPRING_STIFF = { type: "spring", stiffness: 500, damping: 25 };
export const SPRING_SOFT = { type: "spring", stiffness: 120, damping: 20 };

export const PAGE_VARIANTS = {
    initial: { opacity: 0, x: 20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 }
};

export const MODAL_OVERLAY = {
    initial: { opacity: 0, backdropFilter: "blur(0px)" },
    animate: { opacity: 1, backdropFilter: "blur(8px)" },
    exit: { opacity: 0, backdropFilter: "blur(0px)" }
};

export const MODAL_CONTENT = {
    initial: { opacity: 0, scale: 0.95, y: 10 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.95, y: 10 }
};
