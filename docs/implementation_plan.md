# Implementation Plan - Motion System Integration

> **Goal**: Integrate `framer-motion` to implement "Apple-style" fluid interactions (Spring Physics, Backdrop Blur) as defined in PRD v4.2 and Spec.

## User Review Required
> [!IMPORTANT]
> This change introduces a new runtime dependency (`framer-motion`) to the bundle.
> The layout transition will use `AnimatePresence`, which might slightly delay unmounting of components.

## Proposed Changes

### apps/webui

#### [NEW] [motion.js](file:///d:/00_Formula/03_Coding/20260110_Seedo_v2/apps/webui/src/styles/motion.js)
- Define shared spring constants:
  - `SPRING_STANDARD`: { type: "spring", stiffness: 300, damping: 30 }
  - `SPRING_STIFF`: { type: "spring", stiffness: 500, damping: 25 }
  - `SPRING_SOFT`: { type: "spring", stiffness: 120, damping: 20 }
- Export common variants for FadeIn, ScaleUp, SlidePan.

#### [NEW] [AnimateLayout.jsx](file:///d:/00_Formula/03_Coding/20260110_Seedo_v2/apps/webui/src/components/AnimateLayout.jsx)
- A wrapper component using `motion.div`.
- Handles page transition aesthetics (Exit -> Enter).
- Uses `mode="wait"` to ensure clean DOM switches.

#### [MODIFY] [App.jsx](file:///d:/00_Formula/03_Coding/20260110_Seedo_v2/apps/webui/src/App.jsx)
- Wrap the main content area with `<AnimatePresence mode='wait'>`.
- Replace the existing conditional rendering `div` with `<AnimateLayout key={activeTab}>`.

#### [MODIFY] [Modal.jsx](file:///d:/00_Formula/03_Coding/20260110_Seedo_v2/apps/webui/src/components/ui/Modal.jsx)
- *Note: If this file doesn't exist, created it.*
- Implement `motion.div` overlay with `backdrop-filter: blur(8px)`.
- Implement content container with scale-up spring animation.

## Verification Plan

### Automated Tests
- `npm run dev:web` to ensure no compile errors.
- Verify browser console is free of `framer-motion` ref errors.

### Manual Verification
1. **Route Transition**: Switch between Dashboard and Statistics.
   - [ ] Expect: Old page slides out/fades out, New page slides in.
   - [ ] Expect: No layout thrashing or white flashes.
2. **Modal Interaction**: Trigger a modal (e.g., if Category Manager uses one, or create a demo one).
   - [ ] Expect: Background blurs smoothly.
   - [ ] Expect: Modal "springs" into view (not linear slide).
