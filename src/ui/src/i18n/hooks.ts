import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import './config';

/**
 * 自定义国际化hook，提供常用功能
 */
export function useI18n() {
  const { t, i18n: i18nInstance } = useTranslation();

  /**
   * 切换语言
   */
  const changeLanguage = async (lng: string) => {
    try {
      await i18nInstance.changeLanguage(lng);
      localStorage.setItem('i18nextLng', lng);
      return true;
    } catch (error) {
      console.error('Failed to change language:', error);
      return false;
    }
  };

  /**
   * 获取当前语言
   */
  const currentLanguage = i18nInstance.language;

  /**
   * 获取支持的语言列表
   */
  const supportedLanguages = [
    { code: 'zh-CN', name: '中文', nativeName: '中文' },
    { code: 'en', name: 'English', nativeName: 'English' }
  ];

  /**
   * 获取当前语言的显示名称
   */
  const currentLanguageName = supportedLanguages.find(lang => lang.code === currentLanguage)?.name || 'English';

  /**
   * 初始化语言设置
   */
  useEffect(() => {
    // 检查localStorage中是否有语言设置
    const savedLang = localStorage.getItem('i18nextLng');
    if (savedLang && savedLang !== currentLanguage) {
      changeLanguage(savedLang);
    }
  }, []);

  /**
   * 带参数和命名空间的翻译函数
   */
  const translate = (key: string, options?: any): string => {
    return t(key, options) as string;
  };

  /**
   * 带命名空间的翻译函数
   */
  const translateNS = (ns: string, key: string, options?: any): string => {
    return t(`${ns}:${key}`, options) as string;
  };

  /**
   * 获取插值翻译
   */
  const interpolate = (key: string, values: Record<string, any>): string => {
    return t(key, values) as string;
  };

  return {
    t: translate,
    tNS: translateNS,
    interpolate,
    changeLanguage,
    currentLanguage,
    currentLanguageName,
    supportedLanguages,
    i18n: i18nInstance,
    isZhCN: currentLanguage === 'zh-CN',
    isEn: currentLanguage === 'en'
  };
}

/**
 * 语言切换器hook，用于语言切换组件
 */
export function useLanguageSwitcher() {
  const { changeLanguage, currentLanguage, supportedLanguages } = useI18n();
  const [isChanging, setIsChanging] = useState(false);

  const handleLanguageChange = async (languageCode: string) => {
    if (languageCode === currentLanguage || isChanging) return;

    setIsChanging(true);
    try {
      const success = await changeLanguage(languageCode);
      if (success) {
        // 语言切换成功，可以触发一些副作用
        document.documentElement.lang = languageCode;

        // 如果需要，可以重新加载某些组件
        // window.location.reload(); // 或者使用更细粒度的更新
      }
      return success;
    } catch (error) {
      console.error('Language change failed:', error);
      return false;
    } finally {
      setIsChanging(false);
    }
  };

  return {
    currentLanguage,
    supportedLanguages,
    changeLanguage: handleLanguageChange,
    isChanging
  };
}

/**
 * 格式化数字的hook（未来扩展）
 */
export function useNumberFormatter() {
  const { currentLanguage } = useI18n();

  const formatNumber = (num: number, options?: Intl.NumberFormatOptions) => {
    return new Intl.NumberFormat(currentLanguage, options).format(num);
  };

  const formatPercent = (num: number, options?: Intl.NumberFormatOptions) => {
    return new Intl.NumberFormat(currentLanguage, {
      style: 'percent',
      ...options
    }).format(num);
  };

  const formatCurrency = (num: number, currency: string, options?: Intl.NumberFormatOptions) => {
    return new Intl.NumberFormat(currentLanguage, {
      style: 'currency',
      currency,
      ...options
    }).format(num);
  };

  return {
    formatNumber,
    formatPercent,
    formatCurrency
  };
}

/**
 * 格式化日期的hook（未来扩展）
 */
export function useDateFormatter() {
  const { currentLanguage } = useI18n();

  const formatDate = (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => {
    const dateObj = typeof date === 'string' || typeof date === 'number' ? new Date(date) : date;
    return new Intl.DateTimeFormat(currentLanguage, options).format(dateObj);
  };

  const formatTime = (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => {
    const dateObj = typeof date === 'string' || typeof date === 'number' ? new Date(date) : date;
    return new Intl.DateTimeFormat(currentLanguage, {
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      ...options
    }).format(dateObj);
  };

  const formatDateTime = (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => {
    const dateObj = typeof date === 'string' || typeof date === 'number' ? new Date(date) : date;
    return new Intl.DateTimeFormat(currentLanguage, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      ...options
    }).format(dateObj);
  };

  return {
    formatDate,
    formatTime,
    formatDateTime
  };
}

/**
 * 简单的翻译hook，用于快速使用
 */
export function useT() {
  const { t } = useTranslation();
  return t;
}