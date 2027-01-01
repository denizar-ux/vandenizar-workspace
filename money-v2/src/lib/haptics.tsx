// A light tick under the finger.
// Android has navigator.vibrate. iPhone has no vibration API for the web; the only tick a page can get is the one
// iOS plays when a real tap lands on a native switch, so <Hap/> lays an invisible label with such a switch over a button.
// The tap still bubbles to the button, so if iOS ever drops this the buttons keep working, just without the tick.
import React from 'react'
import { pref, setPref } from './prefs'

const ios = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && navigator.maxTouchPoints > 0
export const hapticsSupported = ios || canVibrate
let on = pref('haptics', true)
export const hapticsOn = () => on
export function setHaptics(v: boolean) { on = v; setPref('haptics', v) }
/** iPhone only: the tick plays after the tap's own handler, so a button that removes itself has to wait for it. */
export const tickIsLate = () => ios && on

export function Hap() {
  if (!ios || !on) return null
  return (
    <label className="hap" aria-hidden="true">
      <input type="checkbox" tabIndex={-1} {...({ switch: '' } as any)} onClick={(e) => e.stopPropagation()} onChange={() => { /* only there for the tick */ }} />
    </label>
  )
}

if (canVibrate && !ios) document.addEventListener('click', (e) => {
  if (on && e.isTrusted && (e.target as Element).closest?.('.btn, .chip, .seg-item, .switch, .keypad button, .dock-item, .ctile, .cat-tile, .acc-chip, .pair button')) navigator.vibrate(8)
}, true)
