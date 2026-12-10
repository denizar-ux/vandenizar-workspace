import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './Icon.jsx';
import { openOverlay, toast, SheetHead, SheetBody, SheetFoot } from './overlay.jsx';

// Signature images (ttd) for invoices. Every image, uploaded or drawn, goes through cleanSignature:
// a white paper background turns transparent, the empty edges are cropped, and the result is
// scaled down to a small PNG data URL so it can live in the synced settings/invoice rows.
const MAX_W = 600, MAX_H = 220;

export function cleanSignature(src) {
  const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
  if (!sw || !sh) throw new Error('Empty image');
  const k = Math.min(1, 1400 / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(src, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < d.length; i += 4) {
    const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    // Light pixels (paper) fade out; ink stays. Soft edge between lum 150 and 225.
    const keep = Math.min(1, Math.max(0, (225 - lum) / 75));
    const a = Math.round(d[i + 3] * keep);
    d[i + 3] = a;
    if (a > 24) { const p = i / 4, x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) throw new Error('No signature found in the image');
  ctx.putImageData(img, 0, 0);
  const pad = 6;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const s = Math.min(1, MAX_W / cw, MAX_H / ch);
  const out = document.createElement('canvas'); out.width = Math.max(1, Math.round(cw * s)); out.height = Math.max(1, Math.round(ch * s));
  out.getContext('2d').drawImage(c, x0, y0, cw, ch, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

function fileToImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => { resolve(im); setTimeout(() => URL.revokeObjectURL(url), 1000); };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This file is not an image')); };
    im.src = url;
  });
}

function pickFile() {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => resolve(inp.files && inp.files[0]);
    inp.click();
  });
}

export async function uploadSignature() {
  const f = await pickFile();
  if (!f) return null;
  try { return cleanSignature(await fileToImage(f)); }
  catch (e) { toast('Could not use that image: ' + e.message, { tone: 'warn' }); return null; }
}

export function drawSignature() {
  return new Promise((resolve) => { openOverlay((close) => <DrawSheet close={close} />, { kind: 'sheet', onClose: (v) => resolve(v || null) }); });
}

function DrawSheet({ close }) {
  const ref = useRef(null);
  const drawn = useRef(false);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    const r = cv.getBoundingClientRect();
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#11110f'; ctx.lineWidth = 2.6;
    let last = null;
    const pt = (e) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const down = (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); last = pt(e); ctx.beginPath(); ctx.arc(last[0], last[1], 1.2, 0, Math.PI * 2); ctx.fillStyle = '#11110f'; ctx.fill(); drawn.current = true; };
    const move = (e) => { if (!last) return; e.preventDefault(); const p = pt(e); ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); last = p; };
    const up = () => { last = null; };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    return () => { cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); };
  }, []);
  const clear = () => { const cv = ref.current; cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); drawn.current = false; };
  const use = () => {
    if (!drawn.current) return toast('Draw your signature first.', { tone: 'warn' });
    try { close(cleanSignature(ref.current)); } catch (e) { toast('Could not use the drawing: ' + e.message, { tone: 'warn' }); }
  };
  return (
    <>
      <SheetHead title="Draw signature" sub="Use your finger, stylus or mouse" onClose={() => close()} />
      <SheetBody>
        <canvas ref={ref} class="sig-pad" aria-label="Signature pad" />
      </SheetBody>
      <SheetFoot><button class="btn ghost" onClick={clear}>Clear</button><button class="btn primary" onClick={use}>Use signature</button></SheetFoot>
    </>
  );
}

// Shows the current signature with Upload / Draw / Remove. `extra` adds buttons (e.g. "Use saved").
export function SignaturePicker({ value, onChange, emptyText = 'No signature yet', note, extra }) {
  const up = async () => { const v = await uploadSignature(); if (v) onChange(v); };
  const draw = async () => { const v = await drawSignature(); if (v) onChange(v); };
  return (
    <div class="sig-picker">
      <div class="sig-box">{value ? <img src={value} alt="Signature" /> : <span class="muted">{emptyText}</span>}</div>
      {note && <div class="field-hint">{note}</div>}
      <div class="row gap-6 wrap">
        <button type="button" class="btn sm outline" onClick={up}><Icon name="upload" size={15} />Upload</button>
        <button type="button" class="btn sm outline" onClick={draw}><Icon name="edit" size={15} />Draw</button>
        {extra}
        {value && <button type="button" class="btn sm ghost" onClick={() => onChange('')}><Icon name="x" size={15} />Remove</button>}
      </div>
    </div>
  );
}
