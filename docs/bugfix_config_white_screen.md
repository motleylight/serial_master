# 修复 Config 读取白屏问题 (Update 1)

## 问题描述
用户反馈软件读取自己创建的 `config.yaml` 时会出现白屏。白屏通常意味着 React 渲染过程中发生了未捕获的错误。
即使在第一次修复后，用户报告了具体的报错信息：
`TypeError: Cannot read properties of undefined (reading 'config') at migrateSplitPanes ... useAppConfig.ts`.

这表明在 `migrateSplitPanes` 函数尝试合并默认配置 `...defaultPane.config` 时，`defaultPane` 本身是 `undefined`。

## 原因分析
1. **`defaultPane` 为 undefined**: `migrateSplitPanes` 函数接受 `defaultPanes` 数组。代码逻辑 `const defaultPane = defaultPanes[idx] || defaultPanes[0];` 试图获取默认配置。如果转入的 `defaultPanes` 为空数组，或者只包含 undefined 元素，那么 `defaultPane` 就会是 undefined。
2. 虽然代码库中有 `DEFAULT_PANES` 常量，但在调用 `migrateSplitPanes` 时，传入的是 `prev.layout.splitPanes || DEFAULT_PANES`。如果 `prev` 状态（React default state）中的 `splitPanes` 由于之前的某些原因被置为了空数组 `[]`（虽然 `DEFAULT_CONFIG` 定义了它，但 React state 可能被初始化过程干扰），或者传入的 `defaultPanes` 确实有误，就会导致 crash。

## 修复方案

### 1. 增强 `migrateSplitPanes` 的防御性
- 即使传入的 `defaultPanes` 无法提供有效的 pane，也强制回退到全局常量 `DEFAULT_PANES[0]`。
- 修改了 `defaultPane` 的获取逻辑：
  ```typescript
  const defaultPane = defaultPanes[idx] || defaultPanes[0] || DEFAULT_PANES[0];
  ```
- 即使有了 `defaultPane`，在访问 `.config` 时也使用可选链和进一步的回退，确保万无一失：
  ```typescript
  config: {
      ...(defaultPane?.config || DEFAULT_PANES[0].config),
      ...(pane.config || {})
  },
  ```

### 2. 之前的修复 (已包含)
- 全局 `ErrorBoundary` 已添加。
- `files.commands` 的空值检查已添加。
- 无效 `pane` 的检查已添加。

## 验证
- 再次检查了 `src/ui/src/hooks/useAppConfig.ts` 的修改。
- 编译检查通过（`tsc --noEmit`）。
