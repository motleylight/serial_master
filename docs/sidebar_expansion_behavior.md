# Sidebar Window Expansion Behavior

## Overview
Based on user feedback, the Command Sidebar behavior has been enhanced to provide a more dynamic and less intrusive experience.

## Changes

### 1. Window Expansion
When the Command Sidebar is opened (toggled visible):
- **Behavior**: The application window automatically increases its width by the width of the sidebar (e.g., +300px).
- **Effect**: The sidebar "pops out" or expands from the side, while preserving the width of the main content area (e.g., Terminal and Log View).
- **Closing**: When the sidebar is closed, the window width decreases by the same amount, restoring the compact view.
- **Constraint**: This behavior only applies when the window is **NOT MAXIMIZED**. If the window is maximized, the sidebar slides in normally, taking space from the main content.

### 2. Transition Animation
- **Old**: Immediate (0ms) hard cut.
- **New**: `300ms ease-in-out` transition.
- **Visual**: The sidebar slides in smoothly. Note that during window resizing, the window frame expands instantly (OS behavior), so the sidebar animation fills the newly created space smoothly.

## Implementation Details
- **File**: `src/ui/src/App.tsx`
- **Logic**: Uses `useEffect` listening to `uiConfig.sidebarVisible`.
- **API**: Uses Tauri v2 `getCurrentWindow().setSize(PhysicalSize)`.

## UX Considerations
This design mimics a "drawer" opening outside the main window bounds, which is useful for keeping the log view width constant while accessing commands.
