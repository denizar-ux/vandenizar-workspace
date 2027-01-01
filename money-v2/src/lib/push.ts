// Evening reminder: subscribes this device to web push. The Supabase function "money-push" sends it.
import { sb } from './supabase'
import { tr } from './i18n'

const VAPID_PUBLIC = 'BFPkY9UzbadR5YZERroJ5TWg07DfRHN6YfFcOqlRxTwiAdi2zVouilGa_hry4M9wnN0_RGJnsEn25CdVq-NB_Cs'
const FN_URL = 'https://ngdsdkqimosiiqzdacci.supabase.co/functions/v1/money-push'
const TABLE = 'money_push_subscriptions'
const FLAG = 'vzm2:push'

const inArtifact = () => typeof (window as any).claude?.use === 'function'
export const swAllowed = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && window.isSecureContext && location.protocol.startsWith('http') && !inArtifact()
export const pushSupported = () => swAllowed() && 'PushManager' in window && 'Notification' in window
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
export const pushOn = () => { try { return localStorage.getItem(FLAG) === '1' } catch { return false } }
const setFlag = (on: boolean) => { try { on ? localStorage.setItem(FLAG, '1') : localStorage.removeItem(FLAG) } catch { /* private mode */ } }

function keyBytes(b64: string) {
  const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}
const deviceName = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : isIOS() ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Browser' }

export async function registerSW() {
  if (!swAllowed()) return
  try { await navigator.serviceWorker.register('/sw.js') } catch { /* the app works without it */ }
}
async function registration() {
  if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register('/sw.js')
  return navigator.serviceWorker.ready
}
export async function pushStatus() {
  if (!pushSupported()) return false
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    const on = !!(reg && (await reg.pushManager.getSubscription())) && Notification.permission === 'granted'
    setFlag(on)
    return on
  } catch { return false }
}
/** Call straight from a tap: iOS only shows the permission prompt then. */
export async function enablePush() {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error(perm === 'denied' ? tr('Notifications are blocked. Allow them for Luberra in your device settings, then try again.') : tr('Notifications were not allowed.'))
  const { data } = await sb.auth.getSession()
  const user = data.session?.user
  if (!user) throw new Error(tr('Sign in first.'))
  const reg = await registration()
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC) }))
  const j = sub.toJSON()
  const { error } = await sb.from(TABLE).upsert({ endpoint: j.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth, device: deviceName(), user_id: user.id }, { onConflict: 'endpoint' })
  if (error) throw new Error(error.message)
  setFlag(true)
}
export async function disablePush() {
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = reg && (await reg.pushManager.getSubscription())
    if (sub) { await sb.from(TABLE).delete().eq('endpoint', sub.endpoint); await sub.unsubscribe() }
  } finally { setFlag(false) }
}
export async function testPush(): Promise<number> {
  const { data } = await sb.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error(tr('Sign in first.'))
  const res = await fetch(FN_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: '{}' })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(out.error || tr('Could not send a test.'))
  return out.sent || 0
}
