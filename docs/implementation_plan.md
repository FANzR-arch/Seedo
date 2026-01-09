# Implementation Plan - Seedo v4.0 (Performance Re-architecture)

## Goal
Migrate Seedo from a pure Node.js/Electron app to a **Hybrid Architecture** (Electron UI + Rust Sidecar) to resolve memory leaks and enable high-precision Web Tracking.

## User Review Required
> [!IMPORTANT]
> **Rust Installation**: I will attempt to install Rust via `winget` or `rustup-init.exe`. This may trigger a UAC prompt on your Windows machine which you need to approve.
> **Build Tools**: Rust requires C++ Build Tools. If they are missing, the installation might require an extra step to install Visual Studio Build Tools.

## Proposed Changes

### 1. Environment Setup
- **Install Rust**: Use `winget install Rustlang.Rustup` or download `rustup-init.exe`.
- **Verify**: Run `cargo --version` to confirm.

### 2. Rust Sidecar Implementation (`/src-native`)
#### [NEW] [Cargo.toml](file:///d:/00_Formula/03_Coding/20251231_Seedo/src-native/Cargo.toml)
- Initialize a new Rust binary project.
- Dependencies: `serde`, `serde_json` (IPC), `rusqlite` (Storage), `windows` (Win32 API).

#### [NEW] [main.rs](file:///d:/00_Formula/03_Coding/20251231_Seedo/src-native/src/main.rs)
- Implement `stdin` loop to receive commands from Electron.
- Implement `monitor` thread for window tracking.

### 3. Electron Backend Adaptation
#### [MODIFY] [electron/main.js](file:///d:/00_Formula/03_Coding/20251231_Seedo/electron/main.js)
- Remove existing `tracker` logic.
- Add `child_process.spawn` to launch the compiled Rust binary.
- Implement event listeners for `stdout` (data) and `stderr` (errors).

#### [MODIFY] [package.json](file:///d:/00_Formula/03_Coding/20251231_Seedo/package.json)
- Add `build-native` script to compile Rust code.
- Update `dev` script to run `cargo build` before starting Electron.

## Verification Plan

### Automated Tests
- **Rust Unit Tests**: Run `cargo test` in `src-native` to verify JSON serialization and SQLite operations.
- **Memory Profiling**: Run the app for 10 minutes, check Task Manager to ensure `seedo-core.exe` memory usage < 20MB.

### Manual Verification
1. **Install Check**: Verify `cargo --version` returns output.
2. **Launch**: Run `npm run dev`, ensure no "Sidecar failed" errors in console.
3. **Data Check**: Perform an activity (switch window), verify it appears in Dashboard (data flowing from Rust -> Electron -> UI).
