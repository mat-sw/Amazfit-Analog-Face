// SVG sources (src-svg/) -> PNG build artifacts for the watch.
// usage: node tools/generate.mjs [--accent '#e9d5a8'] [--second '#e5302a'] [--size 466] [--demo] [--preview-aod] [--bind-test]
// Sources use the default colors; --accent replaces #e9d5a8 and --second replaces #e5302a at render time.
// Every SVG has a viewBox in 480x480 design coordinates; output is scaled by size/480.
import { Resvg } from '@resvg/resvg-js'
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from 'node:fs'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d }
const config = JSON.parse(readFileSync(join(root, 'config.json'), 'utf8'))
const ACCENT = arg('accent', config.accent) // config.json holds the default accent, --accent overrides it
const SECOND = arg('second', config.second)
const SIZE = Number(arg('size', 466))
const TARGET = arg('target', 't-rex-3-pro-44')
const PREVIEW_AOD = process.argv.includes('--preview-aod') // show the AOD layout in normal mode, to compare with preview_aod.png
const BIND_TEST = process.argv.includes('--bind-test') // dev: BioCharge/HRV values are bound to BATTERY/HEART (the simulator has data for those) to calibrate TEXT_FONT geometry
const DEMO = process.argv.includes('--demo') || PREVIEW_AOD // fixed values from the design preview, for screenshot comparison
const S = SIZE / 480
const TS = config.textScale ?? 1 // text size multiplier (digit sets, labels, text widgets)
const IS = config.iconScale ?? 1 // icon size multiplier (grows around the icon centre)
const SCALED_ICON = /^(alarm|alarm_off|bt|bt_off|bt_aod|wind|drop|steps_aod|battery_aod|btn_.*|w_.*|ic_.*|ib_.*)$/

if (!/^#[0-9a-f]{6}$/i.test(ACCENT) || !/^#[0-9a-f]{6}$/i.test(SECOND)) throw new Error('colors must be #rrggbb')

const outDir = join(root, 'watchface/assets', TARGET, 'gen')
rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.svg') ? [join(d, e.name)] : [])

const FONT = { fontFiles: ['SemiBold', 'Bold'].map((w) => join(root, 'fonts', `BarlowCondensed-${w}.ttf`)),
  loadSystemFonts: false, defaultFontFamily: 'Barlow Condensed' }
const meta = {}
function emit(name, svg, dir = outDir, record = true) { // svg: viewBox in design px; honours data-trim
  let [x, y, w, h] = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number)
  if (svg.includes('data-trim')) { // shrink the viewBox to the content (+1 unit margin)
    const bb = new Resvg(svg, { font: FONT }).getBBox()
    const x0 = Math.floor(bb.x) - 1, y0 = Math.floor(bb.y) - 1
    ;[x, y, w, h] = [x0, y0, Math.ceil(bb.x + bb.width) + 1 - x0, Math.ceil(bb.y + bb.height) + 1 - y0]
    svg = svg.replace(/viewBox="[^"]+"/, `viewBox="${x} ${y} ${w} ${h}"`)
  }
  if (svg.includes('data-pivot')) { // move the origin so the rotation centre (240,240) lands on a whole pixel: hands then share one pivot error (0)
    const px = Math.round((240 - x) * S), py = Math.round((240 - y) * S)
    const nx = 240 - px / S, ny = 240 - py / S
    w += x - nx; h += y - ny; x = nx; y = ny
    svg = svg.replace(/viewBox="[^"]+"/, `viewBox="${x} ${y} ${w} ${h}"`)
  }
  // zoom, not 'width': rounding the width per asset would give every asset a slightly different scale
  const k = SCALED_ICON.test(name) ? IS : 1 // icons grow around their own centre
  const img = new Resvg(svg, { fitTo: { mode: 'zoom', value: S * k }, font: FONT }).render()
  const [cx, cy] = [x + w / 2, y + h / 2]
  writeFileSync(join(dir, name + '.png'), img.asPng())
  if (!record) return
  // x,y: top-left on the face; pivot: rotation centre (240,240) inside the image, for hands
  meta[name] = { x: Math.round((cx - (w * k) / 2) * S), y: Math.round((cy - (h * k) / 2) * S), w: img.width, h: img.height,
    pivot: [Math.round((240 - x) * S), Math.round((240 - y) * S)] }
}
const replaceColors = (t) => t.replaceAll('#e9d5a8', ACCENT).replaceAll('#e5302a', SECOND)
for (const file of walk(join(root, 'src-svg'))) emit(basename(file, '.svg'), replaceColors(readFileSync(file, 'utf8')))

// digit sets and unit glyphs from the font: every glyph of a set shares one box so TEXT_IMG spacing is even
const textSvg = (ch, size, weight, color, w, h) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">` +
  `<text x="${w / 2}" y="${size * 0.84}" text-anchor="middle" font-family="Barlow Condensed" font-size="${size}" font-weight="${weight}" fill="${color}">${ch}</text></svg>`
const inkWidth = (ch, size, weight) => new Resvg(textSvg(ch, size, weight, '#fff', 200, 200), { font: FONT }).getBBox().width
const cfg = JSON.parse(readFileSync(join(root, 'src-svg/digits.json'), 'utf8'))
for (const e of [...cfg.sets, ...cfg.units]) e.size = Math.round(e.size * TS * 10) / 10 // text scale
const setBox = {}
for (const set of cfg.sets) {
  const w = Math.ceil(Math.max(...[...'0123456789'].map((d) => inkWidth(d, set.size, set.weight)))) + 1
  const h = Math.ceil(set.size)
  setBox[set.name] = h
  for (const d of '0123456789') emit(`${set.name}_${d}`, textSvg(d, set.size, set.weight, replaceColors(set.color), w, h))
}
for (const u of cfg.units) { // unit glyph on a canvas as tall as its digit set, same baseline as the digits
  const like = cfg.sets.find((x) => x.name === u.like)
  const w = Math.ceil(inkWidth(u.text, u.size, u.weight)) + 1, h = setBox[u.like]
  emit(u.name, textSvg(u.text, u.size, u.weight, replaceColors(u.color), w, h).replace(`y="${u.size * 0.84}"`, `y="${like.size * 0.84}"`))
}

// ---- edit-mode frames and previews that depend on box geometry / palette ----
const boxes = JSON.parse(readFileSync(join(root, 'src-svg/edit/boxes.json'), 'utf8'))
const frame = ([x, y, w, h], color, sw) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}"><rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${h - 3}" rx="12" fill="none" stroke="${color}" stroke-width="${sw}"/></svg>`
for (const [k, b] of Object.entries(boxes)) { emit(`frame_select_${k}`, frame(b, ACCENT, 3)); emit(`frame_unselect_${k}`, frame(b, '#555555', 2)) }
emit('tap', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"></svg>') // IMG_CLICK/BUTTON need a src: transparent; 16 px because zeus skips converting tinier PNGs
const label = ([x, y, w, h], inner, text) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000"/>${inner}<text x="${x + w / 2}" y="${y + h - 6}" text-anchor="middle" font-family="Barlow Condensed" font-size="14" font-weight="600" fill="#fff" letter-spacing="1.2">${text}</text></svg>`
const [sx, sy, sw_, sh] = boxes.S, cx = sx + sw_ / 2
emit('prev_sec_red', label(boxes.S, `<line x1="${cx - 16}" y1="${sy + 12}" x2="${cx + 16}" y2="${sy + 12}" stroke="${SECOND}" stroke-width="3" stroke-linecap="round"/>`, 'SECOND HAND'))
emit('prev_sec_accent', label(boxes.S, `<line x1="${cx - 16}" y1="${sy + 12}" x2="${cx + 16}" y2="${sy + 12}" stroke="${ACCENT}" stroke-width="3" stroke-linecap="round"/>`, 'SECOND HAND'))
emit('prev_sec_off', label(boxes.S, `<line x1="${cx - 16}" y1="${sy + 12}" x2="${cx + 16}" y2="${sy + 12}" stroke="#555" stroke-width="3" stroke-linecap="round" stroke-dasharray="3 5"/>`, 'NO SECONDS'))
const PALETTE = [ACCENT, ...(config.palette ?? []).filter((c) => c.toLowerCase() !== ACCENT.toLowerCase())]
const [ax, ay, aw] = boxes.ACC
PALETTE.forEach((c, i) => emit(`prev_acc${i}`, label(boxes.ACC, `<circle cx="${ax + aw / 2}" cy="${ay + 12}" r="8" fill="${c}"/>`, 'ACCENT ' + (i + 1))))

// accent-coloured assets once per palette colour (gen/p<i>/), so the watch can switch accent at run time
const accentSources = walk(join(root, 'src-svg')).filter((f) => !/\/edit\/prev/.test(f) && readFileSync(f, 'utf8').includes('#e9d5a8'))
PALETTE.forEach((c, i) => {
  const dir = join(outDir, 'p' + i); mkdirSync(dir, { recursive: true })
  for (const f of accentSources) emit(basename(f, '.svg'), readFileSync(f, 'utf8').replaceAll('#e9d5a8', c).replaceAll('#e5302a', SECOND), dir, false)
})

// angular width (degrees) of the label strings of the design, at the device text size, for centring the arc texts
// arc labels: design size and baseline radii (sides/top: glyph tops outward; bottom: tops inward)
const ARC = { size: 19, r: 178, rBottom: 195 }
// Bold with char_space 1, like the arc TEXT / TEXT_FONT widgets
const arcWidth = (t) => new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100"><text x="10" y="60" font-family="Barlow Condensed" font-size="${Math.round(ARC.size * TS * S)}" font-weight="700" letter-spacing="1">${t}</text></svg>`, { font: FONT }).getBBox().width
const deg = (px, r) => Math.round(((px / (r * S)) * 180 / Math.PI) * 10) / 10
const LABEL_SPAN = Object.fromEntries(Object.entries({ power: ['POWER 89%', ARC.r], hr: ['HEART RATE 89', ARC.r], bio: ['HYBRIDCHARGE', ARC.rBottom], hrv: ['HRV', ARC.r] })
  .map(([k, [t, r]]) => [k, deg(arcWidth(t), r)]))
// value of a bound label (HRV, BioCharge): gap after the word and the width of a two-digit value, in degrees
// gap x2: TEXT_FONT starts its text about one space early (simulator)
const gap = arcWidth('A A') - arcWidth('AA')
LABEL_SPAN.gap = deg(2 * gap, ARC.r); LABEL_SPAN.gapB = deg(2 * gap, ARC.rBottom)
LABEL_SPAN.val = deg(arcWidth('72'), ARC.r); LABEL_SPAN.valB = deg(arcWidth('92'), ARC.rBottom)
writeFileSync(join(root, 'watchface/watchface/generated-meta.js'),
  `// generated by tools/generate.mjs, do not edit\nexport const META = ${JSON.stringify(meta, null, 1)}\nexport const SIZE = ${SIZE}\nexport const ACCENT = ${parseInt(ACCENT.slice(1), 16)}\nexport const SECOND = ${parseInt(SECOND.slice(1), 16)}\nexport const PALETTE = ${JSON.stringify(PALETTE.map((c) => parseInt(c.slice(1), 16)))}\nexport const LABEL_SPAN = ${JSON.stringify(LABEL_SPAN)}\nexport const ARC = ${JSON.stringify(ARC)}\nexport const BIND_TEST = ${BIND_TEST}\nexport const TEXT_SCALE = ${TS}\nexport const ICON_SCALE = ${IS}\nexport const DEMO = ${DEMO}\nexport const PREVIEW_AOD = ${PREVIEW_AOD}\n`)
for (const f of ['BarlowCondensed-SemiBold.ttf', 'BarlowCondensed-Bold.ttf']) copyFileSync(join(root, 'fonts', f), join(outDir, f))
console.log(`generated ${Object.keys(meta).length} PNGs, size ${SIZE}, accent ${ACCENT} -> ${outDir}`)
