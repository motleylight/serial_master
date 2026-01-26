# CLAUDE_CN.md

此文件为 Claude Code (claude.ai/code) 提供在此代码库中工作的指导。

## 项目概述

SerialUtil (SerialMaster是曾用名，已弃用) 是一个现代化的跨平台串口调试工具，采用以下技术栈构建：
- **后端**: Rust + Tauri 2.9.5 + serialport-rs + Tokio
- **前端**: React 19 + TypeScript + Tailwind CSS + Shadcn UI
- **平台**: Windows（主要）、macOS、Linux

主要功能：
1. **端口共享**: 使用 com0com 虚拟串口驱动（Windows）实现多个应用程序共享单个物理串口
2. **外部管道钩子**: 支持 Unix 风格的管道集成，可与外部脚本（Python、Node.js 等）进行数据处理
3. **现代化 UI**: 高性能虚拟化日志渲染，支持深色/浅色主题
4. **YAML 配置**: 所有设置以 YAML 格式存储，便于版本控制

## 开发命令

### 前端开发
```bash
cd src/ui
npm install          # 安装依赖
npm run dev          # 启动 Vite 开发服务器（http://localhost:5173）
npm run build        # 构建前端生产版本
npm run lint         # 运行 ESLint
```

### 后端开发
```bash
# 从根目录运行：
npx tauri dev        # 启动 Tauri 开发模式（需要前端开发服务器）

# 替代方案：直接运行 Rust 后端
cd src/tauri
cargo run            # 构建并运行 Rust 后端

# 使用 PowerShell 脚本（将 CARGO_TARGET_DIR 设置为临时目录）
./safe_run.ps1       # 仅限 Windows
```

### 构建发布版本
```bash
npx tauri build      # 为所有平台构建生产版本
```

### 测试
```bash
cargo test           # 运行 Rust 测试（从根目录运行）

# 测试要求：
# - 虚拟 COM 端口（COM8、COM9）用于回环测试
# - com0com 驱动已安装用于虚拟端口测试
# - 部分测试需要管理员权限进行 com0com 操作
```

## 架构

### 代码结构
```
src/
├── core/           # Rust 核心库（串口管理器、com0com 管理器、端口共享）
├── tauri/          # Tauri 应用后端
└── ui/             # React 前端应用
    ├── src/
    │   ├── components/     # React 组件
    │   ├── store/          # Zustand 状态管理
    │   ├── services/       # IPC 和其他服务
    │   └── types/          # TypeScript 类型定义
```

### IPC 通信
- **前端 → 后端**: Tauri `invoke()` 命令，在 `src/tauri/src/lib.rs` 中定义
- **后端 → 前端**: Tauri `emit()` 事件（serial-data 等）
- **数据序列化**: 需要将 Rust `Vec<u8>` 转换为 JavaScript `Uint8Array`
- **IPC 服务**: `src/ui/src/services/ipc.ts` 处理类型安全的通信

### 状态管理
- **前端**: Zustand 存储 (`src/ui/src/store/`)
- **后端**: Mutex 保护的串口实例，位于 `SerialAppState`
- **异步操作**: Tokio 运行时处理异步串口操作

## 关键实现模式

### 端口共享（Windows）
- 使用 com0com 虚拟串口驱动
- 由 `src/core/com0com_manager.rs` 中的 `Com0comManager` 管理
- 创建虚拟端口对进行数据分发
- 需要管理员权限进行驱动操作

### 外部脚本钩子
- 通过 stdio 实现 Unix 风格的管道集成
- 脚本可以用任何语言编写（Python、Node.js 等）
- 两种钩子类型：Tx Hook（发送前）、Rx Hook（接收后）
- 使用 Tokio 进行异步流处理

### 日志渲染
- 虚拟化渲染处理高容量数据
- 使用 `react-window` 实现高效列表渲染
- 可配置限制的循环缓冲区策略
- 多种视图模式：ASCII、HEX、格式化

## 配置

### 构建配置
- **Rust**: Cargo 工作区，包含独立的 core 和 tauri crate
- **发布构建**: 启用 LTO，codegen-units=1，strip=true
- **前端**: Vite + TypeScript + React 19

### 应用配置
- **设置**: 以 YAML 格式存储在用户数据目录
- **命令**: 基于 YAML 的命令存储和管理
- **自动保存**: 窗口布局和 UI 状态自动持久化

## 测试策略

### 集成测试
- 位于 `tests/` 目录
- 串口回环测试需要虚拟 COM 端口（COM8、COM9）
- 虚拟端口测试需要 com0com 驱动
- Python 验证脚本位于 `tests/scripts/`

### 测试命令
```bash
cargo test                           # 运行所有 Rust 测试
cargo test --test serial_loopback    # 运行特定测试
```

## 开发注意事项

### Windows 特定功能
- 端口共享需要安装 com0com 驱动
- 注册表访问用于 com0com 配置
- Windows API 调用用于驱动管理

### 跨平台考虑
- 核心串口功能在所有平台上工作
- 端口共享是 Windows 独有功能
- UI 组件使用平台无关的 Shadcn UI

### 性能优化
- 发布构建高度优化（LTO、最小二进制大小）
- 前端使用虚拟化渲染处理大型数据集
- 使用 Tokio 进行非阻塞异步 I/O 操作

## 常见开发任务

### 添加新的 IPC 命令
1. 在 `src/tauri/src/lib.rs` 中添加命令处理程序
2. 在 `src/ui/src/services/ipc.ts` 中定义 TypeScript 接口
3. 在 `SerialService` 类中添加前端服务方法
4. 如果需要，更新 Zustand 存储

### 创建新的 UI 组件
1. 放置在 `src/ui/src/components/`
2. 使用 Shadcn UI 组件作为基础
3. 遵循现有的状态管理模式
4. 如果适用，添加到 storybook

### 修改串口核心
1. 更新 `src/core/serial_manager.rs` 处理串口操作
2. 更新 `src/core/com0com_manager.rs` 处理端口共享
3. 确保异步操作使用 Tokio 运行时
4. 在 `tests/` 目录中添加测试

## 故障排除

### 常见问题
- **找不到端口**: 确保测试用的虚拟端口（COM8、COM9）存在
- **需要管理员权限**: 某些 com0com 操作需要提升权限
- **构建错误**: 清理 `target/` 目录或使用 `safe_run.ps1`
- **前端无法连接**: 确保同时运行 `npm run dev` 和 `npx tauri dev`

### 调试
- 使用 `env_logger` 进行 Rust 后端日志记录
- 使用浏览器 DevTools 进行前端调试
- 使用 Tauri DevTools 检查 IPC 通信