# SerialMaster UI 国际化 (i18n) 实施计划

## 目标
将 SerialMaster 的用户界面 (UI) 本地化为简体中文 (zh-CN)，使其对中文用户更友好，同时保持代码库的整洁和类型安全。

## 既然已完成，以下是实施总结

### 1. 基础设施搭建
- [x] 创建 `src/ui/src/i18n` 目录结构。
- [x] 实现 `I18nProvider` context 和 hook (`useI18n`)。
- [x] 配置 `src/ui/src/config/i18n.ts`，默认语言设置为 `zh-CN`。
- [x] 在 `App.tsx` 中集成 `I18nContext`。

### 2. 翻译资源文件
- [x] 创建 `src/ui/src/locales/zh-CN` 目录。
- [x] 创建并完善 translation JSON 文件：
    - `common.json`: 通用词汇（如确定、取消、保存）。
    - `components/TerminalContainer.json`: 终端相关文本。
    - `components/PortSelect.json`: 端口选择下拉框文本。
    - `components/ScriptEditor.json`: 脚本编辑器文本。
    - `components/PortSharingDialog.json`: 端口共享/映射对话框文本。
    - `components/SplitView.json`: 分屏视图文本。

### 3. 组件改造
- [x] **TerminalContainer.tsx**:
    - 替换工具栏 (Toolbar) 的 tooltip 和 placeholder。
    - 替换状态栏和右键菜单文本。
    - 修复 TS 类型错误 (`as string` cast)。
- [x] **PortSelect.tsx**:
    - 替换 "Select Port"、"No ports found" 等文本。
    - 修复 TS 类型错误。
- [x] **PortSharingDialog.tsx**:
    - 替换拓扑图 (Topology) 和 "How it works" 说明文本。
    - 替换按钮和状态提示。
    - 修复 TS 类型错误。
- [x] **SearchOverlay.tsx**:
    - 替换搜索框 placeholder 和 tooltip。
- [x] **MiniTerminal.tsx**:
    - 替换 tooltip。
- [x] **SplitView.tsx**:
    - 替换空状态提示。
- [x] **ScriptEditor.tsx / CommandManager**:
    - 替换编辑器底部的说明文本（移除 `&nbsp;`，使用冒号分隔）。
    - 汉化帮助面板 (Help Overlay) 中的 API 说明和代码示例注释。
    - 汉化 "Add Command" 按钮和输入框 Placeholder。
    - 修复所有 TypeScript 类型错误（添加 `as string`）。

### 4. 验证与修复
- [x] 运行 IntelliSense/Linter 检查。
- [x] 修复因 `t()` 返回类型宽泛导致的 TypeScript 错误（添加 `as string` 断言）。
- [x] 检查遗漏的硬编码字符串。

## 后续建议
- 随着新功能的开发，持续维护 `locales/zh-CN` 下的 JSON 文件。
- 考虑添加动态语言切换功能（目前固定为 `zh-CN`）。
