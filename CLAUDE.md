# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

SerialUtil (SerialMaster是曾用名，已弃用) is a modern cross-platform serial debugging tool built with:
- **Backend**: Rust + Tauri 2.9.5 + serialport-rs + Tokio
- **Frontend**: React 19 + TypeScript + Tailwind CSS + Shadcn UI
- **Platform**: Windows (primary), macOS, Linux

Key features:
1. **Port Sharing**: Uses com0com virtual serial port driver for Windows to enable multiple applications to share a single physical serial port
2. **External Pipeline Hooks**: Supports Unix-style pipe integration with external scripts (Python, Node.js, etc.) for data processing
3. **Modern UI**: High-performance virtualized log rendering with dark/light themes
4. **YAML Configuration**: All settings stored in YAML format for easy version control

## Development Commands

### Frontend Development
```bash
cd src/ui
npm install          # Install dependencies
npm run dev          # Start Vite dev server (http://localhost:5173)
npm run build        # Build frontend for production
npm run lint         # Run ESLint
```

### Backend Development
```bash
# From root directory:
npx tauri dev        # Start Tauri in dev mode (requires frontend dev server)

# Alternative: Run Rust backend directly
cd src/tauri
cargo run            # Build and run Rust backend

# Using PowerShell script (sets CARGO_TARGET_DIR to temp directory)
./safe_run.ps1       # Windows only
```

### Building Release Version
```bash
npx tauri build      # Build production bundle for all platforms
```

### Testing
```bash
cargo test           # Run Rust tests (from root directory)

# Test requirements:
# - Virtual COM ports (COM8, COM9) for loopback tests
# - com0com driver installed for virtual port tests
# - Some tests require admin privileges for com0com operations
```

## Architecture

### Code Structure
```
src/
├── core/           # Rust core library (serial manager, com0com manager, port sharing)
├── tauri/          # Tauri application backend
└── ui/             # React frontend application
    ├── src/
    │   ├── components/     # React components
    │   ├── store/          # Zustand state management
    │   ├── services/       # IPC and other services
    │   └── types/          # TypeScript types
```

### IPC Communication
- **Frontend → Backend**: Tauri `invoke()` commands defined in `src/tauri/src/lib.rs`
- **Backend → Frontend**: Tauri `emit()` events (serial-data, etc.)
- **Data Serialization**: Rust `Vec<u8>` → JavaScript `Uint8Array` conversion required
- **IPC Service**: `src/ui/src/services/ipc.ts` handles type-safe communication

### State Management
- **Frontend**: Zustand store (`src/ui/src/store/`)
- **Backend**: Mutex-protected serial port instances in `SerialAppState`
- **Async Operations**: Tokio runtime for async serial operations

## Key Implementation Patterns

### Port Sharing (Windows)
- Uses com0com virtual serial port driver
- Managed by `Com0comManager` in `src/core/com0com_manager.rs`
- Creates virtual port pairs for data distribution
- Requires admin privileges for driver operations

### External Script Hooks
- Unix-style pipe integration via stdio
- Scripts can be written in any language (Python, Node.js, etc.)
- Two hook types: Tx Hook (before send), Rx Hook (after receive)
- Async stream processing with Tokio

### Log Rendering
- Virtualized rendering for high-volume data
- Uses `react-window` for efficient list rendering
- Circular buffer strategy with configurable limits
- Multiple view modes: ASCII, HEX, formatted

## Configuration

### Build Configuration
- **Rust**: Cargo workspace with separate core and tauri crates
- **Release Builds**: LTO enabled, codegen-units=1, strip=true
- **Frontend**: Vite + TypeScript + React 19

### Application Configuration
- **Settings**: Stored in YAML format in user data directory
- **Commands**: YAML-based command storage and management
- **Auto-save**: Window layout and UI state automatically persisted

## Testing Strategy

### Integration Tests
- Located in `tests/` directory
- Serial loopback tests require virtual COM ports (COM8, COM9)
- Virtual port tests require com0com driver
- Python scripts for verification in `tests/scripts/`

### Test Commands
```bash
cargo test                           # Run all Rust tests
cargo test --test serial_loopback    # Run specific test
```

## Development Notes

### Windows-Specific Features
- Port sharing requires com0com driver installation
- Registry access for com0com configuration
- Windows API calls for driver management

### Cross-Platform Considerations
- Core serial functionality works on all platforms
- Port sharing is Windows-only feature
- UI components use platform-agnostic Shadcn UI

### Performance Optimization
- Release builds heavily optimized (LTO, minimal binary size)
- Frontend uses virtualized rendering for large datasets
- Async I/O with Tokio for non-blocking operations

## Common Development Tasks

### Adding New IPC Commands
1. Add command handler in `src/tauri/src/lib.rs`
2. Define TypeScript interface in `src/ui/src/services/ipc.ts`
3. Add frontend service method in `SerialService` class
4. Update Zustand store if needed

### Creating New UI Components
1. Place in `src/ui/src/components/`
2. Use Shadcn UI components as base
3. Follow existing patterns for state management
4. Add to storybook if applicable

### Modifying Serial Core
1. Update `src/core/serial_manager.rs` for serial operations
2. Update `src/core/com0com_manager.rs` for port sharing
3. Ensure async operations use Tokio runtime
4. Add tests in `tests/` directory

## Troubleshooting

### Common Issues
- **Port not found**: Ensure virtual ports (COM8, COM9) exist for tests
- **Admin privileges required**: Some com0com operations need elevation
- **Build errors**: Clear `target/` directory or use `safe_run.ps1`
- **Frontend not connecting**: Ensure both `npm run dev` and `npx tauri dev` are running

### Debugging
- Use `env_logger` for Rust backend logging
- Browser DevTools for frontend debugging
- Tauri DevTools for IPC inspection