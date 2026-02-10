/// <reference lib="webworker" />

export interface LogProcessorConfig {
    viewMode: 'ASCII' | 'HEX' | 'MIXED';
}

export type SerialData = Uint8Array | number[];

export interface WorkerMessage {
    type: 'DATA' | 'CONFIG' | 'CLEAR';
    payload: SerialData | Partial<LogProcessorConfig>;
    context?: { portId: string };
}

export interface WorkerResponse {
    type: 'PROCESSED_DATA';
    payload: DisplayBlock[];
    context?: { portId: string };
}

export interface DisplayBlock {
    id: string;
    rawBytes: number[]; // Original bytes for re-formatting on mode switch
    timestamp: number;
}

let currentConfig: LogProcessorConfig = { viewMode: 'ASCII' };

// Buffer for partial data per port
const partialBuffers = new Map<string, number[]>();

let currentContext: { portId: string } | undefined;

self.onmessage = (e: MessageEvent<WorkerMessage>) => {
    const { type, payload, context } = e.data;
    currentContext = context;

    switch (type) {
        case 'CONFIG':
            currentConfig = { ...currentConfig, ...(payload as Partial<LogProcessorConfig>) };
            break;
        case 'CLEAR':
            if (context?.portId) {
                partialBuffers.delete(context.portId);
            } else {
                partialBuffers.clear();
            }
            break;
        case 'DATA':
            processData(payload as SerialData, context?.portId);
            break;
    }
};

function processData(rawData: SerialData, portId?: string) {
    const data = rawData instanceof Uint8Array ? Array.from(rawData) : rawData;
    const partialKey = portId || '__default__';

    // Get existing partial buffer
    const existingPartial = partialBuffers.get(partialKey) || [];
    const fullData = [...existingPartial, ...data];

    // Find line breaks (ASCII mode) or just pass through (HEX mode)
    // For line-based splitting, we look for \n
    const lines: number[][] = [];
    let currentLine: number[] = [];

    for (let i = 0; i < fullData.length; i++) {
        const byte = fullData[i];
        currentLine.push(byte);

        // Check for newline
        if (byte === 10) { // \n
            lines.push([...currentLine]);
            currentLine = [];
        }
    }

    // Save partial line for next chunk
    partialBuffers.set(partialKey, currentLine);

    // Create display blocks from complete lines
    const blocks: DisplayBlock[] = lines.map(lineBytes => ({
        id: crypto.randomUUID(),
        rawBytes: lineBytes,
        timestamp: Date.now()
    }));

    if (blocks.length > 0) {
        self.postMessage({
            type: 'PROCESSED_DATA',
            payload: blocks,
            context: currentContext
        });
    }
}
