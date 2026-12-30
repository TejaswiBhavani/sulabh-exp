import { createContext, use, useEffect, useState, type ReactNode } from 'react'

/** The English sentence is the key. A file in locales/ gives its translation. */
type Words = Record<string, string>

export const LANGUAGES = { en: 'English', hi: 'हिन्दी', bn: 'বাংলা', mr: 'मराठी', ta: 'தமிழ்', te: 'తెలుగు', kn: 'ಕನ್ನಡ' }
export const IN_ENGLISH = { en: 'English', hi: 'Hindi', bn: 'Bengali', mr: 'Marathi', ta: 'Tamil', te: 'Telugu', kn: 'Kannada' }
export type Lang = keyof typeof LANGUAGES

const files = import.meta.glob<Words>('./locales/*.json', { import: 'default' })
const known = (s: string | null | undefined): s is Lang => !!s && s in LANGUAGES

export function firstLang(): Lang {
  let saved: string | null = null
  try { saved = localStorage.getItem('sulabh_language') } catch { /* storage is off */ }
  return known(saved) ? saved : navigator.languages.map((l) => l.slice(0, 2)).find(known) ?? 'en'
}

export const load = async (lang: Lang): Promise<Words> => (lang === 'en' ? {} : files[`./locales/${lang}.json`]!())

/** Marks a sentence that is translated later, so scripts/words.mjs can find it. */
export const k = (sentence: string) => sentence

function tools(lang: Lang, words: Words) {
  const locale = lang === 'en' ? 'en-US' : lang + '-IN-u-nu-latn'
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' })
  const long = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' })
  const time = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  const short = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })
  const month = new Intl.DateTimeFormat(locale, { month: 'short', year: '2-digit' })
  const ago = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  const number = new Intl.NumberFormat(lang + '-IN-u-nu-latn', { maximumFractionDigits: 1 })
  return {
    lang,
    t: (sentence: string, vars: Record<string, string | number> = {}) => (words[sentence] ?? sentence).replace(/\{(\w+)\}/g, (_, v: string) => String(vars[v] ?? '')),
    day: (iso: string) => day.format(new Date(iso)),
    long: (iso: string) => long.format(new Date(iso)),
    time: (iso: string) => time.format(new Date(iso)),
    short: (at: Date) => short.format(at),
    month: (ym: string) => month.format(new Date(ym + '-15')),
    ago: (iso: string) => {
      const m = Math.round((new Date(iso).getTime() - Date.now()) / 60_000)
      return Math.abs(m) < 60 ? ago.format(m, 'minute') : Math.abs(m) < 1440 ? ago.format(Math.round(m / 60), 'hour') : ago.format(Math.round(m / 1440), 'day')
    },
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
