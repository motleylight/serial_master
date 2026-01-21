# 多串口 UI 布局实施计划 (UI Implementation Plan)

## 目标
实现多串口管理界面，支持三种视图模式：
1. **Focus Mode (焦点模式)**: 类似当前界面，左侧列表选择端口，主区域显示详细终端和控制面板。
2. **Dashboard Mode (仪表盘模式)**: 网格显示所有活跃端口的简略信息（最后几行日志 + 状态）。
3. **Split Mode (分屏模式)**: 允许在一个界面内同时显示 2-4 个端口的完整终端。

## 变更范围

### 1. 新增组件
- `src/ui/src/components/Sidebar.tsx`: 左侧导航栏，显示端口列表、添加按钮、视图切换按钮。
- `src/ui/src/components/DashboardView.tsx`: 仪表盘视图，包含多个 `MiniTerminal` 卡片。
- `src/ui/src/components/SplitView.tsx`: 分屏容器。
- `src/ui/src/components/MiniTerminal.tsx`: 简略版终端组件（用于 Dashboard）。

### 2. 修改组件
- `src/ui/src/App.tsx`:
  - 引入 `LayoutManager` 或直接在 App 中根据 `store.layoutMode` 渲染不同视图。
  - 移除硬编码的单视图逻辑。
- `src/ui/src/components/Terminal/TerminalContainer.tsx`: 优化以支持在较小容器中渲染（响应式调整）。

### 3. State Store (`serialStore.ts`)
- 确保 `ports` 列表能正确驱动 UI。
- 添加 `activePortId` 切换逻辑。
- 添加 `layoutMode` 切换 Action。

## 详细步骤

### 步骤 1: 侧边栏与视图切换
- 创建 `Sidebar` 组件。
- 在 `App.tsx` 中引入 `Sidebar`，实现与 `useSerialStore` 的联动。
- 支持 "Focus", "Dashboard", "Split" 模式切换。

### 步骤 2: Dashboard 视图
- 创建 `DashboardView`。
- 遍历 `ports`，渲染 `MiniTerminal`。
- `MiniTerminal` 显示：端口名、状态 (Connected/Disconnected)、最后 5 行日志。
- 点击 `MiniTerminal` -> 切换到 `Focus` 模式并选中该端口。

### 步骤 3: 完善 Focus 视图 (多端口切换)
- 点击 Sidebar 中的端口项，切换 `activePortId`。
- `App.tsx` 的主区域（`TerminalContainer` + `ControlPanel`）应当响应 `activePortId` 的变化（已完成：支持通过 ControlPanel 下拉框切换 activePortId，且支持配置热重载）。

### 步骤 4: 对接 "添加端口" 功能
- 在 Sidebar 添加 "+" 按钮。
- 点击弹出 `ConnectionDialog` (或者复用 `ControlPanel` 的连接部分作为弹窗？)。
- *决策*: 暂时复用逻辑：Sidebar 只有一个 "New Port" 占位，点击后可能创建一个 "未配置" 的 PortState，或者弹窗让用户选择配置。
- *简化方案*: Sidebar 顶部有一个 "Connection Manager" 按钮，点击打开模态框选择串口连接。连接成功后添加到 Store。

## 验证计划
- 启动应用，默认为 Focus 模式（兼容旧行为）。
- 点击 Sidebar 切换到 Dashboard，应看到空网格或当前端口卡片。
- 连接多个模拟端口（Mock Mode），确认 Sidebar 列表更新。
- 在 Dashboard 点击卡片切回 Focus。
