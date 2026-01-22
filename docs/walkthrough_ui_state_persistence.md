# UI 状态持久化 Walkthrough

## 概述

实现了 Focus View 和 Split View 的完整 UI 状态持久化到 `config.yaml`，确保用户下次打开应用时能恢复上次的界面配置。

## 修改的文件

### 1. [useAppConfig.ts](file:///d:/SerialMaster/src/ui/src/hooks/useAppConfig.ts)

**扩展 `TerminalConfig` 接口**:

```diff
 export interface TerminalConfig {
     hexMode: boolean;
     autoScroll: boolean;
     wordWrap: boolean;
+    showControlChars: boolean;  // 控制字符(\r\n)显示
+    showMetadata: boolean;      // 时间戳/类型信息显示
+    searchMode: 'search' | 'filter';
 }
```

**新增 `SplitPaneConfig` 接口**:

```typescript
export interface SplitPaneConfig {
    portId: string | null;
    config: TerminalConfig;
}
```

**更新 `LayoutConfig`**:

```diff
 export interface LayoutConfig {
     mode: LayoutMode;
-    splitPanes: { portId: string | null }[];
+    splitPanes: SplitPaneConfig[];
 }
```

---

### 2. [TerminalContainer.tsx](file:///d:/SerialMaster/src/ui/src/components/Terminal/TerminalContainer.tsx)

**将本地状态改为配置驱动**:

- `showMetadata`: 从 `useState(true)` → `useState(config.showMetadata)`
- `showControlChars`: 从 `useState(false)` → `useState(config.showControlChars)`
- `searchMode`: 从 `useState('search')` → `useState(config.searchMode)`

**添加同步 effect 和更新回调**:

```typescript
// 同步外部配置更新
useEffect(() => {
    setShowMetadata(config.showMetadata);
}, [config.showMetadata]);

// 更新回调
const updateShowMetadata = useCallback((val: boolean) => {
    setShowMetadata(val);
    onConfigChange({ showMetadata: val });
}, [onConfigChange]);
```

---

### 3. [SplitView.tsx](file:///d:/SerialMaster/src/ui/src/components/SplitView.tsx)

**使用新的 `SplitPaneConfig` 类型**:

```diff
 interface SplitViewProps {
-    savedPanes?: { portId: string | null }[];
-    onPanesChange?: (panes: { portId: string | null }[]) => void;
+    savedPanes?: SplitPaneConfig[];
+    onPanesChange?: (panes: SplitPaneConfig[]) => void;
 }
```

**从配置恢复窗格设置**:

```diff
 initial.push({
     portId: initialPorts[i]?.portId || null,
     inputValue: '',
-    localConfig: createDefaultConfig()
+    localConfig: initialPorts[i]?.config || createDefaultConfig()
 });
```

**保存完整配置**:

```diff
 const simplified: SplitPaneConfig[] = panes.map(p => ({ 
-    portId: p.portId
+    portId: p.portId,
+    config: p.localConfig
 }));
```

---

## 验证结果

### TypeScript 编译检查

```
✓ npx tsc --noEmit 通过
```

### 持久化的状态清单

| 视图 | 状态 | 描述 |
|------|------|------|
| Focus View | `hexMode` | HEX/ASCII 显示模式 |
| Focus View | `autoScroll` | 自动滚动 |
| Focus View | `wordWrap` | 自动换行 |
| Focus View | `showControlChars` | 控制字符 (\\r\\n) 显示 |
| Focus View | `showMetadata` | 时间戳/类型信息 (Info 按钮) |
| Focus View | `searchMode` | 搜索/过滤模式 |
| Split View | `portId` | 每个窗格的串口选择 |
| Split View | `config` | 每个窗格的独立终端配置 |

---

## 手动验证步骤

1. **Focus View 测试**:
   - 切换 Info 按钮、Pilcrow 按钮、Search/Filter 模式
   - 关闭并重新打开应用
   - 验证所有设置是否恢复

2. **Split View 测试**:
   - 切换到 Split View
   - 为不同窗格选择不同的端口
   - 修改每个窗格的 hexMode、autoScroll 等设置
   - 重启应用，验证所有窗格配置恢复
