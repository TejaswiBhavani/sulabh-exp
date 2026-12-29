import { createContext, use, useEffect, useState, type ReactNode } from 'react'
import en from './locales/en.json'

export type Key = keyof typeof en
type Words = Record<Key, string>

export const LANGUAGES = { en: 'English', hi: 'हिन्दी', bn: 'বাংলা', mr: 'मराठी', ta: 'தமிழ்', te: 'తెలుగు', kn: 'ಕನ್ನಡ' }
export type Lang = keyof typeof LANGUAGES

const files = import.meta.glob<Words>('./locales/*.json', { import: 'default' })
const known = (s: string | null | undefined): s is Lang => !!s && s in LANGUAGES

export function firstLang(): Lang {
  let saved: string | null = null
  try { saved = localStorage.getItem('sulabh_language') } catch { /* storage is off */ }
  return known(saved) ? saved : navigator.languages.map((l) => l.slice(0, 2)).find(known) ?? 'en'
}

export const load = async (lang: Lang): Promise<Words> => (lang === 'en' ? en : files[`./locales/${lang}.json`]!())

function tools(lang: Lang, words: Words) {
  const locale = lang + '-IN-u-nu-latn'
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' })
  const time = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  const month = new Intl.DateTimeFormat(locale, { month: 'short' })
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  return {
    lang,
    t: (key: Key, vars: Record<string, string | number> = {}) => words[key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? '')),
    day: (iso: string) => day.format(new Date(iso)),
    time: (iso: string) => time.format(new Date(iso)),
    month: (ym: string) => month.format(new Date(ym + '-15')),
    num: (n: number) => number.format(n),
  }
}

type Language = ReturnType<typeof tools> & { setLang: (l: Lang) => void }
const Context = createContext<Language | null>(null)

export function LanguageProvider({ first, words, children }: { first: Lang; words: Words; children: ReactNode }) {
  const [now, setNow] = useState(() => tools(first, words))
  useEffect(() => { document.documentElement.lang = now.lang }, [now])
  const setLang = async (lang: Lang) => {
    const next = await load(lang).catch(() => null)
    if (!next) return
    setNow(tools(lang, next))
    try { localStorage.setItem('sulabh_language', lang) } catch { /* storage is off */ }
  }
  return <Context value={{ ...now, setLang }}>{children}</Context>
}

export const useLang = () => use(Context)!
