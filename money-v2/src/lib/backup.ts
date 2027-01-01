// Daily backup: the Supabase function "money-backup" sends a copy of everything to your Google account each night.
import { useEffect, useState } from 'react'
import { sb } from './supabase'
import { store } from './store'
import { tr } from './i18n'

const FN_URL = 'https://ngdsdkqimosiiqzdacci.supabase.co/functions/v1/money-backup'
export interface BackupRow { ran_at: string; ok: boolean; via: 'email' | 'drive' | null; sent_to: string | null; error: string | null }

export async function lastBackup(): Promise<BackupRow | null> {
  if (store.mode !== 'web' || store.auth !== 'in') return null
  const { data, error } = await sb.from('money_backups').select('ran_at, ok, via, sent_to, error').order('ran_at', { ascending: false }).limit(1)
  return error || !Array.isArray(data) ? null : (data[0] as BackupRow) || null
}
export async function backupNow(): Promise<BackupRow> {
  const { data } = await sb.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error(tr('Sign in first.'))
  const res = await fetch(FN_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: '{}' })
  const out = await res.json().catch(() => ({}))
  if (!res.ok || !out.ok) throw new Error(out.error || tr('The backup did not go through.'))
  return out as BackupRow
}
export function useLastBackup() {
  const [row, set] = useState<BackupRow | null>(null)
  const ready = store.ready && store.mode === 'web'
  useEffect(() => { if (!ready) return; let live = true; lastBackup().then((r) => { if (live) set(r) }).catch(() => { /* offline */ }); return () => { live = false } }, [ready])
  return [row, set] as const
}
