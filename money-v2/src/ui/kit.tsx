import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { X, MoreHorizontal, ChevronDown, Check, Copy } from 'lucide-react'
import { copyText } from '../lib/prefs'
import { navCount } from '../lib/router'
import { Hap, tickIsLate } from '../lib/haptics'
import { tr } from '../lib/i18n'

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

// ---------- tiny global UI bus ----------
type Listener = () => void
function createBus<T>(initial: T) {
  let v = initial
  const ls = new Set<Listener>()
  return {
    get: () => v,
    set: (n: T) => { v = n; ls.forEach((l) => l()) },
    use: () => useSyncExternalStore((l) => { ls.add(l); return () => { ls.delete(l) } }, () => v),
  }
}

// ---------- Buttons ----------
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft'; size?: 'sm' | 'md' | 'lg'; icon?: React.ReactNode; block?: boolean }
export function Button({ variant = 'secondary', size = 'md', icon, block, className, children, type = 'button', onClick, ...rest }: BtnProps) {
  // Save buttons close the form they sit in. The iPhone tick comes right after the tap, so let it play before the button goes.
  const click = onClick && size === 'lg' && tickIsLate() ? (e: React.MouseEvent<HTMLButtonElement>) => { setTimeout(() => onClick(e), 0) } : onClick
  return (
    <button type={type} className={cx('btn', `btn-${variant}`, `btn-${size}`, block && 'btn-block', className)} onClick={click} {...rest}>
      {icon}{children && <span>{children}</span>}{type !== 'submit' && <Hap /> /* the label would swallow the submit */}
    </button>
  )
}
export function IconBtn({ label, children, className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} className={cx('iconbtn', className)} {...rest}>{children}</button>
}

// ---------- Motion ----------
export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const EASE = 'cubic-bezier(.32, .72, 0, 1)'

/** Counts from the old number to the new one, so a change on the card is something you see happen. */
export function useCount(n: number, ms = 500) {
  const [v, set] = useState(n)
  const from = useRef(n)
  useEffect(() => {
    const a = from.current
    if (a === n) return
    if (calm()) { from.current = n; set(n); return }
    let raf = 0
    const t0 = performance.now()
    const step = (t1: number) => {
      const k = Math.min(1, Math.max(0, (t1 - t0) / ms)), e = 1 - Math.pow(1 - k, 3)
      from.current = k === 1 ? n : Math.round(a + (n - a) * e)
      set(from.current)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [n])
  return v
}

// ---------- Sheet ----------
const typesText = (el: Element | null) => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|button|file|range|date|time)$/.test((el as HTMLInputElement).type) && !(el as HTMLInputElement).readOnly))

/** Keeps sheets above the on-screen keyboard (--kb). iOS 26 can leave its viewport shifted after the keyboard closes:
 *  what you see and what a tap hits no longer line up. So the value only counts while a text box has focus, and the page is nudged back after. */
function trackKeyboard() {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null
  if (!vv) return
  const set = () => {
    const gap = Math.round(window.innerHeight - vv.height - vv.offsetTop)
    document.documentElement.style.setProperty('--kb', (typesText(document.activeElement) && gap > 80 ? gap : 0) + 'px')
  }
  const settle = () => {
    set()
    if (!typesText(document.activeElement) && (vv.offsetTop > 0 || (lockY != null && window.scrollY))) window.scrollTo(0, lockY != null ? 0 : window.scrollY)
  }
  vv.addEventListener('resize', set); vv.addEventListener('scroll', set)
  document.addEventListener('focusin', set)
  document.addEventListener('focusout', () => { for (const ms of [30, 200, 450]) setTimeout(settle, ms) })
}

/** The page behind a sheet stays put: pinned in place, so neither a scroll nor the keyboard can move it. */
let lockY: number | null = null, lockNav = 0, openSheets = 0
function lockPage() {
  if (openSheets++) return
  lockY = window.scrollY; lockNav = navCount()
  document.body.style.top = -lockY + 'px'
  document.body.classList.add('sheet-open')
}
function unlockPage() {
  openSheets = Math.max(0, openSheets - 1)
  if (openSheets) return
  const y = navCount() === lockNav ? lockY || 0 : 0
  lockY = null
  document.body.classList.remove('sheet-open'); document.body.style.top = ''
  window.scrollTo(0, y)
}
trackKeyboard()

const wideScreen = () => window.innerWidth >= 960
/** React removes a closed sheet at once; a still copy plays the way out. */
function playOut(layer: HTMLElement, el: HTMLElement) {
  if (calm() || typeof el.animate !== 'function') return
  const g = layer.cloneNode(true) as HTMLElement
  const gs = g.firstElementChild as HTMLElement
  g.className = 'sheet-layer ghost'; g.setAttribute('aria-hidden', 'true'); g.inert = true
  gs.removeAttribute('role'); g.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'))
  const body = el.querySelector('.sheet-body')
  document.body.appendChild(g)
  if (body) gs.querySelector('.sheet-body')!.scrollTop = body.scrollTop
  const from = el.style.transform || 'none'
  gs.animate(wideScreen() ? [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }] : [{ transform: from }, { transform: 'translateY(100%)' }], { duration: wideScreen() ? 140 : 260, easing: EASE, fill: 'forwards' })
  g.animate([{ backgroundColor: getComputedStyle(layer).backgroundColor }, { backgroundColor: 'transparent' }], { duration: wideScreen() ? 140 : 260, fill: 'forwards' })
  setTimeout(() => g.remove(), wideScreen() ? 150 : 270)
}

export function Sheet({ open, onClose, title, children, footer, wide, label, guard = true }: { open: boolean; onClose: () => void; title?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean; label?: string; guard?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const prevFocus = useRef<Element | null>(null)
  const typed = useRef(false)
  const downOnBack = useRef(false)
  const asking = useRef(false)
  // A stray tap beside the form, or a swipe down, never throws away what was typed without asking.
  const leave = async (): Promise<boolean> => {
    if (!guard || !typed.current) { onClose(); return true }
    if (asking.current) return false
    asking.current = true
    const ok = (await ask({ title: tr('Discard this?'), body: tr('What you typed is not saved yet.'), confirm: tr('Discard'), cancel: tr('Keep editing'), danger: true })) === 'confirm'
    asking.current = false
    if (ok) onClose()
    return ok
  }
  useLayoutEffect(() => {
    if (!open) return
    const el = ref.current!, layer = el.parentElement!
    lockPage()
    return () => { playOut(layer, el); unlockPage() }
  }, [open])
  useEffect(() => {
    if (!open) return
    prevFocus.current = document.activeElement
    const el = ref.current
    const t = setTimeout(() => {
      if (el?.contains(document.activeElement)) return // already typing somewhere in it
      const auto = el?.querySelector<HTMLElement>('[data-autofocus]')
      ;(auto || el)?.focus({ preventScroll: true } as any)
    }, 30)
    const onKey = (e: KeyboardEvent) => {
      // Only the sheet on top reacts, even before focus has moved into it.
      const all = document.querySelectorAll('.sheet-layer:not(.ghost) > .sheet')
      if (!el || all[all.length - 1] !== el) return
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key === 'Tab') {
        const f = Array.from(el.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')).filter((x) => !x.hasAttribute('disabled') && x.tabIndex >= 0 && x.offsetParent !== null)
        if (!f.length) return
        const first = f[0], last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      clearTimeout(t)
      document.removeEventListener('keydown', onKey, true)
      const p = prevFocus.current as HTMLElement | null
      if (p && document.contains(p) && !typesText(p)) p.focus?.({ preventScroll: true } as any)
    }
  }, [open])

  // Swipe the top of the sheet down to close it.
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null)
  const dragOn = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' || wideScreen() || (e.target as Element).closest('button')) return
    drag.current = { y: e.clientY, t: performance.now(), dy: 0 }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* */ }
  }
  const dragMove = (e: React.PointerEvent) => {
    const d = drag.current, el = ref.current
    if (!d || !el) return
    d.dy = Math.max(0, e.clientY - d.y)
    el.style.transition = 'none'; el.style.animation = 'none'; el.style.transform = `translateY(${d.dy}px)`
  }
  const dragEnd = async () => {
    const d = drag.current, el = ref.current
    drag.current = null
    if (!d || !el || !d.dy) return
    const back = () => { el.style.transition = `transform .28s ${EASE}`; el.style.transform = 'none' }
    const fast = d.dy / Math.max(1, performance.now() - d.t) > 0.5
    if (d.dy > 110 || (fast && d.dy > 30)) { if (guard && typed.current) back(); await leave() } else back()
  }

  if (!open) return null
  return createPortal(
    <div className="sheet-layer" onPointerDown={(e) => { downOnBack.current = e.target === e.currentTarget }} onClick={(e) => { if (e.target === e.currentTarget && downOnBack.current) leave() }}>
      <div className={cx('sheet', wide && 'sheet-wide')} role="dialog" aria-modal="true" aria-label={label || (typeof title === 'string' ? title : tr('Dialog'))} ref={ref} tabIndex={-1}
        onInput={(e) => { if ((e.target as HTMLInputElement).type !== 'checkbox') typed.current = true }} onClickCapture={(e) => { if ((e.target as Element).closest('.keypad')) typed.current = true }}>
        <div className="sheet-top" onPointerDown={dragOn} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={dragEnd}>
          <div className="sheet-grab" aria-hidden />
          {title != null && (
            <div className="sheet-head">
              <h2 className="sheet-title">{title}</h2>
              <IconBtn label={tr('Close')} onClick={onClose}><X size={20} /></IconBtn>
            </div>
          )}
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

// ---------- Confirm dialogs (confirm()/prompt() don't run inside artifacts) ----------
interface AskOpts { title: string; body?: React.ReactNode; confirm?: string; cancel?: string; danger?: boolean; extra?: string; typeToConfirm?: string }
type AskState = (AskOpts & { resolve: (v: 'confirm' | 'extra' | null) => void }) | null
const askBus = createBus<AskState>(null)
export function ask(o: AskOpts): Promise<'confirm' | 'extra' | null> {
  return new Promise((resolve) => askBus.set({ ...o, resolve }))
}
function AskHost() {
  const a = askBus.use()
  const [typed, setTyped] = useState('')
  useEffect(() => setTyped(''), [a])
  if (!a) return null
  const done = (v: 'confirm' | 'extra' | null) => { askBus.set(null); a.resolve(v) }
  const blocked = !!a.typeToConfirm && typed.trim() !== a.typeToConfirm.trim()
  return (
    <Sheet open guard={false} onClose={() => done(null)} title={a.title} footer={
      <div className="row gap8 wrap end">
        <Button variant="ghost" onClick={() => done(null)}>{a.cancel || tr('Cancel')}</Button>
        {a.extra && <Button onClick={() => done('extra')}>{a.extra}</Button>}
        <Button variant={a.danger ? 'danger' : 'primary'} disabled={blocked} onClick={() => done('confirm')} data-autofocus={!a.typeToConfirm || undefined}>{a.confirm || tr('Continue')}</Button>
      </div>
    }>
      {a.body && <div className="muted body-text">{a.body}</div>}
      {a.typeToConfirm && (
        <label className="field">
          <span className="field-label">{tr('Write')} <b>{a.typeToConfirm}</b> {tr('to delete for good')}</span>
          <input id="typeconfirm" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} data-autofocus autoComplete="off" />
        </label>
      )}
    </Sheet>
  )
}

// ---------- Toasts ----------
interface ToastT { id: number; out?: boolean; msg: string; action?: { label: string; run: () => void }; tone?: 'error' }
const toastBus = createBus<ToastT[]>([])
let tid = 0
export function toast(msg: string, action?: ToastT['action'], tone?: 'error') {
  const it = { id: ++tid, msg, action, tone }
  toastBus.set([...toastBus.get(), it].slice(-3))
  setTimeout(() => dropToast(it.id), action ? 6000 : 3200)
}
function dropToast(id: number) {
  toastBus.set(toastBus.get().map((x) => (x.id === id ? { ...x, out: true } : x)))
  setTimeout(() => toastBus.set(toastBus.get().filter((x) => x.id !== id)), 200)
}
function ToastHost() {
  const ts = toastBus.use()
  return (
    <div className="toasts" aria-live="polite">
      {ts.map((it) => (
        <div key={it.id} className={cx('toast', it.tone === 'error' && 'toast-error', it.out && 'out')}>
          <span>{it.msg}</span>
          {it.action && !it.out && <button className="toast-act" onClick={() => { dropToast(it.id); it.action!.run() }}>{it.action.label}</button>}
        </div>
      ))}
    </div>
  )
}

// ---------- Copy with fallback ----------
const copyBus = createBus<{ text: string; title: string } | null>(null)
export async function copyOrShow(text: string, title = tr('Copy manually'), okMsg = tr('Copied')) {
  const ok = await copyText(text)
  if (ok) toast(okMsg)
  else copyBus.set({ text, title })
  return ok
}
function CopyHost() {
  const c = copyBus.use()
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (c) setTimeout(() => { ref.current?.focus(); ref.current?.select() }, 60) }, [c])
  if (!c) return null
  return (
    <Sheet open guard={false} onClose={() => copyBus.set(null)} title={c.title}>
      <p className="muted small">{tr('The browser blocked the clipboard. The text is selected, so copy it by hand (long-press then Copy, or Cmd+C).')}</p>
      <textarea ref={ref} className="input mono-ish" readOnly rows={8} value={c.text} onFocus={(e) => e.currentTarget.select()} />
    </Sheet>
  )
}

export function Hosts() { return <><AskHost /><ToastHost /><CopyHost /></> }

// ---------- Inputs ----------
export function AutoTextarea({ value, onChange, minRows = 2, className, ...rest }: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> & { value: string; onChange: (v: string) => void; minRows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.max(el.scrollHeight + (el.classList.contains('input-plain') ? 0 : 2), minRows <= 1 ? 0 : minRows * 24 + 20) + 'px'
  }, [value, minRows])
  return <textarea ref={ref} className={cx('input textarea', className)} value={value} rows={minRows} onChange={(e) => onChange(e.target.value)} {...rest} />
}

export function Field({ label, children, hint, error, htmlFor }: { label: string; children: React.ReactNode; hint?: string; error?: string; htmlFor?: string }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <span className="field-error" role="alert">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  )
}

export function Segmented<T extends string | number>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; count?: number }[]; label: string; className?: string }) {
  // One pill slides between the options instead of jumping.
  const box = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null)
  useLayoutEffect(() => {
    const el = box.current; if (!el) return
    const fit = () => { const on = el.querySelector<HTMLElement>('.seg-item.on'); if (on && on.offsetWidth) setPill((p) => (p && p.x === on.offsetLeft && p.w === on.offsetWidth ? p : { x: on.offsetLeft, w: on.offsetWidth })) }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(fit); ro.observe(el)
    return () => ro.disconnect()
  }, [value, options.length, options.map((o) => (typeof o.label === 'string' ? o.label : '')).join()])
  return (
    <div ref={box} className={cx('seg', pill && 'seg-live', className)} role="tablist" aria-label={label}>
      {pill && <span className="seg-pill" aria-hidden style={{ width: pill.w, transform: `translateX(${pill.x}px)` }} />}
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="tab" aria-selected={o.value === value} className={cx('seg-item', o.value === value && 'on')} onClick={() => onChange(o.value)}>
          <span>{o.label}</span>{o.count != null && <span className="seg-count">{o.count}</span>}<Hap />
        </button>
      ))}
    </div>
  )
}

export function Chips<T extends string | number>({ value, onChange, options, label, scroll }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode }[]; label: string; scroll?: boolean }) {
  return (
    <div className={cx('chips', scroll && 'chips-scroll')} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={o.value === value} className={cx('chip', o.value === value && 'on')} onClick={() => onChange(o.value)}>{o.label}<Hap /></button>
      ))}
    </div>
  )
}

// ---------- Menu ----------
export interface MenuItem { label: string; icon?: React.ReactNode; onSelect: () => void; danger?: boolean; hidden?: boolean }
export function Menu({ items, label = tr('More'), icon, className, trigger }: { items: MenuItem[]; label?: string; icon?: React.ReactNode; className?: string; trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const show = items.filter((i) => !i.hidden)
  useLayoutEffect(() => {
    if (!open || !btn.current) return
    const r = btn.current.getBoundingClientRect()
    const w = 220, h = show.length * 46 + 12
    let left = Math.min(r.right - w, window.innerWidth - w - 8); left = Math.max(8, left)
    let top = r.bottom + 6
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6)
    setPos({ top, left })
    setTimeout(() => pop.current?.querySelector<HTMLElement>('button')?.focus(), 10)
  }, [open])
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => { if (pop.current && !pop.current.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); btn.current?.focus() }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const bs = Array.from(pop.current?.querySelectorAll<HTMLElement>('button') || [])
        const i = bs.indexOf(document.activeElement as HTMLElement)
        bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]?.focus(); e.preventDefault()
      }
    }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', key); window.addEventListener('scroll', () => setOpen(false), { once: true, capture: true })
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', key) }
  }, [open])
  return (
    <>
      <button ref={btn} type="button" className={cx(trigger ? 'pill-menu' : 'iconbtn', className)} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o) }}>
        {trigger || icon || <MoreHorizontal size={20} />}
      </button>
      {open && pos && createPortal(
        <div ref={pop} className="menu" role="menu" style={{ top: pos.top, left: pos.left }}>
          {show.map((it, i) => (
            <button key={i} role="menuitem" type="button" className={cx('menu-item', it.danger && 'danger')} onClick={(e) => { e.stopPropagation(); setOpen(false); it.onSelect() }}>
              {it.icon}<span>{it.label}</span>
            </button>
          ))}
        </div>, document.body)}
    </>
  )
}

export function Accordion({ title, children, defaultOpen, right, id }: { title: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean; right?: React.ReactNode; id?: string }) {
  const [open, setOpen] = useState(!!defaultOpen)
  const [show, setShow] = useState(open) // stays until the fold has closed
  useEffect(() => { if (open) { setShow(true); return } const x = setTimeout(() => setShow(false), calm() ? 0 : 260); return () => clearTimeout(x) }, [open])
  return (
    <section className={cx('acc', open && 'open')}>
      <button type="button" className="acc-head" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span className="acc-title">{title}</span>{right}<ChevronDown size={18} className="acc-chev" />
      </button>
      <div className="fold">{(open || show) && <div className="fold-in"><div className="acc-body" id={id}>{children}</div></div>}</div>
    </section>
  )
}

export function Check3({ checked, onChange, label, size = 22 }: { checked: boolean; onChange: (v: boolean) => void; label: string; size?: number }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} className={cx('check', checked && 'on')} style={{ width: size, height: size }} onClick={(e) => { e.stopPropagation(); onChange(!checked) }}>
      {checked && <Check size={size - 8} strokeWidth={3} />}
    </button>
  )
}

export function Empty({ icon, title, body, action }: { icon?: React.ReactNode; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="empty">
      {icon && <div className="empty-icon">{icon}</div>}
      <p className="empty-title">{title}</p>
      {body && <p className="muted small">{body}</p>}
      {action && <div className="empty-act">{action}</div>}
    </div>
  )
}

export function Badge({ children, tone }: { children: React.ReactNode; tone?: 'butter' | 'cyan' | 'sage' | 'lavender' | 'danger' | 'ink' | 'line' }) {
  return <span className={cx('badge', tone && 'badge-' + tone)}>{children}</span>
}

export function CopyBtn({ text, label = tr('Copy'), title }: { text: string; label?: string; title?: string }) {
  return <Button size="sm" icon={<Copy size={16} />} onClick={() => copyOrShow(text, title)}>{label}</Button>
}

export function Skeleton() {
  return <div className="skel-wrap" aria-busy="true" aria-label={tr('Loading')}><div className="skel" style={{ width: '40%' }} /><div className="skel" style={{ height: 120 }} /><div className="skel" /><div className="skel" /></div>
}
