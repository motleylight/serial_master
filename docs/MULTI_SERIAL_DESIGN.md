# 多串口高性能架构设计方案

## 1. 总体目标
实现同时管理多个串口连接，并在后台保持通讯。UI端需要高性能渲染，支持多窗口/分屏显示，确保在大数据量吞吐下界面依然流畅。
核心技术选型：
- **Backend (Rust)**: 并发线程读取，统一事件分发。
- **Frontend (React)**: 多实例状态管理，Web Worker 数据处理，虚拟滚动渲染。

## 2. 后端架构改造 (Rust)
目前的 `SerialManager` 是单例模式，需要改造为管理多个串口实例的容器。

### 2.1 数据结构
`SerialManager` 将持有一个 HashMap，Key 为串口名（或唯一ID），Value 为串口上下文。

```rust
struct PortContext {
    port: Arc<Mutex<Box<dyn SerialPort>>>,
    should_run: Arc<AtomicBool>,
    // 独立的读取线程句柄（可选，用于join）
    // independent buffers or stats
}

struct SerialManager {
    // 使用 DashMap 或 Mutex<HashMap> 实现线程安全的并发访问
    ports: Arc<Mutex<HashMap<String, PortContext>>>,
    // 统一的数据发送通道，所有串口的数据都发到这里
    tx: Option<mpsc::Sender<SerialEvent>>,
}

enum SerialEvent {
    // 包含源端口名和数据
    Data { port_name: String, data: Vec<u8> },
    Error { port_name: String, error: String },
}
```

### 2.2 并发模型
- **连接 (Connect)**: 每次 `connect(port_name)` 时，创建一个新的 `PortContext`，并启动一个独立的 `thread` 进行阻塞式读取 (`port.read()`)。
- **读取 (Read Loop)**: 每个串口的读取线程独立运行，互不干扰。读取到的数据立即封装为 `SerialEvent::Data` 发送到主通道 `tx`。
- **主事件循环**: `lib.rs` 中的主循环接收 `tx` 的数据，并通过 `app_handle.emit("serial-data", payload)` 广播给前端。Payload 将包含 `{ id: "COM1", data: [...] }`。

## 3. 前端架构优化 (Frontend)
前端是性能瓶颈的关键。主线程 (UI Thread) 必须只负责渲染，将繁重的数据解析、格式化移动到 Worker 线程。

### 3.1 Web Worker 数据处理流水线
为了满足“渲染分线程”的要求，我们将采用 **Web Worker** 架构。

- **Manager Worker**: 或者为每个活跃的串口创建一个独立的 Worker (`new Worker('./serialWorker.ts')`)。
- **工作流**:
    1. **接收**: Rust 通过 IPC 发送原始字节流 (`Uint8Array`) 到主线程。
    2. **转发**: 主线程收到数据后，根据 `port_name` 直接 `postMessage` 给对应的 Worker，**不进行任何处理**。
    3. **处理 (Worker)**:
        - 解码 (TextDecoder)。
        - 换行处理 (Line splitting)。
        - Hex 格式化 (如果需要)。
        - 搜索高亮预处理。
    4. **回传**: Worker 将处理好的 "DisplayBlock" (即可以直接渲染的对象数组) 发回主线程。
    5. **渲染**: 主线程将 DisplayBlock 放入 React State (通知虚拟列表刷新)。

### 3.2 状态管理 (Zustand)
废弃单一的 `logs` 状态，改为 Map 结构：
```typescript
interface PortState {
    id: string;
    isConnected: boolean;
    config: SerialConfig;
    logs: LogEntry[]; // 或者使用更高效的 buffer
    viewMode: 'HEX' | 'ASCII';
}

const useSerialStore = create((set) => ({
    ports: {}, // Record<string, PortState>
    activePortId: string | null,
    // Actions...
}));
```

### 3.3 UI 布局 (多视图支持)
- **Dashboard 模式**: 网格显示所有连接的串口。每个网格是一个“微型终端”，只显示最后 N 行日志和简略状态。
- **Focus 模式**: 类似浏览器的标签页，主视图显示一个串口的详细内容，侧边栏显示其他串口状态。
- **Split View**: 支持将主视图拆分为 2x1 或 2x2，同时监控特定几个重要串口。

### 3.4 虚拟渲染 (Virtualization)
继续使用并优化 `react-window` 或 `virtua`。
- **自动滚动优化**: 当不在底部时，暂停 UI 渲染（buffer 继续在后台更新），仅当用户滚动到底部时才恢复渲染，避免滚动跳动。

## 4. 实施步骤

### 第一阶段：后端重构
1. 重写 `SerialManager` 支持 `HashMap`。
2. 修改 `mpsc` 通道消息结构。
3. 更新 Tauri Commands。

### 第二阶段：前端 Worker 接入
1. 创建 `src/workers/logProcessor.ts`。
2. 建立 Worker 生命周期管理。
3. 验证 Worker 数据流。

### 第三阶段：多串口 UI 开发
1. 侧边栏/标签栏组件开发。
2. 状态管理重构 (`useSerialStore`)。
3. 适配 `TerminalContainer` 为复用组件 `TerminalView`。
4. 实现多窗口/分屏布局。

### 第四阶段：性能调优
1. 压力测试。
2. 优化 Worker 批处理频率。
