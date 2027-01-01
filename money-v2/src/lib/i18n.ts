// Interface language. English text is the key; lib/id.ts holds the Indonesian for it.
import { ID } from './id'

export type Lang = 'en' | 'id'
const KEY = 'vzm2:lang'
let L: Lang = 'en'
try { if (localStorage.getItem(KEY) === 'id') L = 'id' } catch { /* */ }
const mark = () => { try { document.documentElement.lang = L } catch { /* no page in tests */ } }
mark()
export const lang = () => L
export function setLang(l: Lang) { L = l === 'id' ? 'id' : 'en'; try { localStorage.setItem(KEY, L) } catch { /* */ } mark() }

/** Keys without an Indonesian text yet; the tests read this. */
export const missing = new Set<string>()
try { (window as any).__i18nMissing = missing } catch { /* */ }

/** tr('{0} left', 'Rp5.000') */
export function tr(s: string, ...a: (string | number | null | undefined | false)[]): string {
  let o = s
  if (L === 'id') { const v = ID[s]; if (v === undefined) missing.add(s); else o = v }
  return a.length ? o.replace(/\{(\d)\}/g, (_, i) => { const v = a[+i]; return v == null || v === false ? '' : String(v) }) : o
}
