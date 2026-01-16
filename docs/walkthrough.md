# Walkthrough - Apple-style Motion Integration

> **Status**: Implemented & Verified (Build Pass)
> **Goal**: Enhance UI with fluid "Apple-style" physics (Springs & Blur).

## 1. Changes Implemented

### 1.1 Core Motion System
- **Dependency**: Added `framer-motion`.
- **Tokens** (`apps/webui/src/styles/motion.js`):
    - Defined `SPRING_STANDARD` (Stiffness: 300, Damping: 30) for natural movement.
    - Defined `SPRING_STIFF` (Stiffness: 500) for snappy modals.
    - Defined `MODAL_OVERLAY` with `backdrop-filter: blur(8px)`.

### 1.2 Layout Transitions
- **Component**: `AnimateLayout.jsx`.
- **Behavior**:
    - Content slides slightly (`x: 20px`) and fades in.
    - Old content fades out cleanly before new content appears (`mode="wait"`).
    - Applied to main `App.jsx` router.

### 1.3 Modals
- **Component**: `Modal.jsx`.
- **Refactor**: Replaced legacy CSS-based modals in `CategoryManager`.
- **Effect**:
    - Modals now "spring" open from center.
    - Background dulls with a smooth blur.

## 2. Verification Guide

### 2.1 Visual Check
1. **Launch App**: `npm run dev:desktop` (Restart if needed to load new dependencies).
2. **Tab Switching**:
    - Click **Dashboard** -> **Statistics**.
    - Observe the content area. It should not "jump". It should transition smoothly.
3. **Modal Interaction**:
    - Go to **Categories** (Third Tab).
    - Click **+ Add Category**.
    - Observe the background blurring and the modal popping up with a bounce.

### 2.2 Technical Verification
- Run `npm run build --workspace=seedo-webui` to confirm no type/syntax errors with the new library. (Result: **Passed**).
