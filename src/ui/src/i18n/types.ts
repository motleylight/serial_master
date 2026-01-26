export type TranslationKeys = {
  // 通用命名空间
  common: {
    loading: string;
    saving: string;
    cancel: string;
    confirm: string;
    delete: string;
    edit: string;
    save: string;
    close: string;
    search: string;
    filter: string;
    sort: string;
    refresh: string;
    more: string;
  };

  // 按钮命名空间
  buttons: {
    connect: string;
    disconnect: string;
    send: string;
    refreshPorts: string;
    addConnection: string;
    removeConnection: string;
    clearLogs: string;
    openScripting: string;
    openPortSharing: string;
    toggleSidebar: string;
    toggleDarkMode: string;
    saveSettings: string;
    resetSettings: string;
    runScript: string;
    stopScript: string;
    addCommand: string;
    editCommand: string;
    deleteCommand: string;
    duplicateCommand: string;
    moveUp: string;
    moveDown: string;
    collapse: string;
    expand: string;
    minimize: string;
    maximize: string;
    restore: string;
  };

  // 标签命名空间
  labels: {
    port: string;
    baudRate: string;
    dataBits: string;
    stopBits: string;
    parity: string;
    flowControl: string;
    timeout: string;
    lineEnding: string;
    appendMode: string;
    autoScroll: string;
    wordWrap: string;
    showTimestamps: string;
    showPortName: string;
    theme: string;
    language: string;
    fontSize: string;
    fontFamily: string;
    commandName: string;
    commandText: string;
    isHex: string;
    scriptPath: string;
    arguments: string;
    workingDirectory: string;
    enabled: string;
    disabled: string;
    connected: string;
    disconnected: string;
    sending: string;
    receiving: string;
  };

  // 工具提示命名空间
  tooltips: {
    connectButton: string;
    disconnectButton: string;
    sendButton: string;
    refreshPortsButton: string;
    clearLogsButton: string;
    openScriptingButton: string;
    openPortSharingButton: string;
    toggleSidebarButton: string;
    toggleDarkModeButton: string;
    portSelect: string;
    baudRateSelect: string;
    dataBitsSelect: string;
    stopBitsSelect: string;
    paritySelect: string;
    flowControlSelect: string;
    lineEndingSelect: string;
    appendModeToggle: string;
    autoScrollToggle: string;
    wordWrapToggle: string;
    showTimestampsToggle: string;
    showPortNameToggle: string;
    themeSelect: string;
    languageSelect: string;
    fontSizeSelect: string;
    fontFamilySelect: string;
    commandNameInput: string;
    commandTextInput: string;
    isHexToggle: string;
    scriptPathInput: string;
    argumentsInput: string;
    workingDirectoryInput: string;
    enabledToggle: string;
  };

  // 错误消息命名空间
  errors: {
    connectionFailed: string;
    disconnectionFailed: string;
    sendFailed: string;
    portNotFound: string;
    portBusy: string;
    invalidBaudRate: string;
    invalidHex: string;
    fileNotFound: string;
    fileReadError: string;
    fileWriteError: string;
    configLoadError: string;
    configSaveError: string;
    scriptExecutionError: string;
    scriptNotFound: string;
    invalidCommand: string;
    networkError: string;
    timeoutError: string;
    permissionDenied: string;
    unknownError: string;
  };

  // 对话框命名空间
  dialogs: {
    connection: {
      title: string;
      description: string;
    };
    portSharing: {
      title: string;
      description: string;
    };
    scripting: {
      title: string;
      description: string;
    };
    settings: {
      title: string;
      description: string;
    };
    confirmDelete: {
      title: string;
      message: string;
    };
    confirmReset: {
      title: string;
      message: string;
    };
    confirmClose: {
      title: string;
      message: string;
    };
  };

  // 组件特定命名空间
  components: {
    ControlPanel: Record<string, string>;
    ConnectionDialog: Record<string, string>;
    CommandManager: Record<string, string>;
    TerminalContainer: Record<string, string>;
    PortSidebar: Record<string, string>;
    DashboardView: Record<string, string>;
    SplitView: Record<string, string>;
    ScriptEditor: Record<string, string>;
    PortSharingDialog: Record<string, string>;
  };
};

// i18n命名空间类型
export type Namespace = keyof TranslationKeys;

// 默认翻译资源结构
export type Resources = {
  [lang: string]: {
    [namespace in Namespace]?: Record<string, string>;
  };
};