import { Camera, MapPin, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, CATEGORIES, PRIORITIES, sendPhoto, shrink, useAct, type Priority } from '../api'
import { useLang } from '../i18n'
import { Button, Field, Problem, useCheck, usePage } from '../ui'

export function Report() {
  const { t } = useLang()
  const go = useNavigate()
  const { errors, check } = useCheck()
  const [f, setF] = useState({ category: '', subject: '', description: '', location: '', priority: 'medium' as Priority })
  const [spot, setSpot] = useState<{ lat: number; lng: number } | 'asking' | 'failed'>()
  const [photos, setPhotos] = useState<{ blob: Blob; url: string }[]>([])
  const [photoError, setPhotoError] = useState<Error | null>(null)
  const set = (k: keyof typeof f) => (v: string) => setF((now) => ({ ...now, [k]: v }))
  usePage(t('reportProblem'))

  const act = useAct(async () => {
    const { code } = await api<{ code: string }>('/complaints', 'POST', { ...f, ...(typeof spot === 'object' ? spot : {}) })
    let missed = false
    for (const p of photos) await sendPhoto(code, p.blob).catch(() => { missed = true })
    return { code, missed }
  }, ({ code, missed }) => go('/complaints/' + code, { state: { missed }, replace: true }))

  const send = (e: FormEvent) => {
    e.preventDefault()
    if (check({ category: [f.category, 1], subject: [f.subject, 5], description: [f.description, 20], location: [f.location, 3] })) act.mutate()
  }
  const locate = () => {
    if (!navigator.geolocation) return setSpot('failed')
    setSpot('asking')
    navigator.geolocation.getCurrentPosition((p) => setSpot({ lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) }), () => setSpot('failed'), { timeout: 15_000, enableHighAccuracy: true })
  }
  const add = async (files: File[]) => {
    setPhotoError(null)
    for (const file of files.slice(0, 3 - photos.length))
      await shrink(file).then((blob) => setPhotos((now) => [...now, { blob, url: URL.createObjectURL(blob) }]), setPhotoError)
  }
  return (
    <div className="page form wider">
      <h1>{t('reportProblem')}</h1>
      <form noValidate onSubmit={send}>
        <fieldset className="choices"><legend>{t('category')}</legend>
          {CATEGORIES.map((c) => <label key={c}><input type="radio" name="category" checked={f.category === c} onChange={() => set('category')(c)} aria-invalid={!!errors.category} />{t(c)}</label>)}
          {errors.category && !f.category && <p className="wrong">{errors.category}</p>}
        </fieldset>
        <Field label={t('subject')} hint={t('subjectHint')} max={120} speak value={f.subject} onChange={set('subject')} error={errors.subject} />
        <Field label={t('description')} hint={t('descriptionHint')} max={4000} lines={6} speak value={f.description} onChange={set('description')} error={errors.description} />
        <Field label={t('place')} hint={t('placeHint')} max={200} speak value={f.location} onChange={set('location')} error={errors.location} />
        <div className="under">
          {typeof spot === 'object'
            ? <span className="tag"><MapPin size={16} /> {t('locationAdded')} <button type="button" aria-label={t('delete')} onClick={() => setSpot(undefined)}><X size={16} /></button></span>
            : <Button busy={spot === 'asking'} onClick={locate}><MapPin size={18} /> {t('useLocation')}</Button>}
          {spot === 'failed' && <p className="wrong" role="alert">{t('locationFailed')}</p>}
        </div>
        <fieldset className="choices"><legend>{t('priority')}</legend>
          {Object.entries(PRIORITIES).map(([p, n]) => (
            <label key={p}><input type="radio" name="priority" checked={f.priority === p} onChange={() => set('priority')(p)} /><span>{t(p as Priority)}<small>{t('withinDays', { n })}</small></span></label>
          ))}
        </fieldset>
        <fieldset className="photos"><legend>{t('photos')} <small>{t('photosHint')}</small></legend>
          {photos.map((p, i) => (
            <figure key={p.url}><img src={p.url} alt="" /><button type="button" className="icon" aria-label={t('removePhoto')} onClick={() => { URL.revokeObjectURL(p.url); setPhotos(photos.filter((_, j) => j !== i)) }}><X size={18} /></button></figure>
          ))}
          {photos.length < 3 && <label className="add"><Camera /> {t('addPhoto')}<input type="file" accept="image/*" multiple onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = '' }} /></label>}
        </fieldset>
        <Problem error={photoError} />
        <Problem error={act.error} />
        <Button type="submit" kind="yellow big" busy={act.isPending}>{t('send')}</Button>
      </form>
    </div>
  )
}
