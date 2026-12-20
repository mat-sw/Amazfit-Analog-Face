import asyncio, math, os, json
from playwright.async_api import async_playwright

OUT = '/home/claude/zepp/assets'
os.makedirs(OUT, exist_ok=True)
FONT = '/home/claude/zepp/package/files/barlow-condensed-latin-%d-normal.woff2'
ACC = '#e9d5a8'

def pt(r, a):
    rad = math.radians(a)
    return (240 + r * math.sin(rad), 240 - r * math.cos(rad))

def arc(r, a1, a2):
    sweep = 1 if a2 > a1 else 0
    large = 1 if abs(a2 - a1) > 180 else 0
    x1, y1 = pt(r, a1); x2, y2 = pt(r, a2)
    return f'M {x1:.2f} {y1:.2f} A {r} {r} 0 {large} {sweep} {x2:.2f} {y2:.2f}'

R = 206
import base64
def b64(w): return base64.b64encode(open(FONT % w,'rb').read()).decode()
FONTCSS = f"""
@font-face{{font-family:B;font-weight:600;src:url(data:font/woff2;base64,{b64(600)}) format('woff2')}}
@font-face{{font-family:B;font-weight:700;src:url(data:font/woff2;base64,{b64(700)}) format('woff2')}}
html,body{{margin:0;background:transparent}}
svg{{display:block;font-family:B}}
"""

assets = []  # (name, w, h, inner svg)
def add(name, w, h, inner):
    assets.append((name, w, h, inner))

# ---------- static icons (shared snippets in face coords) ----------
WIND = '''<g stroke="#cfcfcf" stroke-width="2" stroke-linecap="round" fill="none" transform="translate(176 154) scale(1.2) translate(-176 -154)">
<path d="M 162 150 H 178 a 4 4 0 1 0 -4 -4"/><path d="M 162 157 H 182 a 4 4 0 1 1 -4 4"/></g>'''
DROP = '<path transform="translate(266 155) scale(1.2) translate(-266 -155)" d="M 266 145 C 266 145 259 153 259 157.5 a 7 7 0 0 0 14 0 C 273 153 266 145 266 145 Z" fill="#cfcfcf"/>'
def STEPS(col):
    return f'''<g fill="{col}" transform="translate(138 208) scale(1.3) translate(-138 -208)">
<ellipse cx="132" cy="207" rx="4" ry="6.5"/><rect x="129" y="214.5" width="6" height="3" rx="1.5"/>
<ellipse cx="144" cy="201" rx="4" ry="6.5"/><rect x="141" y="208.5" width="6" height="3" rx="1.5"/></g>'''
BUTTONS = '''<g transform="translate(82.4 116.8) rotate(-52) translate(0 1)" fill="#cfcfcf">
<path d="M -5.5 -6 L 5.5 -6 L 3.2 -0.5 L -3.2 -0.5 Z" stroke="#cfcfcf" stroke-width="1" stroke-linejoin="round"/>
<rect x="-3.2" y="-1" width="6.4" height="12.5" rx="1.2"/>
<rect x="-1" y="2.5" width="2" height="4" rx="1" fill="#000"/>
<g stroke="#cfcfcf" stroke-width="1.8" stroke-linecap="round">
<line x1="0" y1="-9" x2="0" y2="-13"/><line x1="-4.5" y1="-8.5" x2="-7" y2="-11.5"/><line x1="4.5" y1="-8.5" x2="7" y2="-11.5"/></g></g>
<g transform="translate(397.6 116.8)" fill="none" stroke="#cfcfcf" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
<circle cx="4.8" cy="-11" r="2.9" fill="#cfcfcf" stroke="none"/>
<path d="M 0.8 -7.6 L 4.6 -6.2 L 0.6 1.6 L -2.2 0.4 Z" fill="#cfcfcf" stroke-width="1.2"/>
<path d="M 3.4 -5.8 L 6.4 -2.8 L 9.4 -5.4"/><path d="M 1.4 -6.6 L -2.6 -5 L -5.2 -1.4"/>
<path d="M -0.2 0.8 L 4.6 3 L 3.2 9.4 L 5.8 10" stroke-width="3"/><path d="M -1.2 1 L -3.6 5.6 L -9.2 5" stroke-width="3"/></g>
<g fill="#cfcfcf"><circle cx="404.8" cy="353.3" r="2.6"/><circle cx="397.6" cy="363.2" r="2.6"/><circle cx="389.8" cy="372.5" r="2.6"/></g>
<g fill="#cfcfcf" transform="translate(82.4 363.2) rotate(-38)"><rect x="-7" y="-7.5" width="2.4" height="15" rx="1.2"/><rect x="-3" y="-7.5" width="10" height="15" rx="1.8"/></g>'''

def label(pid, d, word, value):
    # word visible, value laid out but invisible so the word sits where it did in the design
    return (f'<defs><path id="{pid}" d="{d}"/></defs>'
            f'<text id="t_{pid}" font-size="17" font-weight="600" fill="#e9e9e9" letter-spacing="1.5">'
            f'<textPath href="#{pid}" startOffset="50%" text-anchor="middle">{word}<tspan fill-opacity="0"> {value}</tspan></textPath></text>')

# ---------- main background ----------
bg = f'''<rect width="480" height="480" fill="#000"/>
<circle cx="240" cy="240" r="232" fill="none" stroke="#4a4a4a" stroke-width="8" stroke-dasharray="1.6 22.695" stroke-dashoffset="0.8"/>
<circle cx="240" cy="240" r="230" fill="none" stroke="#e9e9e9" stroke-width="12" stroke-dasharray="4 116.43" stroke-dashoffset="2"/>
<g fill="#000"><rect x="224" y="0" width="32" height="27"/><rect x="452" y="227" width="24" height="26"/><rect x="228" y="451" width="24" height="26"/><rect x="4" y="227" width="24" height="26"/></g>
<g font-size="26" font-weight="700" fill="#e9e9e9" text-anchor="middle" dominant-baseline="central">
<text x="240" y="14">12</text><text x="464" y="241">3</text><text x="240" y="465">6</text><text x="16" y="241">9</text></g>
<path d="{arc(R,-40,40)}" fill="none" stroke="#333" stroke-width="10"/>
<path d="{arc(R,68,112)}" fill="none" stroke="#333" stroke-width="10"/>
<path d="{arc(R,140,220)}" fill="none" stroke="#333" stroke-width="14" stroke-dasharray="2.4 3.4"/>
<path d="{arc(R,248,292)}" fill="none" stroke="#333" stroke-width="10"/>
{label('lt', arc(184,-45,45), 'POWER', '89%')}
{label('lr', arc(184,45,135), 'HEART RATE', '')}
{label('lb', arc(196,225,135), 'BIOCHARGE', '92')}
{label('ll', arc(184,225,315), 'HRV', '')}
{WIND}{DROP}{STEPS(ACC)}{BUTTONS}'''
add('bg_main', 480, 480, bg)

# black comb laid over the BioCharge progress so it reads as segments
add('bio_mask', 480, 480, f'<path d="{arc(R,140,220)}" fill="none" stroke="#000" stroke-width="16" stroke-dasharray="0 2.4 3.4 0"/>')

# ---------- AOD background ----------
aod = f'''<rect width="480" height="480" fill="#000"/>
<circle cx="240" cy="240" r="230" fill="none" stroke="#8a8a8a" stroke-width="12" stroke-dasharray="4 116.43" stroke-dashoffset="2"/>
<polygon points="231,4 249,4 240,20" fill="#a3231e"/>
<g font-size="30" font-weight="600" fill="#8a8a8a" text-anchor="middle" dominant-baseline="central">
<text x="240" y="44">12</text><text x="436" y="240">3</text><text x="240" y="436">6</text><text x="44" y="240">9</text></g>
{STEPS('#8a8a8a')}
<g fill="none" stroke="#8a8a8a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
<rect x="196" y="335" width="22" height="12" rx="2.5"/><line x1="221" y1="339" x2="221" y2="343"/></g>
<polyline points="270,336 282,348 276,353 276,331 282,336 270,348" fill="none" stroke="#8a8a8a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>'''
add('bg_aod', 480, 480, aod)
# AOD battery fill bar as image progress is overkill: keep the outline only, the % text tells the level

# ---------- hands (pointing up, image cropped; pivot recorded) ----------
HOUR = 'M 233 224.5 L 236.5 134 A 3.5 3.5 0 0 1 243.5 134 L 247 224.5 A 17 17 0 0 0 233 224.5 Z'
MIN = 'M 235 223.75 L 237.5 56 A 2.5 2.5 0 0 1 242.5 56 L 245 223.75 A 17 17 0 0 0 235 223.75 Z'
SEC1 = 'M 238.75 225.05 L 238.75 37.25 A 1.25 1.25 0 0 1 241.25 37.25 L 241.25 225.05 A 15 15 0 0 0 238.75 225.05 Z'
SEC2 = 'M 236 254.46 A 15 15 0 0 0 244 254.46 L 244 277 A 3 3 0 0 1 241 280 L 239 280 A 3 3 0 0 1 236 277 Z'
hands = {}
def hand(name, x0, y0, w, h, inner):
    add(name, w, h, f'<g transform="translate({-x0} {-y0})">{inner}</g>')
    hands[name] = {'w': w, 'h': h, 'pivot': [240 - x0, 240 - y0]}
hand('hour', 230, 130, 20, 112, f'<path d="{HOUR}" fill="#f4f4f4" stroke="#000" stroke-width="2" stroke-linejoin="round"/>')
hand('minute', 232, 52, 16, 190, f'<path d="{MIN}" fill="#f4f4f4" stroke="#000" stroke-width="2" stroke-linejoin="round"/>')
hand('second', 234, 35, 12, 248, f'<path d="{SEC1}" fill="#e5302a"/><path d="{SEC2}" fill="#e5302a"/>')
hand('hour_aod', 230, 130, 20, 112, f'<path d="{HOUR}" fill="none" stroke="#bdbdbd" stroke-width="2" stroke-linejoin="round"/>')
hand('minute_aod', 232, 52, 16, 190, f'<path d="{MIN}" fill="none" stroke="#bdbdbd" stroke-width="2" stroke-linejoin="round"/>')
add('center', 26, 26, '<circle cx="13" cy="13" r="9" fill="#111" stroke="#e5302a" stroke-width="3"/><circle cx="13" cy="13" r="2.5" fill="#e5302a"/>')
add('center_aod', 22, 22, '<circle cx="11" cy="11" r="8" fill="#000" stroke="#a3231e" stroke-width="2.5"/>')

# ---------- digit sets ----------
digit_sets = {
    'd42': (42, 700, '#ffffff'), 'd36': (36, 700, '#ffffff'), 'd32': (32, 700, '#ffffff'),
    'd21': (21, 700, '#ffffff'), 'd17': (17, 600, '#e9e9e9'),
    'a42': (42, 600, '#9a9a9a'), 'a36': (36, 600, '#9a9a9a'), 'a19': (19, 600, '#9a9a9a'),
}
# filled after measuring: widths
texts = []  # (name, size, weight, color, string, letterspacing)
for k, (s, wgt, col) in digit_sets.items():
    for d in range(10):
        texts.append((f'{k}_{d}', s, wgt, col, str(d), 0, k))
units = [('u_deg32', 32, 700, '#ffffff', '°', 0), ('u_minus32', 32, 700, '#ffffff', '-', 0),
         ('u_kmh', 14, 600, '#ffffff', 'KM/H', 0), ('u_pct14', 14, 600, '#ffffff', '%', 0),
         ('u_pct17', 17, 600, '#e9e9e9', '%', 1.5), ('u_pct19a', 19, 600, '#9a9a9a', '%', 0)]
for n, s, w, c, t, ls in units:
    texts.append((n, s, w, c, t, ls, None))
DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
for i, d in enumerate(DAYS):
    texts.append((f'wk_{i}', 17, 600, ACC, d, 1.5, 'wk'))
    texts.append((f'wka_{i}', 17, 600, '#8a8a8a', d, 1.5, 'wka'))
for i, m in enumerate(MONTHS):
    texts.append((f'mo_{i:02d}', 17, 600, '#cfcfcf', m, 1.5, 'mo'))
    texts.append((f'moa_{i:02d}', 17, 600, '#6e6e6e', m, 1.5, 'moa'))

# ---------- status icons ----------
add('alarm', 24, 26, '<g transform="translate(-196 -326)"><g stroke="#e9d5a8" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" transform="translate(208 340) scale(1.2) translate(-208 -340)"><circle cx="208" cy="342" r="8"/><polyline points="208,337 208,342 211,345"/><line x1="200" y1="332" x2="203" y2="329"/><line x1="216" y1="332" x2="213" y2="329"/></g></g>')
add('bt', 20, 30, '<g transform="translate(-300 -327)"><polyline transform="translate(310 342) scale(1.2) translate(-274 -342)" points="268,336 280,348 274,353 274,331 280,336 268,348" fill="none" stroke="#e9d5a8" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></g>')
add('bt_aod', 18, 28, '<polyline transform="translate(-268 -328)" points="270,336 282,348 276,353 276,331 282,336 270,348" fill="none" stroke="#8a8a8a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>')

# ---------- weather icons (44x44) ----------
Y = '#f2b632'; C = '#cfcfcf'; Bl = '#7fb2e5'; W = '#ffffff'
def sun(cx=22, cy=22, r=7, rays=True):
    s = f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{Y}"/>'
    if rays:
        for k in range(8):
            a = math.radians(k * 45); x1 = cx + (r + 4) * math.cos(a); y1 = cy + (r + 4) * math.sin(a)
            x2 = cx + (r + 8) * math.cos(a); y2 = cy + (r + 8) * math.sin(a)
            s += f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{Y}" stroke-width="2.5" stroke-linecap="round"/>'
    return s
def moon(cx=22, cy=22):
    return f'<path d="M {cx+3} {cy-11} A 11 11 0 1 0 {cx+9} {cy+7} A 9 9 0 1 1 {cx+3} {cy-11} Z" fill="#e9d5a8"/>'
def cloud(dx=0, dy=0, col=C):
    return f'<path transform="translate({dx} {dy})" d="M 12 32 H 33 A 7 7 0 0 0 33 18 A 10 10 0 0 0 14 17 A 7.5 7.5 0 0 0 12 32 Z" fill="{col}"/>'
def drops(n, col=Bl, y=35):
    xs = [15, 22, 29][:n] if n <= 3 else [13, 19, 25, 31]
    return ''.join(f'<line x1="{x}" y1="{y}" x2="{x-2}" y2="{y+6}" stroke="{col}" stroke-width="2.5" stroke-linecap="round"/>' for x in xs)
def flakes(n, y=38):
    xs = [15, 22, 29][:n]
    return ''.join(f'<circle cx="{x}" cy="{y}" r="2.2" fill="{W}"/>' for x in xs)
def bolt():
    return f'<polygon points="23,30 17,38 22,38 19,44 28,35 23,35 26,30" fill="{Y}"/>'
def fog():
    return ''.join(f'<line x1="9" y1="{y}" x2="35" y2="{y}" stroke="{C}" stroke-width="3" stroke-linecap="round"/>' for y in (16, 23, 30))
def dust():
    return f'<circle cx="22" cy="22" r="10" fill="none" stroke="#c9a36b" stroke-width="3" stroke-dasharray="4 3"/>' + ''.join(f'<circle cx="{x}" cy="{y}" r="1.6" fill="#c9a36b"/>' for x, y in ((14, 34), (24, 36), (32, 32), (10, 26)))
ICON = {
    'sunny': sun(), 'clear_night': moon(),
    'cloudy': sun(15, 15, 6, False) + cloud(2, 2), 'cloudy_night': moon(16, 14) + cloud(2, 2),
    'overcast': cloud(0, 2) ,
    'light_rain': cloud(0, -4) + drops(2), 'rain': cloud(0, -4) + drops(3), 'heavy_rain': cloud(0, -4, '#9a9a9a') + drops(4),
    'showers': sun(15, 13, 6, False) + cloud(2, -4) + drops(2), 'showers_night': moon(16, 12) + cloud(2, -4) + drops(2),
    'snow': cloud(0, -4) + flakes(3), 'light_snow': cloud(0, -4) + flakes(2), 'sleet': cloud(0, -4) + drops(1) + flakes(2),
    'storm': cloud(0, -6, '#9a9a9a') + bolt(), 'fog': fog(), 'dust': dust(), 'unknown': cloud(0, 0, '#5a5a5a'),
}
for k, v in ICON.items():
    add('w_' + k, 44, 44, v)
# Zepp OS weather index order 0..28
WEATHER_ORDER = ['cloudy', 'showers', 'snow', 'sunny', 'overcast', 'light_rain', 'light_snow', 'rain', 'snow', 'snow',
                 'heavy_rain', 'dust', 'sleet', 'fog', 'fog', 'storm', 'snow', 'dust', 'heavy_rain', 'sleet',
                 'storm', 'heavy_rain', 'dust', 'dust', 'heavy_rain', 'unknown', 'cloudy_night', 'showers_night', 'clear_night']

HTML = '<html><head><style>' + FONTCSS + '</style></head><body></body></html>'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(device_scale_factor=1)
        await pg.set_content(HTML)
        await pg.evaluate('document.fonts.ready')
        # measure text widths (max digit width per set so each set is uniform)
        meas = await pg.evaluate('''(texts)=>{const c=document.createElement('canvas').getContext('2d');const r={};
          for(const [n,s,w,col,t,ls] of texts){c.font=`${w} ${s}px B`;r[n]=c.measureText(t).width+ls*Math.max(0,t.length-1);}return r;}''',
                                 [[t[0], t[1], t[2], t[3], t[4], t[5]] for t in texts])
        # need fonts loaded for canvas: load explicitly
        await pg.evaluate('''async()=>{await document.fonts.load('600 20px B');await document.fonts.load('700 20px B');}''')
        meas = await pg.evaluate('''(texts)=>{const c=document.createElement('canvas').getContext('2d');const r={};
          for(const [n,s,w,col,t,ls] of texts){c.font=`${w} ${s}px B`;r[n]=c.measureText(t).width+ls*Math.max(0,t.length-1);}return r;}''',
                                 [[t[0], t[1], t[2], t[3], t[4], t[5]] for t in texts])
        groupw = {}
        for n, s, w, c, t, ls, g in texts:
            if g:
                groupw[g] = max(groupw.get(g, 0), meas[n])
        for n, s, w, c, t, ls, g in texts:
            tw = math.ceil(groupw[g] if g else meas[n]) + 2
            h = math.ceil(s * 1.0)
            # baseline at 0.84em keeps Barlow caps and digits inside the box
            add(n, tw, h, f'<text x="{tw/2}" y="{s*0.84:.1f}" text-anchor="middle" font-size="{s}" font-weight="{w}" fill="{c}" letter-spacing="{ls}">{t}</text>')
        for name, w, h, inner in assets:
            svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{inner}</svg>'
            await pg.evaluate('(s)=>{document.body.innerHTML=s}', svg)
            el = await pg.query_selector('svg')
            await el.screenshot(path=f'{OUT}/{name}.png', omit_background=True)
        # measure label value positions on the real background layout
        await pg.evaluate('(s)=>{document.body.innerHTML=s}', f'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480">{bg}</svg>')
        lab = await pg.evaluate('''()=>{const o={};for(const id of ['lt','lr','lb','ll']){const t=document.getElementById('t_'+id);
            const n=t.getNumberOfChars();const s=t.textContent;const i=s.lastIndexOf(' ')+1;
            const p=t.getStartPositionOfChar(i), e=t.getEndPositionOfChar(n-1);
            o[id]={start:[p.x,p.y],end:[e.x,e.y],rot:t.getRotationOfChar(i)};}return o;}''')
        await b.close()
    json.dump({'hands': hands, 'labels': lab, 'weather_order': WEATHER_ORDER}, open('/home/claude/zepp/meta.json', 'w'), indent=1)
    print(json.dumps(lab, indent=1))

asyncio.run(main())
