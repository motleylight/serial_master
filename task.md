# Task: Release Optimization

- [x] Apply `profile.release` optimizations to `Cargo.toml` <!-- id: 0 -->
- [x] Rebuild Release (`npx @tauri-apps/cli build`) <!-- id: 1 -->
- [x] Verify Size Reduction <!-- id: 2 -->

# Task: JS-based Regex Filtering & Replacement
- [x] UI: Add Filter & Replace Inputs to `TerminalContainer` <!-- id: 3 -->
- [x] UI: Add Context Input (Lines) <!-- id: 7 -->
- [x] Logic: Implement Context Expansion & Separator Insertion <!-- id: 8 -->
- [x] Logic: Implement `useMemo` for Filter + Replace (`$1` support) <!-- id: 4 -->
- [x] Safety: Add Debounce & Error Handling <!-- id: 5 -->
- [x] Verify: Test filtering, substitution, and context <!-- id: 6 -->

# Task: Multi-Serial Support
- [/] Backend Refactoring
    - [x] Refactor `SerialManager` to support multiple ports (HashMap) <!-- id: 0 -->
    - [x] Update `SerialEvent` structure <!-- id: 1 -->
    - [x] Update `lib.rs` event loop <!-- id: 2 -->
    - [x] Update `commands.rs` to support `port_name` <!-- id: 3 -->
- [x] Frontend Worker Integration
    - [x] Create `logProcessor.ts` web worker <!-- id: 4 -->
    - [x] Update `App.tsx` to manage workers <!-- id: 5 -->
- [/] Multi-Serial UI
    - [x] Refactor State Store (Zustand) <!-- id: 6 -->
    - [x] Update `App.tsx` layout for multi-view <!-- id: 7 -->
    - [x] Create Dashboard/Focus/Split views <!-- id: 8 -->
    - [x] Implement `ConnectionDialog` for adding ports <!-- id: 10 -->

# Task: Refactor Serial Config UI
- [x] UI: Combine Data/Stop/Parity into "8N1" Popover <!-- id: 9 -->
- [x] Logic: Update display to show summary notation <!-- id: 10 -->
