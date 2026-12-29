import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/anek-latin'
import '@fontsource-variable/anek-devanagari'
import '@fontsource-variable/anek-bangla'
import '@fontsource-variable/anek-tamil'
import '@fontsource-variable/anek-telugu'
import '@fontsource-variable/anek-kannada'
import './style.css'
import { ApiError } from './api'
import { App } from './App'
import { firstLang, LanguageProvider, load, type Lang } from './i18n'
import en from './locales/en.json'

const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 10_000, retry: (n, e) => n < 2 && e instanceof ApiError && (e.code === 'offline' || e.code === 'server') } },
})

let first: Lang = firstLang()
const words = await load(first).catch(() => { first = 'en'; return en })

createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={client}><BrowserRouter><LanguageProvider first={first} words={words}><App /></LanguageProvider></BrowserRouter></QueryClientProvider></StrictMode>,
)
