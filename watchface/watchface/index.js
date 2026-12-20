import { META, ACCENT, SECOND } from './generated-meta.js'
import { arcAngles, tickRect } from './geometry.js'

// Design is 480x480; this watch is 466x466. All design numbers go through s().
const SIZE = 466
const K = SIZE / 480
const C = SIZE / 2 // 233
const s = (n) => Math.round(n * K)
const GEN = 'gen/'
const png = (name) => GEN + name + '.png'
const FONT_BOLD = GEN + 'BarlowCondensed-Bold.ttf'

const NORMAL = hmUI.show_level.ONLY_NORMAL
const AOD = hmUI.show_level.ONLY_AOD

const img = (name, level) => {
  const m = META[name]
  return hmUI.createWidget(hmUI.widget.IMG, { x: m.x, y: m.y, src: png(name), show_level: level })
}

// ---- arcs (design angles: degrees clockwise from 12 o'clock, radius 206) ----
const R = 206 * K
const ARC_TRACK = 0x333333
function arc(startDeg, endDeg, width, color) {
  const a = arcAngles(startDeg, endDeg)
  return hmUI.createWidget(hmUI.widget.ARC, {
    x: Math.round(C - R), y: Math.round(C - R), w: Math.round(2 * R), h: Math.round(2 * R),
    radius: Math.round(R), start_angle: a.start, end_angle: a.end, line_width: width, color,
    show_level: NORMAL,
  })
}
// fill arcs: [from, to] in design degrees, clockwise; `fromStart` tells which end the fill grows from
const ARCS = {
  power: { from: -40, to: 40, width: s(10), fromStart: true },
  hr: { from: 68, to: 112, width: s(10), fromStart: false },
  bio: { from: 140, to: 220, width: s(14), fromStart: false },
  hrv: { from: 248, to: 292, width: s(10), fromStart: true },
}
const fills = {}
function setFill(name, ratio) {
  const a = ARCS[name]
  const r = Math.max(0, Math.min(1, ratio)) * (a.to - a.from)
  const [from, to] = a.fromStart ? [a.from, a.from + r] : [a.to - r, a.to]
  const e = arcAngles(from, to)
  fills[name].setProperty(hmUI.prop.MORE, { start_angle: e.start, end_angle: e.end })
}

WatchFace({
  build() {
    hmUI.createWidget(hmUI.widget.FILL_RECT, { x: 0, y: 0, w: SIZE, h: SIZE, color: 0x000000, show_level: NORMAL })

    // minute ticks (r=232, 1.6x8) and hour ticks (r=230, 4x12); 12/3/6/9 are cut out for the numerals
    for (let i = 0; i < 60; i++) {
      if (i % 15 === 0) continue
      const t = i % 5 === 0
        ? tickRect(C, 230 * K, i * 6, s(4), s(12))
        : tickRect(C, 232 * K, i * 6, Math.max(1, Math.round(1.6 * K)), s(8))
      hmUI.createWidget(hmUI.widget.FILL_RECT, { ...t, color: i % 5 === 0 ? 0xe9e9e9 : 0x4a4a4a, show_level: NORMAL })
    }
    ;[['12', 240, 14], ['3', 464, 241], ['6', 240, 465], ['9', 16, 241]].forEach(([t, x, y]) =>
      hmUI.createWidget(hmUI.widget.TEXT, {
        x: s(x) - 20, y: s(y) - 16, w: 40, h: 32, text: t, text_size: s(26), font: FONT_BOLD,
        color: 0xe9e9e9, align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V, show_level: NORMAL,
      }))

    // arc tracks, then fills
    for (const k of Object.keys(ARCS)) arc(ARCS[k].from, ARCS[k].to, ARCS[k].width, ARC_TRACK)
    for (const k of Object.keys(ARCS)) fills[k] = arc(ARCS[k].from, ARCS[k].from, ARCS[k].width, ACCENT)
    setFill('power', 0.89); setFill('hr', 0.6); setFill('bio', 0.92); setFill('hrv', 0.6)
    img('bio_mask', NORMAL)

    // static labels and icons
    ;['label_power', 'label_hr', 'label_bio', 'label_hrv', 'btn_flashlight', 'btn_runner', 'btn_dots', 'btn_card',
      'wind', 'drop', 'steps'].forEach((n) => img(n, NORMAL))

    // hands: hour/minute/second, then the center cap on top
    const p = (n) => ({ x: META[n].pivot[0], y: META[n].pivot[1] })
    hmUI.createWidget(hmUI.widget.TIME_POINTER, {
      hour_centerX: C, hour_centerY: C, hour_posX: p('hour').x, hour_posY: p('hour').y, hour_path: png('hour'),
      minute_centerX: C, minute_centerY: C, minute_posX: p('minute').x, minute_posY: p('minute').y, minute_path: png('minute'),
      second_centerX: C, second_centerY: C, second_posX: p('second').x, second_posY: p('second').y, second_path: png('second'),
      show_level: NORMAL,
    })
    img('center', NORMAL)

    // AOD: outline hands, no seconds
    hmUI.createWidget(hmUI.widget.FILL_RECT, { x: 0, y: 0, w: SIZE, h: SIZE, color: 0x000000, show_level: AOD })
    hmUI.createWidget(hmUI.widget.TIME_POINTER, {
      hour_centerX: C, hour_centerY: C, hour_posX: p('hour_aod').x, hour_posY: p('hour_aod').y, hour_path: png('hour_aod'),
      minute_centerX: C, minute_centerY: C, minute_posX: p('minute_aod').x, minute_posY: p('minute_aod').y, minute_path: png('minute_aod'),
      show_level: AOD,
    })
    img('center_aod', AOD)
  },
})
