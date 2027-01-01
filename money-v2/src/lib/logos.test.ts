import { expect, test } from 'vitest'
import { guessLogo, logoSrc } from './logos'
test('account names find their logo', () => {
  const want: Record<string, string> = { Jago: 'jago', Mandiri: 'mandiri', BCA: 'bca', Gopay: 'gopay', Shopeepay: 'shopeepay', 'BCA TABUNGAN': 'bca', BRI: 'bri', 'Tokopedia Card': 'tokopedia', LinkAja: 'linkaja', Flazz: 'flazz', 'Flazz BCA': 'flazz', 'e-money Mandiri': 'emoney', 'Brizzi BRI': 'brizzi', DANA: 'dana', 'Dana darurat': '', 'Daily Life': '', Cash: '', Library: '', Bibit: '' }
  for (const [n, k] of Object.entries(want)) expect([n, guessLogo(n)]).toEqual([n, k])
})
test('a picked logo beats the name', () => {
  expect(logoSrc({ name: 'BCA', logo: 'jago' })).toBe('/logos/jago.svg')
  expect(logoSrc({ name: 'BCA', logo: 'none' })).toBe('')
  expect(logoSrc({ name: 'BCA', logo: 'data:image/png;base64,x' })).toBe('data:image/png;base64,x')
})
