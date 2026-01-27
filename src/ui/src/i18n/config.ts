import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

// 导入翻译资源
import zhCNCommon from '../locales/zh-CN/common.json';
import zhCNButtons from '../locales/zh-CN/buttons.json';
import zhCNLabels from '../locales/zh-CN/labels.json';
import zhCNTooltips from '../locales/zh-CN/tooltips.json';
import zhCNErrors from '../locales/zh-CN/errors.json';
import zhCNDialogs from '../locales/zh-CN/dialogs.json';

import enCommon from '../locales/en/common.json';
import enButtons from '../locales/en/buttons.json';
import enLabels from '../locales/en/labels.json';
import enTooltips from '../locales/en/tooltips.json';
import enErrors from '../locales/en/errors.json';
import enDialogs from '../locales/en/dialogs.json';

// 导入组件特定的翻译
import zhCNControlPanel from '../locales/zh-CN/components/ControlPanel.json';
import zhCNConnectionDialog from '../locales/zh-CN/components/ConnectionDialog.json';
import zhCNCommandManager from '../locales/zh-CN/components/CommandManager.json';
import zhCNPortSharingDialog from '../locales/zh-CN/components/PortSharingDialog.json';
import zhCNDashboardView from '../locales/zh-CN/components/DashboardView.json';
import zhCNPortSidebar from '../locales/zh-CN/components/PortSidebar.json';
import zhCNScriptEditor from '../locales/zh-CN/components/ScriptEditor.json';
import zhCNInputArea from '../locales/zh-CN/components/InputArea.json';
import zhCNPortSharingToggle from '../locales/zh-CN/components/PortSharingToggle.json';
import zhCNCommandInput from '../locales/zh-CN/components/CommandInput.json';
import zhCNCommandEditor from '../locales/zh-CN/components/CommandEditor.json';
import zhCNTerminalContainer from '../locales/zh-CN/components/TerminalContainer.json';
import zhCNCommandGrid from '../locales/zh-CN/components/CommandGrid.json';
import zhCNSplitView from '../locales/zh-CN/components/SplitView.json';
import zhCNMiniTerminal from '../locales/zh-CN/components/MiniTerminal.json';
import zhCNCommandMini from '../locales/zh-CN/components/CommandMini.json';
import zhCNHighlightManager from '../locales/zh-CN/components/HighlightManager.json';

import enControlPanel from '../locales/en/components/ControlPanel.json';
import enConnectionDialog from '../locales/en/components/ConnectionDialog.json';
import enCommandManager from '../locales/en/components/CommandManager.json';
import enPortSharingDialog from '../locales/en/components/PortSharingDialog.json';
import enDashboardView from '../locales/en/components/DashboardView.json';
import enPortSidebar from '../locales/en/components/PortSidebar.json';
import enScriptEditor from '../locales/en/components/ScriptEditor.json';
import enInputArea from '../locales/en/components/InputArea.json';
import enPortSharingToggle from '../locales/en/components/PortSharingToggle.json';
import enCommandInput from '../locales/en/components/CommandInput.json';
import enCommandEditor from '../locales/en/components/CommandEditor.json';
import enTerminalContainer from '../locales/en/components/TerminalContainer.json';
import enCommandGrid from '../locales/en/components/CommandGrid.json';
import enSplitView from '../locales/en/components/SplitView.json';
import enMiniTerminal from '../locales/en/components/MiniTerminal.json';
import enCommandMini from '../locales/en/components/CommandMini.json';
import enHighlightManager from '../locales/en/components/HighlightManager.json';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      'zh-CN': {
        common: zhCNCommon,
        buttons: zhCNButtons,
        labels: zhCNLabels,
        tooltips: zhCNTooltips,
        errors: zhCNErrors,
        dialogs: zhCNDialogs,
        components: {
          ControlPanel: zhCNControlPanel,
          ConnectionDialog: zhCNConnectionDialog,
          CommandManager: zhCNCommandManager,
          PortSharingDialog: zhCNPortSharingDialog,
          DashboardView: zhCNDashboardView,
          PortSidebar: zhCNPortSidebar,
          ScriptEditor: zhCNScriptEditor,
          InputArea: zhCNInputArea,
          PortSharingToggle: zhCNPortSharingToggle,
          CommandInput: zhCNCommandInput,
          CommandEditor: zhCNCommandEditor,
          TerminalContainer: zhCNTerminalContainer,
          CommandGrid: zhCNCommandGrid,
          SplitView: zhCNSplitView,
          MiniTerminal: zhCNMiniTerminal,
          CommandMini: zhCNCommandMini,
          HighlightManager: zhCNHighlightManager,
        }
      },
      en: {
        common: enCommon,
        buttons: enButtons,
        labels: enLabels,
        tooltips: enTooltips,
        errors: enErrors,
        dialogs: enDialogs,
        components: {
          ControlPanel: enControlPanel,
          ConnectionDialog: enConnectionDialog,
          CommandManager: enCommandManager,
          PortSharingDialog: enPortSharingDialog,
          DashboardView: enDashboardView,
          PortSidebar: enPortSidebar,
          ScriptEditor: enScriptEditor,
          InputArea: enInputArea,
          PortSharingToggle: enPortSharingToggle,
          CommandInput: enCommandInput,
          CommandEditor: enCommandEditor,
          TerminalContainer: enTerminalContainer,
          CommandGrid: enCommandGrid,
          SplitView: enSplitView,
          MiniTerminal: enMiniTerminal,
          CommandMini: enCommandMini,
          HighlightManager: enHighlightManager,
        }
      }
    },
    fallbackLng: 'zh-CN',
    lng: 'zh-CN', // 强制默认语言为中文
    defaultNS: 'common',
    interpolation: {
      escapeValue: false
    },
    // Simplified detection settings:
    // If LanguageDetector is used but `lng` is forced,
    // the detection order can be empty or the detection block can be removed
    // if no specific detection logic is desired beyond the forced `lng`.
    // Keeping it empty explicitly disables automatic detection by the plugin.
    detection: {
      order: [], // 禁用自动检测，完全由配置控制
      caches: []
    },
    react: {
      useSuspense: false // 避免使用Suspense，简化实现
    }
  });

export default i18n;