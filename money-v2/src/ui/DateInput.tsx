import React from 'react'
import { X, Check } from 'lucide-react'
import { fmtDay } from '../lib/date'
import { cx } from './kit'
import { tr } from '../lib/i18n'

/** Date field that shows "Sat 24 Oct" and opens the native picker. Dates are WIB calendar days. */
export function DateField({ label, value, onChange, min, max, done, placeholder = tr('Not set') }: { label: string; value: string; onChange: (v: string) => void; min?: string; max?: string; done?: boolean; placeholder?: string }) {
  return (
    <label className={cx('field', done && 'field-done')}>
      <span className="field-label row gap4">{label}{done && <Check size={14} strokeWidth={2.6} />}</span>
      <span className="datewrap">
        <span className={cx('input datebtn', !value && 'unset')} aria-hidden>{value ? fmtDay(value) : placeholder}</span>
        <input type="date" className="date-native" aria-label={tr('{0} date', label)} value={value} min={min} max={max} onChange={(e) => onChange(e.target.value)} onClick={(e) => { try { (e.currentTarget as any).showPicker?.() } catch { /* not supported */ } }} />
        {value && <button type="button" className="date-clear" aria-label={tr('Clear {0}', label.toLowerCase())} onClick={(e) => { e.preventDefault(); onChange('') }}><X size={15} /></button>}
      </span>
    </label>
  )
}

/** 24h time in WIB. */
export function TimeField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <label className="field">
      <span className="field-label">{label} <span className="muted">{tr('(WIB)')}</span></span>
      <span className="datewrap">
        <span className={cx('input datebtn', !value && 'unset', disabled && 'disabled')} aria-hidden>{value ? value.replace(':', '.') : tr('Any time')}</span>
        <input type="time" className="date-native" aria-label={tr('{0} (WIB)', label)} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} onClick={(e) => { try { (e.currentTarget as any).showPicker?.() } catch { /* not supported */ } }} />
        {value && !disabled && <button type="button" className="date-clear" aria-label={tr('Clear {0}', label.toLowerCase())} onClick={(e) => { e.preventDefault(); onChange('') }}><X size={15} /></button>}
      </span>
    </label>
  )
}
