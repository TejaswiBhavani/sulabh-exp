import { AlertCircle, File as Any, FileText, Image, Mic, MicOff, Upload, Video, Volume2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLang } from './i18n'

const TYPES = /\.(jpe?g|png|webp|gif|heic|avif|bmp|pdf|docx?|mp4|mov|webm)$/i
const IMAGES = /\.(jpe?g|png|webp|gif|heic|avif|bmp)$/i
export const fileIcon = (type: string) => (type.startsWith('image/') ? Image : type.startsWith('video/') ? Video : /pdf|word|document/.test(type) ? FileText : Any)
const size = (n: number) => (n < 1024 ? n + ' B' : n < 1_048_576 ? Math.round(n / 1024) + ' KB' : (n / 1_048_576).toFixed(1) + ' MB')

/** Files are chosen here and sent together with the form. */
export function FilePicker({ files, onFiles, max, images, busy }: { files: File[]; onFiles: (f: File[]) => void; max: number; images?: boolean; busy?: boolean }) {
  const { t } = useLang()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const full = files.length >= max
  const add = (list: FileList | null) => {
    const found: string[] = [], good = [...files]
    for (const f of list ?? []) {
      if (!(images ? IMAGES : TYPES).test(f.name)) found.push(`${f.name}: ${t('This type of file is not supported.')}`)
      // Photos are made smaller before they are sent
      else if (f.size > (IMAGES.test(f.name) ? 25 : 5) * 1_048_576) found.push(`${f.name}: ${t('This file is too large.')}`)
      else if (good.length >= max) found.push(t('Maximum files reached ({n})', { n: max }))
      else good.push(f)
    }
    setErrors([...new Set(found)])
    onFiles(good)
    if (input.current) input.current.value = ''
  }
  return (
    <div className="space-y-4">
      <button type="button" disabled={full || busy} onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files) }}
        className={`block w-full border-2 border-dashed rounded-lg p-6 text-center transition-colors duration-200 ${over ? 'border-primary-500 bg-primary-50' : full ? 'border-gray-200 bg-gray-50 cursor-not-allowed' : 'border-gray-300 hover:border-primary-400 hover:bg-gray-50'}`}>
        <span className="block space-y-2">
          <Upload className={`w-8 h-8 mx-auto ${busy ? 'text-primary-500 animate-bounce' : 'text-gray-400'}`} />
          <span className="block text-sm text-gray-600">{busy ? t('Uploading files...') : full ? t('Maximum files reached ({n})', { n: max }) : over ? t('Drop the files here...') : t('Drag & drop files here, or click to select')}</span>
          {!full && <><span className="block text-xs text-gray-500">{t('Max {n} files, up to {size} each', { n: max, size: '5 MB' })}</span><span className="block text-xs text-gray-500">{t('Supported:')} {images ? 'JPG, PNG, WebP' : 'JPG, PNG, WebP, PDF, DOC, DOCX, MP4, WebM'}</span></>}
        </span>
      </button>
      <input ref={input} type="file" multiple hidden accept={images ? 'image/*' : 'image/*,.pdf,.doc,.docx,.mp4,.mov,.webm'} onChange={(e) => add(e.target.files)} />
      {errors.map((e) => <div key={e} role="alert" className="flex items-center space-x-2 text-sm text-error-600 bg-error-50 p-2 rounded"><AlertCircle className="w-4 h-4 flex-shrink-0" /><span className="min-w-0 break-words">{e}</span></div>)}
      {files.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium text-gray-700">{t('Selected Files ({n})', { n: files.length })}</h4>
          {files.map((f, i) => {
            const Icon = fileIcon(f.type)
            return (
              <div key={f.name + i} className="flex items-center justify-between bg-gray-50 p-3 rounded-lg">
                <div className="flex items-center space-x-3 min-w-0"><Icon className="w-5 h-5 text-gray-500 flex-shrink-0" /><div className="min-w-0"><p className="text-sm font-medium text-gray-900 truncate">{f.name}</p><p className="text-xs text-gray-500">{size(f.size)}</p></div></div>
                <button type="button" onClick={() => onFiles(files.filter((_, x) => x !== i))} className="text-error-600 hover:text-error-700 p-1" title={t('Remove file')} aria-label={`${t('Remove file')}: ${f.name}`}><X className="w-4 h-4" /></button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null
}

/** Speech becomes text in the language chosen for the site. */
export function VoiceInput({ onText }: { onText: (text: string) => void }) {
  const { t, lang } = useLang()
  const [on, setOn] = useState<Recognition | null>(null)
  const [heard, setHeard] = useState('')
  const [error, setError] = useState('')
  const send = useRef(onText)
  useEffect(() => { send.current = onText })
  useEffect(() => () => on?.stop(), [on])
  const w = window as unknown as Record<string, new () => Recognition>
  const Recogniser = w.SpeechRecognition ?? w.webkitSpeechRecognition
  if (!Recogniser) return (
    <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg flex items-center space-x-2 text-gray-600"><AlertCircle className="w-5 h-5 flex-shrink-0" /><span className="text-sm">{t('Voice input is not supported in your browser. Please use Chrome or Edge for voice features.')}</span></div>
  )
  const listen = () => {
    const r = new Recogniser()
    r.lang = lang + '-IN'
    r.continuous = true
    r.interimResults = true
    r.onresult = (e) => {
      let done = '', now = ''
      for (let i = e.resultIndex; i < e.results.length; i++) { const x = e.results[i]!; if (x.isFinal) done += x[0]!.transcript; else now += x[0]!.transcript }
      setHeard(done || now)
      if (done.trim()) send.current(done.trim())
    }
    r.onerror = (e) => {
      if (e.error !== 'aborted') setError(({ 'no-speech': t('No speech detected. Please try again.'), 'audio-capture': t('Microphone not accessible. Please check permissions.'), 'not-allowed': t('Microphone access denied. Please allow microphone access.'), network: t('Network error. Please check your connection.') } as Record<string, string>)[e.error] ?? t('Speech recognition error. Please try again.'))
    }
    r.onend = () => setOn(null)
    setHeard('')
    setError('')
    try { r.start(); setOn(r) } catch { setError(t('Speech recognition error. Please try again.')) }
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => (on ? on.stop() : listen())} className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-medium transition-all duration-200 text-white ${on ? 'bg-error-600 hover:bg-error-700 animate-pulse' : 'bg-primary-600 hover:bg-primary-700'}`}>
          {on ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}<span>{on ? t('Stop Recording') : t('Start Voice Input')}</span>
        </button>
        {on && <div role="status" className="flex items-center space-x-2 text-sm text-gray-600"><Volume2 className="w-4 h-4 animate-pulse" /><span>{t('Listening...')}</span></div>}
      </div>
      {heard && <div className="p-3 bg-primary-50 border border-primary-200 rounded-lg"><div className="text-sm text-primary-700 mb-1">{t('Transcript:')}</div><div className="text-primary-900">{heard}</div></div>}
      {error && <div role="alert" className="p-3 bg-error-50 border border-error-200 rounded-lg flex items-center space-x-2 text-error-700"><AlertCircle className="w-4 h-4 flex-shrink-0" /><span className="text-sm">{error}</span></div>}
      <div className="text-xs text-gray-500"><p>• {t('Speak clearly and at a normal pace')}</p><p>• {t("Ensure you're in a quiet environment")}</p><p>• {t('Allow microphone access when prompted')}</p></div>
    </div>
  )
}
