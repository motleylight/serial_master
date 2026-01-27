# 高亮配置状态同步修复

## 问题描述
用户反馈高亮组件中，删除或修改高亮规则后，日志窗口的高亮效果没有实时更新。
经分析发现，`useAppConfig` Hook 使用了本地 `useState` 且没有使用 Context 或全局状态管理。这导致 `HighlightManager` 组件修改配置后，虽然保存到了文件，但 `App` 组件（及其子组件 `TerminalContainer`）持有的 `config` 状态是独立的，感知不到更新。

## 解决方案
将 `useAppConfig` 重构为基于 React Context 的全局状态管理。

1. **创建 Context**: 
   - 将 `useAppConfig` 的状态逻辑移入 `AppConfigProvider`。
   - 创建 `AppConfigContext` 用于共享状态。
2. **重构 Hook**:
   - `useAppConfig` 现在通过 `useContext` 消费全局状态，确保所有组件使用同一份配置数据。
3. **全局注入**:
   - 在 `main.tsx` 中使用 `<AppConfigProvider>` 包裹 `<App>`。
4. **文件调整**:
   - 将 `useAppConfig.ts` 重命名为 `useAppConfig.tsx` 以支持 Context Provider 的 JSX 语法。
   - 修复了 `DEFAULT_CONFIG` 中 `highlights` 字段嵌套错误的结构问题。

## 验证
- 运行 `npm run build` 通过编译检查。
- 逻辑上，当 `HighlightManager` 调用 `updateHighlightConfig` 时，`AppConfigProvider` 的状态更新，触发 `App` 及 `TerminalContainer` 重渲染，从而应用最新的高亮规则。
