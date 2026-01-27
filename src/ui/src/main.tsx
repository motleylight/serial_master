import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './i18n/config' // 国际化配置
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AppConfigProvider } from './hooks/useAppConfig'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AppConfigProvider>
        <App />
      </AppConfigProvider>
    </ErrorBoundary>
  </StrictMode>,
)
