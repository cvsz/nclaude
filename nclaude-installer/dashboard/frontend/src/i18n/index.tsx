import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';

export type Language = 'en' | 'th';

interface I18nContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, params?: Record<string, string>) => string;
  tCommon: (key: string, params?: Record<string, string>) => string;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

let translations: Record<Language, Record<string, any>> = {
  en: {},
  th: {},
};

let currentLanguage: Language = 'en';

async function loadTranslations(lang: Language): Promise<Record<string, any>> {
  if (Object.keys(translations[lang]).length > 0) {
    return translations[lang];
  }

  try {
    const response = await fetch(`/i18n/locales/${lang}.json`);
    if (response.ok) {
      translations[lang] = await response.json();
      return translations[lang];
    }
  } catch (error) {
    console.error(`Failed to load translations for ${lang}:`, error);
  }

  return {};
}

function getNestedValue(obj: Record<string, any>, path: string): string {
  const keys = path.split('.');
  let current: any = obj;

  for (const key of keys) {
    if (current && typeof current === 'object' && key in current) {
      current = current[key];
    } else {
      return path; // Return key as fallback
    }
  }

  return typeof current === 'string' ? current : path;
}

function interpolate(template: string, params?: Record<string, string>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) => params[key] || match);
}

export function I18nProvider({ children, initialLanguage = 'en' }: { 
  children: ReactNode; 
  initialLanguage?: Language;
}) {
  const [language, setLanguageState] = useState<Language>(initialLanguage);
  const [isReady, setIsReady] = useState(false);

  const loadAndSetLanguage = useCallback(async (lang: Language) => {
    await loadTranslations(lang);
    currentLanguage = lang;
    setLanguageState(lang);
    setIsReady(true);
    
    // Persist to localStorage
    localStorage.setItem('nclaude-language', lang);
  }, []);

  // Initialize language on mount
  useEffect(() => {
    const savedLang = localStorage.getItem('nclaude-language') as Language | null;
    const initialLang = savedLang || initialLanguage;
    loadAndSetLanguage(initialLang);
  }, [initialLanguage, loadAndSetLanguage]);

  const setLanguage = useCallback(async (lang: Language) => {
    await loadAndSetLanguage(lang);
  }, [loadAndSetLanguage]);

  const t = useCallback((key: string, params?: Record<string, string>) => {
    const translation = getNestedValue(translations[currentLanguage], key);
    return interpolate(translation, params);
  }, []);

  const tCommon = useCallback((key: string, params?: Record<string, string>) => {
    return t(`common.${key}`, params);
  }, [t]);

  if (!isReady) {
    return (
      <I18nContext.Provider value={{
        language: currentLanguage,
        setLanguage: () => {},
        t: (key: string) => key,
        tCommon: (key: string) => key,
      }}>
        {children}
      </I18nContext.Provider>
    );
  }

  return (
    <I18nContext.Provider value={{ language, setLanguage, t, tCommon }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextType {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return context;
}

export function useTranslation() {
  const { t, tCommon, language, setLanguage } = useI18n();
  return { t, tCommon, language, setLanguage };
}

// Helper to get translation without hook (for non-component code)
export function translate(key: string, lang: Language = currentLanguage, params?: Record<string, string>): string {
  const translation = getNestedValue(translations[lang], key);
  return interpolate(translation, params);
}

export { currentLanguage as getCurrentLanguage };