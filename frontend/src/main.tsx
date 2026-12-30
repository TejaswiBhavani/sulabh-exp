import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'react-hot-toast'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/inter'
import '@fontsource-variable/noto-sans-devanagari'
import '@fontsource-variable/noto-sans-bengali'
import '@fontsource-variable/noto-sans-tamil'
import '@fontsource-variable/noto-sans-telugu'
import '@fontsource-variable/noto-sans-kannada'
import './index.css'
import { ApiError } from './api'
import { App } from './App'
import { firstLang, LanguageProvider, load, type Lang } from './i18n'

const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 10_000, retry: (n, e) => n < 2 && e instanceof ApiError && (e.code === 'offline' || e.code === 'server') } },
})

let first: Lang = firstLang()
const words = await load(first).catch(() => { first = 'en'; return {} })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}><BrowserRouter><LanguageProvider first={first} words={words}><App /></LanguageProvider></BrowserRouter></QueryClientProvider>
    <Toaster
      position="top-right"
      toastOptions={{
        duration: 4000,
        style: { background: '#363636', color: '#fff' },
        success: { duration: 3000, iconTheme: { primary: '#16a34a', secondary: '#fff' } },
        error: { duration: 5000, iconTheme: { primary: '#dc2626', secondary: '#fff' } },
      }}
    />
  </StrictMode>,
)
