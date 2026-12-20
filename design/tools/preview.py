import asyncio, json, base64, math
from playwright.async_api import async_playwright
A = '/home/claude/zepp/assets/'
meta = json.load(open('/home/claude/zepp/meta.json'))
def u(n): return 'data:image/png;base64,' + base64.b64encode(open(A + n + '.png', 'rb').read()).decode()
from PIL import Image
def sz(n): return Image.open(A + n + '.png').size

def digits(prefix, s, x, y, align='left', unit=None):
    imgs = [f'{prefix}_{c}' for c in s] + ([unit] if unit else [])
    w = sum(sz(i)[0] for i in imgs)
    if align == 'center': x -= w / 2
    if align == 'right': x -= w
    out = []
    for i in imgs:
        iw, ih = sz(i)
        yy = y + (sz(imgs[0])[1] - ih) * 0.8 if i == unit else y
        out.append((i, x, yy)); x += iw
    return out

L = json.load(open('/home/claude/zepp/layout.json'))
def build(face):
    items = []
    for it in L[face]:
        if it['t'] == 'img': items.append((it['n'], it['x'], it['y']))
        elif it['t'] == 'num': items += digits(it['p'], it['s'], it['x'], it['y'], it.get('a', 'left'), it.get('unit'))
    return items

def hand_html(n, ang):
    h = meta['hands'][n]; px, py = h['pivot']
    return f'<img src="{u(n)}" style="position:absolute;left:{240-px}px;top:{240-py}px;transform-origin:{px}px {py}px;transform:rotate({ang}deg)">'

def arcs():
    def pt(r, a):
        rad = math.radians(a); return 240 + r * math.sin(rad), 240 - r * math.cos(rad)
    def arc(r, a1, a2):
        x1, y1 = pt(r, a1); x2, y2 = pt(r, a2)
        return f'M {x1} {y1} A {r} {r} 0 0 {1 if a2 > a1 else 0} {x2} {y2}'
    c = '#e9d5a8'
    return (f'<svg width="480" height="480" style="position:absolute;left:0;top:0">'
            f'<path d="{arc(206,-40,-40+80*.89)}" stroke="{c}" stroke-width="10" fill="none"/>'
            f'<path d="{arc(206,112,112-44*.6)}" stroke="{c}" stroke-width="10" fill="none"/>'
            f'<path d="{arc(206,220,220-80*.92)}" stroke="{c}" stroke-width="14" fill="none"/>'
            f'<path d="{arc(206,248,248+44*.6)}" stroke="{c}" stroke-width="10" fill="none"/></svg>')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page()
        for face in ('main', 'aod'):
            html = '<div id=f style="position:relative;width:480px;height:480px;border-radius:50%;overflow:hidden;background:#000">'
            html += f'<img src="{u("bg_" + face)}" style="position:absolute;left:0;top:0">'
            if face == 'main':
                html += arcs() + f'<img src="{u("bio_mask")}" style="position:absolute;left:0;top:0">'
            for n, x, y in build(face):
                html += f'<img src="{u(n)}" style="position:absolute;left:{x}px;top:{y}px">'
            if face == 'main':
                html += hand_html('hour', 300) + hand_html('minute', 50) + hand_html('second', 160)
                html += f'<img src="{u("center")}" style="position:absolute;left:227px;top:227px">'
            else:
                html += hand_html('hour_aod', 300) + hand_html('minute_aod', 50)
                html += f'<img src="{u("center_aod")}" style="position:absolute;left:229px;top:229px">'
            html += '</div>'
            await pg.set_content(f'<body style="margin:0;background:#222;padding:10px">{html}</body>')
            await (await pg.query_selector('#f')).screenshot(path=f'/home/claude/zepp/preview_{face}.png')
        await b.close()
asyncio.run(main())
