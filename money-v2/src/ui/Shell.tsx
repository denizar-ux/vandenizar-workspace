import React from 'react'
import { House, ReceiptText, Target, ChartColumn, Wallet, Settings as Gear, Check, Loader, AlertCircle, CloudOff, Plus, Eye, EyeOff, Search } from 'lucide-react'
import { go, useRoute, type View } from '../lib/router'
import { store, retry, notifyAll } from '../lib/store'
import { hidden, setHidden } from '../lib/money'
import { openTx } from './TxSheet'
import { cx, IconBtn } from './kit'
import { Hap } from '../lib/haptics'
import { tr } from '../lib/i18n'

type Tab = { id: View; label: string; icon: any }
export const TABS: Tab[] = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'history', label: 'History', icon: ReceiptText },
  { id: 'budget', label: 'Budget', icon: Target },
  { id: 'stats', label: 'Stats', icon: ChartColumn },
  { id: 'accounts', label: 'Accounts', icon: Wallet },
]
const add = () => openTx({ type: 'expense' })
export const toggleHidden = () => { setHidden(!hidden()); notifyAll() }

/** Phone bottom bar: two tabs, the big Add button, two tabs. Accounts sits in the header. */
export function Dock() {
  const r = useRoute()
  const tab = (t: Tab) => {
    const I = t.icon
    return (
      <button key={t.id} type="button" className={cx('dock-item', r.view === t.id && 'on')} aria-current={r.view === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
        <I size={24} /><span>{tr(t.label)}</span><Hap />
      </button>
    )
  }
  return (
    <nav className="dock" aria-label={tr('Main')}>
      {TABS.slice(0, 2).map(tab)}
      <button type="button" className="dock-item dock-add" onClick={add} aria-label={tr('New transaction')}>
        <span className="dock-plus"><Plus size={30} strokeWidth={2.6} /></span><span>{tr('Add')}</span><Hap />
      </button>
      {TABS.slice(2, 4).map(tab)}
    </nav>
  )
}

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false

export function SaveBadge() {
  if (store.error) return <span className="save err" role="alert"><AlertCircle size={15} />{tr('Couldn\'t save')} <button className="linkbtn" style={{ color: 'inherit' }} onClick={retry}>{tr('Retry')}</button></span>
  if (store.mode === 'web' && offline()) return <span className="save" aria-live="polite"><CloudOff size={15} />{tr('Offline, saved on this device')}</span>
  if (store.saving) return <span className="save" aria-live="polite"><Loader size={14} />{tr('Saving…')}</span>
  if (store.mode === 'local') return <span className="save" aria-live="polite"><CloudOff size={15} />{tr('Saved in this browser only')}</span>
  if (store.mode === 'loading') return <span className="save" aria-live="polite"><Loader size={14} />{tr('Connecting…')}</span>
  return <span className="save" aria-live="polite"><Check size={15} />{tr('Synced')}</span>
}

/** Brand, the web menu, and the header actions. */
export function TopBar() {
  const r = useRoute()
  return (
    <>
      <div className="topbar">
        <button type="button" className="brand" onClick={() => go('home')} aria-label={tr('Vandenizar Money, go to Home')}>vandenizar<span> money</span></button>
        <nav className="webnav" aria-label={tr('Main')}>
          {TABS.map((t) => <button key={t.id} type="button" className={cx(r.view === t.id && 'on')} aria-current={r.view === t.id ? 'page' : undefined} onClick={() => go(t.id)}>{tr(t.label)}</button>)}
        </nav>
        <div className="topacts">
          <IconBtn label={tr('Search transactions')} onClick={() => go('history', { find: '1' })}><Search size={23} /></IconBtn>
          <IconBtn label={tr('Accounts')} className="only-phone" onClick={() => go('accounts')}><Wallet size={23} /></IconBtn>
          <IconBtn label={hidden() ? tr('Show amounts') : tr('Hide amounts')} className="only-web" onClick={toggleHidden}>{hidden() ? <EyeOff size={23} /> : <Eye size={23} />}</IconBtn>
          <IconBtn label={tr('Settings')} onClick={() => go('settings')}><Gear size={23} /></IconBtn>
          <button type="button" className="webadd" onClick={add}>{tr('Add transaction')}</button>
        </div>
      </div>
      {(store.error || (store.mode === 'web' && offline())) && <div className="statusline"><SaveBadge /></div>}
    </>
  )
}

/** Blue header with the page title. The page body follows as a rounded sheet. */
export function PageHead({ title, right }: { eyebrow?: React.ReactNode; title: string; right?: React.ReactNode; actions?: boolean }) {
  return (
    <header className="bk-head">
      <TopBar />
      <div className="bk-title"><h1>{title}</h1>{right}</div>
    </header>
  )
}

/** ‹ October › style period stepper */
export function Stepper({ label, onPrev, onNext, onReset, showReset }: { label: string; onPrev: () => void; onNext: () => void; onReset?: () => void; showReset?: boolean }) {
  return (
    <div className="stepper-nav">
      <IconBtn label={tr('Previous')} className="boxed" onClick={onPrev}><span aria-hidden>‹</span></IconBtn>
      <span className="stepper-label">{label}</span>
      <IconBtn label={tr('Next')} className="boxed" onClick={onNext}><span aria-hidden>›</span></IconBtn>
      {showReset && onReset && <button className="linkbtn" onClick={onReset}>{tr('Now')}</button>}
    </div>
  )
}

export function Bar({ pct, status }: { pct: number; status?: 'ok' | 'warn' | 'over' }) {
  const h = hidden()
  return <div className={cx('pbar', !h && status && 'pbar-' + status)} role="progressbar" aria-valuenow={h ? undefined : Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: h ? 0 : Math.min(100, Math.max(0, pct * 100)) + '%' }} /></div>
}
