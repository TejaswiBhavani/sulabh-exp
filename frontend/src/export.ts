import type { Line } from './api'
import { useLang } from './i18n'
import { CATEGORY, PRIORITY, STATUS } from './labels'

export type Cell = string | number
export type Table = { title: string; columns: string[]; rows: Cell[][] }

const days = (a: string, b: string) => Math.round(((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000) * 10) / 10
export const took = (l: Line) => (l.resolvedAt ? days(l.createdAt, l.resolvedAt) : undefined)

/** The complaints as rows for a file */
export function useLines() {
  const { t, day } = useLang()
  return (title: string, lines: Line[]): Table => ({
    title, columns: [t('Complaint ID'), t('Subject'), t('Category'), t('Priority'), t('Status'), t('Submitted'), t('Department'), t('Resolution Time (days)')],
    rows: lines.map((l) => [l.code, l.subject, t(CATEGORY[l.category]), t(PRIORITY[l.priority]), t(STATUS[l.status]), day(l.createdAt), t(CATEGORY[l.department]), took(l) ?? '']),
  })
}

const today = () => new Date().toISOString().slice(0, 10)
export const fileName = (title: string, end: string) => `${title.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-')}-${today()}.${end}`

function save(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

export function toCsv({ title, columns, rows }: Table) {
  // A leading apostrophe stops spreadsheets from running text as a formula
  const cell = (v: Cell) => { const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : String(v); return '"' + s.replaceAll('"', '""') + '"' }
  save(new Blob(['\ufeff' + [columns, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), fileName(title, 'csv'))
}

export async function toExcel({ title, columns, rows }: Table, made: string) {
  const write = (await import('write-excel-file/browser')).default
  const data = [[{ value: title, fontWeight: 'bold' as const, fontSize: 14 }], [{ value: made }], [], columns.map((value) => ({ value, fontWeight: 'bold' as const, textColor: '#ffffff', backgroundColor: '#ea580c' })), ...rows.map((r) => r.map((value) => ({ value, type: typeof value === 'number' ? Number : String })))]
  const blob = await write(data as never, { columns: columns.map((c, i) => ({ width: Math.min(50, Math.max(c.length, ...rows.slice(0, 200).map((r) => String(r[i] ?? '').length)) + 3) })) }).toBlob()
  save(blob, fileName(title, 'xlsx'))
}

/** Draws A4 pages in the browser and puts them into a PDF, because PDF fonts of their own do not contain the Indian scripts. */
export async function toPdf({ title, columns, rows }: Table, made: string, chart?: HTMLElement | null) {
  const [{ jsPDF }, { default: draw }] = await Promise.all([import('jspdf'), import('html2canvas')])
  const el = (tag: string, css: string, text = '') => { const e = document.createElement(tag); e.style.cssText = css; e.textContent = text; return e }
  const shot = chart && (await draw(chart, { backgroundColor: '#ffffff', scale: 1.5 }))
  const pdf = new jsPDF({ unit: 'px', format: [794, 1123], hotfixes: ['px_scaling'], compress: true })
  const W = 794, H = 1123, LAST = H - 60
  const page = el('div', `position:fixed;left:-9999px;top:0;width:${W}px;height:${H}px;box-sizing:border-box;padding:40px;background:#fff;color:#111827;font:12px/1.4 ${getComputedStyle(document.body).fontFamily}`)
  document.body.append(page)
  let at = 0, n = 0
  try {
    do {
      page.replaceChildren()
      if (!n) {
        page.append(el('div', 'font-size:20px;font-weight:700;color:#ea580c', 'SULABH'), el('div', 'font-size:17px;font-weight:600;margin-top:4px', title), el('div', 'color:#6b7280;margin:2px 0 16px', made))
        if (shot) { const img = el('img', `display:block;margin:0 auto 16px;max-width:714px;max-height:380px`) as HTMLImageElement; img.src = shot.toDataURL(); await img.decode(); page.append(img) }
      }
      const table = el('table', 'width:100%;border-collapse:collapse;font-size:11px'), head = el('tr', '')
      for (const c of columns) head.append(el('th', 'background:#ea580c;color:#fff;text-align:left;padding:2px 6px 10px', c))
      table.append(head)
      page.append(table)
      const first = at
      for (; at < rows.length; at++) {
        const tr = el('tr', at % 2 ? 'background:#f8fafc' : '')
        for (const c of rows[at]!) tr.append(el('td', 'padding:1px 6px 9px;border-bottom:1px solid #e5e7eb;overflow-wrap:anywhere;vertical-align:top', String(c)))
        table.append(tr)
        if (at > first && tr.getBoundingClientRect().bottom - page.getBoundingClientRect().top > LAST) { tr.remove(); break }
      }
      page.append(el('div', 'position:absolute;bottom:24px;left:40px;color:#6b7280;font-size:10px', `SULABH · ${++n}`))
      const canvas = await draw(page, { scale: 1.6, backgroundColor: '#ffffff' })
      if (n > 1) pdf.addPage()
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, W, H)
    } while (at < rows.length)
  } finally { page.remove() }
  pdf.save(fileName(title, 'pdf'))
}
