# Draws the weove icon and writes every size into public/. Run: python3 brand/icons.py
import io, os
from playwright.sync_api import sync_playwright
from PIL import Image
here=os.path.dirname(os.path.abspath(__file__)); pub=os.path.join(here,'..','public')
def svg(scale=1, radius=0, w=50, r=37):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#0c3f78"/><stop offset=".5" stop-color="#0b57a4"/><stop offset="1" stop-color="#2f93d8"/></linearGradient><radialGradient id="t" cx="1" cy="1" r=".62"><stop offset="0" stop-color="#27beb2" stop-opacity=".95"/><stop offset="1" stop-color="#27beb2" stop-opacity="0"/></radialGradient></defs>
<rect width="512" height="512" rx="{radius}" fill="url(#g)"/><rect width="512" height="512" rx="{radius}" fill="url(#t)"/>
<g transform="translate(256 256) scale({scale}) translate(-250 -256)"><path d="M98 178 154 334 212 190 270 334 326 178" fill="none" stroke="#fff" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="395" cy="322" r="{r}" fill="#ffc629"/></g></svg>'''
open(os.path.join(here,'icon.svg'),'w').write(svg())
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); p=b.new_page(viewport={'width':1024,'height':1024})
    def draw(**k):
        p.set_content('<style>*{margin:0}svg{display:block;width:1024px}</style>'+svg(**k)); return Image.open(io.BytesIO(p.screenshot(omit_background=True)))
    full=draw().convert('RGB'); mask=draw(scale=.82).convert('RGB'); tab=draw(scale=1.14,radius=112,w=58,r=46).convert('RGBA')
    b.close()
L=Image.LANCZOS
for n,im,s in (('apple-touch-icon',full,180),('icon-192',full,192),('icon-512',full,512),('icon-maskable-512',mask,512),('favicon-32',tab,32)):
    im.resize((s,s),L).save(os.path.join(pub,n+'.png'),optimize=True)
tab.save(os.path.join(pub,'favicon.ico'),sizes=[(16,16),(32,32),(48,48)])
