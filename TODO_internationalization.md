# 国际化剩余任务清单

## 已完成国际化的组件
✅ ControlPanel.tsx
✅ ConnectionDialog.tsx
✅ CommandManager.tsx
✅ PortSharingDialog.tsx
✅ DashboardView.tsx
✅ PortSidebar.tsx
✅ ScriptEditor.tsx
✅ InputArea.tsx
✅ PortSharingToggle.tsx
✅ CommandInput.tsx

## 剩余需要国际化的组件

### 1. MiniTerminal.tsx
**文件位置**: `src/ui/src/components/MiniTerminal.tsx`
**状态**: 未开始
**需要国际化的文本**:
- 工具提示: `title="Remove Port"`
- 考虑: "TX"、"SYS"、"ERR"标签（技术标签，可选）

**任务**:
- 创建翻译文件: `locales/{lang}/components/MiniTerminal.json`
- 在 `i18n/config.ts` 中添加导入和资源配置
- 在组件中添加 `useI18n` hook
- 替换硬编码文本为翻译键

### 2. CommandGrid.tsx
**文件位置**: `src/ui/src/components/CommandGrid.tsx`
**状态**: 未开始
**需要国际化的文本**:
- 工具提示:
  - `title="Drag to reorder"`
  - `title="Run Script"`
  - `title="Send"`
  - `title="Collapse"`
  - `title="Expand"`
  - `title="Delete"`
  - `title="Click to expand script"`
- 占位符:
  - `placeholder="Command Name"`
  - `placeholder="JavaScript Code..."`
  - `placeholder="Hex Data (e.g. AA 55)"`
  - `placeholder="Text Data"`
- 状态文本: `"Script Running..."`
- 按钮文本: `"Add Command"`
- 注释: `"// Empty Script"`（可能需要保留）

**任务**:
- 创建翻译文件: `locales/{lang}/components/CommandGrid.json`
- 在 `i18n/config.ts` 中添加导入和资源配置
- 在组件中添加 `useI18n` hook
- 替换所有硬编码文本为翻译键

### 3. SplitView.tsx
**文件位置**: `src/ui/src/components/SplitView.tsx`
**状态**: 未开始
**需要国际化的文本**:
- 状态文本:
  - `"Select a port below"`
  - `"Opening {pane.portId}..."`
- 工具提示:
  - `title="Show Shortcuts"`
  - `title="Hide Shortcuts"`
  - `title="Refresh Ports"`
- 选择框选项: `"--"`（可选）
- 按钮文本: `"Add"`
- 错误消息: `"Failed to get ports:"`（可能需要保留）

**任务**:
- 创建翻译文件: `locales/{lang}/components/SplitView.json`
- 在 `i18n/config.ts` 中添加导入和资源配置
- 在组件中添加 `useI18n` hook
- 替换所有硬编码文本为翻译键

### 4. CommandEditor.tsx
**文件位置**: `src/ui/src/components/CommandEditor.tsx`
**状态**: 未开始
**需要国际化的文本**:
- 帮助面板:
  - 标题: `"Commands & Scripting Guide"`
  - 章节标题: `"Message Format"`, `"JavaScript API"`, `"Script Examples"`
  - 列表项: `"# Name: Command Header"`, `"Hello: Plain Text Command"`, `"*AA BB*: Hex Command (wrapped in asterisks)"`
  - API描述: `"Use \`\`\`js blocks. No imports needed."`
  - API函数: `send(data)`, `recv(timeout)`, `recv_hex(timeout)`, `delay(ms)`, `log(msg)`, `cmd[i]`
  - 示例标题: `"1. Send & Wait (AT Command)"`, `"2. Loop Commands"`, `"3. Hex Handshake"`
- 工具提示:
  - `title="Toggle Help"`
  - `title="Run Script"`（glyph margin）
  - `title="Unsupported language: ${lang}. Only JS is supported."`
  - `title="Run Hex"`
  - `title="Send Line"`
  - `title="Unfold"`, `title="Fold"`
- 状态文本:
  - `"Running Script..."`
  - `"Stop"`
- 底部帮助文本: `"# Header &nbsp; *Hex* &nbsp; \`\`\`js Script"`
- 错误消息:
  - `"Invalid Hex Length"`
  - `"Unsupported language: ${lang}. Please use 'js' or leave empty."`

**任务**:
- 创建翻译文件: `locales/{lang}/components/CommandEditor.json`
- 在 `i18n/config.ts` 中添加导入和资源配置
- 在组件中添加 `useI18n` hook
- 替换所有硬编码文本为翻译键
- 注意：帮助面板内容较多，需要仔细组织翻译键

### 5. CommandMini.tsx
**文件位置**: `src/ui/src/components/CommandMini.tsx`
**状态**: 已添加 `useI18n` hook，但部分文本未国际化
**需要国际化的文本**:
- 工具提示:
  - `title="Restore Sidebar"`
  - `title="Switch command file (${filePath?.split(/[/\\]/).pop()})"`
  - `title="Stop Script"`
  - `title="Expand Sidebar"`
- 按钮文本: `"Stop"`
- 错误消息: `"Invalid hex string"`（可能需要保留）

**任务**:
- 创建翻译文件: `locales/{lang}/components/CommandMini.json`
- 在 `i18n/config.ts` 中添加导入和资源配置
- 替换剩余硬编码文本为翻译键

### 6. TerminalContainer.tsx
**文件位置**: `src/ui/src/components/Terminal/TerminalContainer.tsx`
**状态**: 未开始
**需要国际化的文本**:
- 工具提示:
  - `title="Clear Output"`
  - `title="Load Log"`
  - `title="Save Log"`
  - `title="Toggle Timestamp & Info & SYS messages"`
  - `title="Ctrl+F for Search mode"`
  - `title="Regex mode"`
  - `title="Plain text mode"`
  - `title="Case sensitive"`
  - `title="Case insensitive"`
  - `title="Cross-line allowed"`
  - `title="Enable cross-line"`
  - `title="Search includes type (RX/TX/SYS/ERR)"`
  - `title="Search content only"`
  - `title="Context lines"`
  - `title="Number of context lines around matches"`
  - `title="Hide Control Characters"`
  - `title="Show Control Characters (CR/LF)"`
  - `title="Word Wrap On"`
  - `title="Word Wrap Off"`
  - `title="Auto Scroll On"`
  - `title="Auto Scroll Off"`
- 占位符:
  - `placeholder="Filter (RX/TX ...)..."`
  - `placeholder="Filter regex..."`
  - `placeholder="Filter..."`
- 标签文本:
  - `"Info"`
  - `"Ctx:"`
  - `"results"`（在 `${totalMatches} results` 中）
- 按钮文本: `"Auto Scroll"`

**任务**:
- 创建翻译文件: `locales/{lang}/components/TerminalContainer.json`
- 在 `i18n/config.ts` 中添加导入和资源配置
- 在组件中添加 `useI18n` hook
- 替换所有硬编码文本为翻译键

### 7. LogEntry.tsx
**文件位置**: `src/ui/src/components/Terminal/LogEntry.tsx`
**状态**: 检查
**需要国际化的文本**:
- 分隔符: `"---"`（可能不需要国际化）
- 时间格式: 使用 `en-GB` 区域设置（可能需要保留）
- 没有明显的用户可见文本需要国际化

**任务**: 检查确认，可能不需要国际化

## i18n配置更新任务
所有新组件都需要在 `src/ui/src/i18n/config.ts` 中添加：
1. 导入语句（中英文）
2. 在 `resources` 配置中添加组件翻译资源

## 优先级建议
1. **高优先级**: CommandEditor.tsx（帮助面板内容对用户很重要）
2. **中优先级**: TerminalContainer.tsx（主要用户界面）
3. **中优先级**: CommandGrid.tsx 和 SplitView.tsx（常用功能）
4. **低优先级**: MiniTerminal.tsx 和 CommandMini.tsx（次要界面）

## 测试计划
国际化完成后需要测试：
1. 语言自动检测（英文/中文）
2. 所有组件的文本显示正确
3. 没有遗漏的硬编码文本
4. 切换语言功能正常工作

## 实施步骤模板
对于每个组件：
```bash
1. 创建翻译文件: locales/en/components/ComponentName.json 和 locales/zh-CN/components/ComponentName.json
2. 更新 i18n/config.ts 添加导入和资源配置
3. 在组件中添加 import { useI18n } from '../i18n/hooks'
4. 在组件函数中添加 const { t } = useI18n()
5. 替换硬编码文本为 t('components:ComponentName.key')
6. 测试组件显示
```

---

**最后更新**: 2026-01-25
**进度**: 10/17 组件已完成国际化