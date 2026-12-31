import React from 'react'

// Hand-drawn pictures for the built-in category icons. Colors come from CSS variables so dark mode can swap them:
// --g-n main blue, --g-t teal, --g-y yellow, --g-l light blue, --g-i ink.
const n = 'var(--g-n)', t = 'var(--g-t)', y = 'var(--g-y)', l = 'var(--g-l)', ink = 'var(--g-i)'
const round = { strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' }

const ART: Record<string, React.ReactNode> = {
  food: <><path d="M27 4 21 19M33 6 25 19" stroke={t} strokeWidth="2.6" {...round} /><circle cx="15" cy="17" r="6" fill={y} /><path d="M4 19h32a16 16 0 0 1-10.5 14.6V36h-11v-2.4A16 16 0 0 1 4 19Z" fill={n} /><path d="M9 24a11 11 0 0 0 5 5.6" stroke={l} strokeWidth="2.4" {...round} /></>,
  fuel: <><path d="M9 16l3-7.6A3 3 0 0 1 14.8 6.500h10.400A3 3 0 0 1 28 8.400L31 16Z" fill={l} /><rect x="4" y="15" width="32" height="15" rx="5" fill={n} /><rect x="7" y="28" width="7" height="7" rx="2.500" fill={ink} /><rect x="26" y="28" width="7" height="7" rx="2.500" fill={ink} /><circle cx="10.500" cy="22" r="2.600" fill={y} /><circle cx="29.500" cy="22" r="2.600" fill={y} /><path d="M17 23h6" stroke={t} strokeWidth="2.600" {...round} /></>,
  coffee: <><path d="M27 17h3.500a4.500 4.500 0 0 1 0 9H27" stroke={t} strokeWidth="3" fill="none" /><path d="M6 13h22v14a7 7 0 0 1-7 7h-8a7 7 0 0 1-7-7Z" fill={n} /><path d="M17 28.500c-3.200-2-5-3.800-5-6a2.600 2.600 0 0 1 5-1 2.600 2.600 0 0 1 5 1c0 2.200-1.800 4-5 6Z" fill={y} /><path d="M12 4v4M18 4v4M24 4v4" stroke={l} strokeWidth="2.600" {...round} /></>,
  bag: <><path d="M12 14v-3a6 6 0 0 1 12 0v3" stroke={t} strokeWidth="2.800" {...round} /><path d="M5 13h26l2 20a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3Z" fill={n} /><path d="M21 22 29 19l8 7-7 9-9-6Z" fill={y} /><circle cx="26" cy="24" r="1.600" fill={n} /></>,
  car: <><rect x="4" y="8" width="28" height="26" rx="5" fill={n} /><path d="M11 5v6M25 5v6" stroke={t} strokeWidth="3" {...round} /><path d="M9 17h18M9 23h10M9 29h7" stroke={l} strokeWidth="2.600" {...round} /><circle cx="29" cy="28" r="8.500" fill={y} /><path d="m25.500 28 2.500 2.600 4.800-5" stroke="#12314F" strokeWidth="2.500" {...round} /></>,
  home: <><path d="M8 17h24v15a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3Z" fill={l} /><path d="M3.500 18.500 20 4.500l16.500 14" stroke={n} strokeWidth="4.500" {...round} /><rect x="16" y="23" width="8" height="12" rx="1.500" fill={n} /><circle cx="20" cy="17" r="2.800" fill={y} /></>,
  heart: <><circle cx="13" cy="11" r="6" fill={n} /><path d="M3 33v-4a10 10 0 0 1 20 0v4Z" fill={n} /><circle cx="28" cy="16" r="4.800" fill={t} /><path d="M20 34v-3a8 8 0 0 1 16 0v3Z" fill={t} /><path d="M13 30c-2.600-1.600-4-3-4-4.700a2.100 2.100 0 0 1 4-.8 2.100 2.100 0 0 1 4 .800c0 1.700-1.400 3.100-4 4.700Z" fill={y} /></>,
  tv: <><rect x="3" y="7" width="34" height="23" rx="5" fill={n} /><path d="M17 13.500v10l8.500-5Z" fill={y} /><path d="M13 35h14" stroke={t} strokeWidth="3" {...round} /><path d="M8 12v5" stroke={l} strokeWidth="2.400" {...round} /></>,
  camera: <><path d="M13 11 15.500 6h9L27 11Z" fill={t} /><rect x="3" y="10" width="34" height="24" rx="5" fill={n} /><circle cx="20" cy="22" r="8" fill={l} /><circle cx="20" cy="22" r="4" fill="#12314F" /><circle cx="31.500" cy="15.500" r="2" fill={y} /></>,
  health: <><path d="M12 20h16" stroke={l} strokeWidth="4" /><rect x="7" y="10" width="7" height="20" rx="3" fill={n} /><rect x="26" y="10" width="7" height="20" rx="3" fill={n} /><rect x="2.500" y="14" width="4.500" height="12" rx="2" fill={t} /><rect x="33" y="14" width="4.500" height="12" rx="2" fill={t} /></>,
  box: <><path d="M4 12 20 4l16 8v17l-16 8-16-8Z" fill={n} /><path d="M4 12l16 8 16-8L20 4Z" fill={l} /><path d="m12 8 16 8v7l-4 2v-7L8 10Z" fill={y} /></>,
  receipt: <><path d="M8 4h24v32l-4-3-4 3-4-3-4 3-4-3-4 3Z" fill={n} /><path d="M14 12h12M14 18h12" stroke={l} strokeWidth="2.600" {...round} /><path d="M14 25h6" stroke={y} strokeWidth="3" {...round} /></>,
  briefcase: <><path d="M14 11V9a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v2" stroke={t} strokeWidth="3" fill="none" /><rect x="3" y="11" width="34" height="23" rx="5" fill={n} /><path d="M3 21h34" stroke={l} strokeWidth="2.400" /><rect x="16" y="18" width="8" height="7" rx="2" fill={y} /></>,
  video: <><rect x="4" y="16" width="32" height="19" rx="4" fill={n} /><path d="M4 13 33 5l1.600 5.600-29 8Z" fill={t} /><path d="M17.500 21v9l7.500-4.500Z" fill={y} /></>,
  link: <><path d="M17 23a6.500 6.500 0 0 0 9.500.6l5-5a6.600 6.600 0 0 0-9.300-9.300L20 11.500" stroke={n} strokeWidth="4" {...round} /><path d="M23 17a6.500 6.500 0 0 0-9.500-.6l-5 5a6.600 6.600 0 0 0 9.300 9.300l2.200-2.200" stroke={t} strokeWidth="4" {...round} /></>,
  tray: <><path d="M4 20 9 8h22l5 12v11a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z" fill={n} /><path d="M4 21h9l2 5h10l2-5h9" stroke={l} strokeWidth="2.600" {...round} /><path d="M20 3v13m-5-5 5 5 5-5" stroke={y} strokeWidth="3" {...round} /></>,
  transfer: <><path d="M7 14h23m-6-7 7 7-7 7" stroke={n} strokeWidth="3.600" {...round} /><path d="M33 27H10m6-7-7 7 7 7" stroke={t} strokeWidth="3.600" {...round} /></>,
  edit: <><path d="M8 32l2-8L26 8l6 6-16 16Z" fill={n} /><path d="m26 8 3-3a2.500 2.500 0 0 1 3.500 0L35 7.500a2.500 2.500 0 0 1 0 3.500l-3 3Z" fill={y} /><path d="M20 35h14" stroke={t} strokeWidth="3" {...round} /></>,
}

export const hasArt = (icon: string) => icon in ART

export function Glyph({ icon, size = 24 }: { icon: string; size?: number }) {
  return <svg className="glyph" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">{ART[icon] || ART.box}</svg>
}
