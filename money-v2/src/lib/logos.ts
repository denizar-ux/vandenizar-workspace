// Bank and e-wallet logos for accounts. The files sit in public/logos (see NOTICE.txt there for source and licence).
// An account shows, in this order: the logo picked or uploaded for it, the one its name points to, or its first letter.
export interface Logo { key: string; label: string; test: RegExp }
export const LOGOS: Logo[] = [
  { key: 'bca', label: 'BCA', test: /\bbca\b|mybca/i },
  { key: 'mandiri', label: 'Mandiri', test: /mandiri|\blivin/i },
  { key: 'bri', label: 'BRI', test: /\bbri\b|brimo/i },
  { key: 'bni', label: 'BNI', test: /\bbni\b|wondr/i },
  { key: 'bsi', label: 'BSI', test: /\bbsi\b/i },
  { key: 'btn', label: 'BTN', test: /\bbtn\b/i },
  { key: 'jago', label: 'Jago', test: /\bjago\b/i },
  { key: 'seabank', label: 'SeaBank', test: /sea ?bank/i },
  { key: 'blu', label: 'blu', test: /^blu\b|\bblu (by )?bca/i },
  { key: 'jenius', label: 'Jenius', test: /jenius/i },
  { key: 'superbank', label: 'Superbank', test: /super ?bank/i },
  { key: 'krom', label: 'Krom', test: /\bkrom\b/i },
  { key: 'neobank', label: 'Neobank', test: /neo ?bank|\bbnc\b/i },
  { key: 'allo', label: 'Allo Bank', test: /\ballo\b/i },
  { key: 'linebank', label: 'LINE Bank', test: /line ?bank/i },
  { key: 'cimb', label: 'CIMB Niaga', test: /cimb|\bocto\b/i },
  { key: 'permata', label: 'Permata', test: /permata/i },
  { key: 'danamon', label: 'Danamon', test: /danamon/i },
  { key: 'mega', label: 'Bank Mega', test: /bank mega|^mega$/i },
  { key: 'ocbc', label: 'OCBC', test: /ocbc/i },
  { key: 'maybank', label: 'Maybank', test: /maybank/i },
  { key: 'uob', label: 'UOB', test: /\buob\b|tmrw/i },
  { key: 'gopay', label: 'GoPay', test: /go-? ?pay/i },
  { key: 'shopeepay', label: 'ShopeePay', test: /shopee/i },
  { key: 'ovo', label: 'OVO', test: /\bovo\b/i },
  { key: 'dana', label: 'DANA', test: /^dana$/i },
  { key: 'linkaja', label: 'LinkAja', test: /link ?aja/i },
  { key: 'astrapay', label: 'AstraPay', test: /astra ?pay/i },
  { key: 'isaku', label: 'i.saku', test: /i\.?saku/i },
  { key: 'flazz', label: 'Flazz', test: /flazz/i },
  { key: 'emoney', label: 'e-money', test: /e-? ?money/i },
  { key: 'brizzi', label: 'Brizzi', test: /brizzi/i },
  { key: 'tapcash', label: 'TapCash', test: /tap ?cash/i },
  { key: 'tokopedia', label: 'Tokopedia', test: /tokopedia|\btoped\b/i },
  { key: 'visa', label: 'Visa', test: /\bvisa\b/i },
  { key: 'mastercard', label: 'Mastercard', test: /master ?card/i },
]
/** Cards named after their bank ("Flazz BCA", "Brizzi BRI") have to win over the bank itself. */
const FIRST = ['flazz', 'emoney', 'brizzi', 'tapcash', 'blu', 'tokopedia']
const ORDERED = [...LOGOS].sort((a, b) => (FIRST.includes(b.key) ? 1 : 0) - (FIRST.includes(a.key) ? 1 : 0))
export const guessLogo = (name = '') => ORDERED.find((l) => l.test.test(name.trim()))?.key || ''

/** '' = go by the name, 'none' = the letter, a key from LOGOS, or an uploaded picture as a data: address. */
export function logoSrc(a?: { name?: string; logo?: string }) {
  if (!a || a.logo === 'none') return ''
  if (a.logo?.startsWith('data:image/')) return a.logo
  const key = a.logo && LOGOS.some((l) => l.key === a.logo) ? a.logo : guessLogo(a.name)
  return key ? `/logos/${key}.svg` : ''
}

/** Shrinks a picture to icon size so it stays small enough to sync with the account. */
export async function pictureToLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise<void>((ok, no) => { img.onload = () => ok(); img.onerror = () => no(new Error('unreadable')); img.src = url })
    const w = img.naturalWidth || 192, h = img.naturalHeight || 192
    for (const max of [192, 128, 96]) {
      const k = Math.min(1, max / Math.max(w, h)) || 1
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k))
      const g = c.getContext('2d')!
      g.imageSmoothingQuality = 'high'
      g.drawImage(img, 0, 0, c.width, c.height)
      const px = g.getImageData(0, 0, c.width, c.height).data
      let clear = false
      for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { clear = true; break }
      const out = clear ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86)
      if (out.length < 60000 || max === 96) return out
    }
    return ''
  } finally { URL.revokeObjectURL(url) }
}
