import * as hmUI from '@zos/ui'
import { Battery, HeartRate, Step, Time, Weather } from '@zos/sensor'
import { connectStatus } from '@zos/ble'
import { getProfile } from '@zos/user'
import { launchApp, SYSTEM_APP_SETTING, SYSTEM_APP_CALENDAR } from '@zos/router'
import { META, ACCENT as DEFAULT_ACCENT, PALETTE, LABEL_SPAN, ARC as AT, TEXT_SCALE as TS, ICON_SCALE as IS, BIND_TEST, DEMO, PREVIEW_AOD } from './generated-meta.js'

// The design is 480x480, this watch (T-Rex 3 Pro 44 mm) is 466x466: design numbers go through s().
const SIZE = 466
const K = SIZE / 480
const C = SIZE / 2
const s = (n) => Math.round(n * K)
// PREVIEW_AOD swaps the two levels so the AOD layout can be inspected in normal mode (dev only)
// the normal face is also drawn under the edit frames (ONLY_EDIT)
const NORMAL = PREVIEW_AOD ? hmUI.show_level.ONLY_AOD : hmUI.show_level.ONLY_NORMAL | hmUI.show_level.ONLY_EDIT
const NORMAL_LIVE = PREVIEW_AOD ? hmUI.show_level.ONLY_AOD : hmUI.show_level.ONLY_NORMAL // editable fields: live value only outside edit mode
const AOD = PREVIEW_AOD ? hmUI.show_level.ONLY_NORMAL : hmUI.show_level.ONLY_AOD
const png = (name) => 'gen/' + name + '.png'
const FONT_SB = 'gen/BarlowCondensed-SemiBold.ttf'
const FONT_B = 'gen/BarlowCondensed-Bold.ttf'
const WEEK = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
const MONTH = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

const img = (name, level, x, y) => hmUI.createWidget(hmUI.widget.IMG, {
  x: x ?? META[name].x, y: y ?? META[name].y, src: png(name), show_level: level,
})

// Text positioned by baseline in design pixels. align: left | center | right around x.
const ALIGN = { left: hmUI.align.LEFT, center: hmUI.align.CENTER_H, right: hmUI.align.RIGHT }
function text({ x, base, size, text: t = '', color, font = FONT_SB, align = 'left', space = 0, level = NORMAL, w = 120 }) {
  const px = Math.round(size * TS * K), h = Math.round(px * 1.5), bw = s(w)
  const left = align === 'center' ? s(x) - bw / 2 : align === 'right' ? s(x) - bw : s(x)
  return hmUI.createWidget(hmUI.widget.TEXT, {
    x: Math.round(left), y: Math.round(s(base) - 0.4 * px - h / 2), w: bw, h, text: t, text_size: px, color, font,
    char_space: space, align_h: ALIGN[align], align_v: hmUI.align.CENTER_V, show_level: level,
  })
}

// Digits drawn by the system from a data type (BioCharge, HRV, wind, ... have no sensor API).
const digits = (set) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => png(set + '_' + d))
function bound({ type, set, x, y, align = 'left', w = 60, demo, unit, ...rest }) {
  const bw = s(w)
  if (unit) rest.unit_en = rest.unit_sc = rest.unit_tc = unit // the system picks the unit by UI language
  if (DEMO && demo !== undefined) rest.text = demo // a fixed text disables the data binding
  return hmUI.createWidget(hmUI.widget.TEXT_IMG, {
    x: align === 'right' ? s(x) - bw : s(x), y: s(y), w: bw, h: META[set + '_0'].h, type, font_array: digits(set), h_space: 1,
    align_h: ALIGN[align], show_level: NORMAL, ...rest,
  })
}

// ---- arcs. Design angles: degrees clockwise from 12 o'clock, centre-line radius 206. ----
// ARC (tracks): 0 = 3 o'clock, radius = outer edge (stroke drawn inward), round caps.
// ARC_PROGRESS (fills): 0 = 12 o'clock like the design, radius = centre line; fills from start_angle
// towards end_angle, so start > end reverses the direction. Both have round caps: ends are pulled in by the cap radius.
const R = 206 * K
const capDeg = (w) => ((w / 2) / R) * (180 / Math.PI)
const ARCS = {
  power: { from: -40, to: 40, width: s(10) }, // fills from -40
  hr: { from: 112, to: 68, width: s(10) }, // fills from 112 (bottom)
  bio: { from: 220, to: 140, width: s(10) }, // fills from 220 (left)
  hrv: { from: 248, to: 292, width: s(10) }, // fills from 248 (bottom)
}
function track(a) {
  const lo = Math.min(a.from, a.to) + capDeg(a.width), hi = Math.max(a.from, a.to) - capDeg(a.width), ro = R + a.width / 2
  hmUI.createWidget(hmUI.widget.ARC, {
    x: Math.round(C - ro), y: Math.round(C - ro), w: Math.round(2 * ro), h: Math.round(2 * ro), radius: Math.round(ro),
    start_angle: Math.round(lo - 90), end_angle: Math.round(hi - 90), line_width: a.width, color: 0x333333, show_level: NORMAL,
  })
}
function fill(a, extra) {
  const cap = capDeg(a.width), dir = Math.sign(a.to - a.from)
  return hmUI.createWidget(hmUI.widget.ARC_PROGRESS, {
    center_x: C, center_y: C, radius: Math.round(R), start_angle: Math.round(a.from + dir * cap),
    end_angle: Math.round(a.to - dir * cap), line_width: a.width, color: accent, level: 0, show_level: NORMAL, ...extra,
  })
}
// ---- text on an arc (TEXT with start_angle/end_angle/radius/mode; measured in the simulator) ----
// mode 0: reads clockwise from start_angle, glyph tops outward, baseline radius = radius - 1.02 * size.
// mode 1: reads counter-clockwise from end_angle (so left to right along the bottom), tops inward,
//         baseline radius = radius - 0.275 * size.
// Centred by hand: the design string (label + value) is measured by the generator (LABEL_SPAN, degrees).
const ARC_FONT = FONT_B // bold: the firmware draws arc glyphs without smoothing, thin strokes look ragged
function arcGeom({ center, span, at, baseline, mode, size, room }) {
  const px = Math.round(size * TS * K), r = Math.round(baseline * K + (mode === 0 ? 1.02 : 0.275) * px)
  // `at`: where the string begins (mode 0: its start angle; mode 1: its end angle). Default: centred on `center`.
  const begin = at ?? (mode === 0 ? center - span / 2 : center + span / 2)
  const start = mode === 0 ? begin : begin - room, end = mode === 0 ? begin + room : begin
  return { px, r, start: Math.round(start * 10) / 10, end: Math.round(end * 10) / 10 }
}
function arcText({ text: t, center, span, at, baseline, mode = 0, color = 0xe9e9e9, size = AT.size, level = NORMAL }) {
  // a longer arc than the text (a short range truncates it); end_angle > 360 squashes the glyphs (seen with HRV).
  // Centred by the measured span: align_h on arcs moved the text unpredictably in the simulator.
  const g = arcGeom({ center, span, at, baseline, mode, size, room: span + 14 })
  return hmUI.createWidget(hmUI.widget.TEXT, {
    x: 0, y: 0, w: SIZE, h: SIZE, text: t, text_size: g.px, font: ARC_FONT, color, char_space: 1,
    start_angle: g.start, end_angle: g.end, radius: g.r, mode, show_level: level,
  })
}
// A live system value on an arc (HRV, BioCharge have no JS sensor): TEXT_FONT, an undocumented widget (id 34) that
// binds a data type like TEXT_IMG but draws with a TTF and accepts the arc layout (verified with HEART in the simulator).
// Same size, radius and mode as its label, so both read as one string.
function arcValue({ type, demo, at, span, baseline, mode = 0, color = 0xe9e9e9, size = AT.size }) {
  const g = arcGeom({ at, span, baseline, mode, size, room: span + 14 })
  const o = { x: 0, y: 0, w: SIZE, h: SIZE, text_size: g.px, font: ARC_FONT, color, char_space: 1,
    start_angle: g.start, end_angle: g.end, radius: g.r, mode, align_h: hmUI.align.LEFT, show_level: NORMAL }
  if (DEMO && !BIND_TEST) return hmUI.createWidget(hmUI.widget.TEXT, { ...o, text: demo })
  const bt = BIND_TEST ? (type === hmUI.data_type.HRV ? hmUI.data_type.HEART : hmUI.data_type.BATTERY) : type
  return hmUI.createWidget(hmUI.widget.TEXT_FONT !== undefined ? hmUI.widget.TEXT_FONT : hmUI.widget.TEXT, { ...o, type: bt, unit_type: 0 })
}
let accent = DEFAULT_ACCENT // set from the accent edit group in build()
let accIdx = 0
const pa = (name) => 'gen/p' + accIdx + '/' + name + '.png' // accent-coloured bitmaps, one set per palette colour
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
// DEMO freezes the hands at 10:09:36, the store preview time of the Zepp watchface spec (the simulator clock follows the host): IMG rotated
// about the centre. The spec lets the second hand point elsewhere to keep it off the data: 132 deg instead of 216
const DEMO_ANGLE = { hour: 305, minute: 58, second: 132 }
const pointer = (o) => DEMO
  ? ['hour', 'minute', 'second'].forEach((k) => o[k + '_path'] && hmUI.createWidget(hmUI.widget.IMG, { x: 0, y: 0, w: SIZE, h: SIZE,
    pos_x: C - o[k + '_posX'], pos_y: C - o[k + '_posY'], center_x: C, center_y: C, angle: DEMO_ANGLE[k], src: o[k + '_path'], show_level: o.show_level }))
  : hmUI.createWidget(hmUI.widget.TIME_POINTER, o)

WatchFace({
  build() {
    const battery = new Battery(), heart = new HeartRate(), step = new Step(), time = new Time(), weather = new Weather()

    // ===== NORMAL =====
    hmUI.createWidget(hmUI.widget.FILL_RECT, { x: 0, y: 0, w: SIZE, h: SIZE, color: 0x000000, show_level: NORMAL })

    // ===== editable fields (edit_id 101..104); read first, they decide what is drawn below =====
    const E = hmUI.edit_type, D = hmUI.data_type
    const known = (et, dt) => et !== undefined && (dt === undefined || typeof hmUI.checkDataType !== 'function' || hmUI.checkDataType(dt))
    const group = (id, box, defType, opts) => {
      let g
      try {
        g = hmUI.createWidget(hmUI.widget.WATCHFACE_EDIT_GROUP, {
          edit_id: id, x: s(box[0]), y: s(box[1]), w: s(box[2]), h: s(box[3]),
          select_image: png('frame_select_' + box.k), un_select_image: png('frame_unselect_' + box.k),
          default_type: defType, count: opts.length, optional_types: opts,
        })
      } catch (e) { console.log('edit group ' + id + ' failed ' + e) }
      return g ? g.getProperty(hmUI.prop.CURRENT_TYPE) : defType
    }
    const box = (k, a) => Object.assign(a, { k })
    const custom = (type, name, preview) => ({ type, preview: png(preview), title_en: name, title_sc: name, title_tc: name })

    // accent colour: custom types 100010.. (experimental; the edit UI has no colour type)
    const ACC_TYPE = 100010
    const accSel = group(104, box('ACC', [236, 282, 80, 34]), ACC_TYPE, PALETTE.map((c, i) => custom(ACC_TYPE + i, 'Accent ' + (i + 1), 'prev_acc' + i)))
    accIdx = clamp(accSel - ACC_TYPE, 0, PALETTE.length - 1)
    accent = PALETTE[accIdx]

    // second hand: red / accent / off
    const SEC_RED = 100000, SEC_ACC = 100001, SEC_OFF = 100002
    const secSel = group(103, box('S', [150, 282, 80, 34]), SEC_RED, [
      custom(SEC_RED, 'Red second hand', 'prev_sec_red'), custom(SEC_ACC, 'Accent second hand', 'prev_sec_accent'), custom(SEC_OFF, 'No second hand', 'prev_sec_off')])

    // field A (left): icon above the value; default = steps
    const FIELD_A = [ // [edit type, data type, icon/preview name, demo text, separator glyph]
      [E.STEP, D.STEP, 'step', '8670', 'u_dot36'], [E.CAL, D.CAL, 'cal', '512', 'u_dot36'],
      [E.DISTANCE, D.DISTANCE, 'dist', '6.4', 'u_dot36'], [E.STRESS, D.STRESS, 'stress', '28', 'u_dot36'],
      [E.SPO2, D.SPO2, 'spo2', '97', 'u_dot36'], [E.PAI_DAILY, D.PAI_DAILY, 'pai', '35', 'u_dot36'],
      [E.FLOOR, D.FLOOR, 'floor', '12', 'u_dot36'], [E.SUN_RISE, D.SUN_RISE, 'sun', '06:41', 'u_colon36'],
    ].filter(([et, dt]) => known(et, dt))
    const curA = group(101, box('A', [84, 204, 126, 78]), E.STEP, FIELD_A.map(([et, , n]) => ({ type: et, preview: png('prev_' + n) })))
    // field B (small, bottom left): alarm / battery / sunrise / sunset
    const FIELD_B = [ // [edit type, data type, icon, preview name, value layout]
      [E.ALARM_CLOCK, undefined, 'alarm', 'prevb_alarm'], [E.BATTERY, D.BATTERY, 'ib_batt', 'prevb_batt', 'u_pct17'],
      [E.SUN_RISE, D.SUN_RISE, 'ib_sunrise', 'prevb_sunrise', 'u_colon17'], [E.SUN_SET, D.SUN_SET, 'ib_sunset', 'prevb_sunset', 'u_colon17'],
    ].filter(([et, dt]) => known(et, dt))
    const curB = group(102, box('B', [166, 321, 102, 38]), E.ALARM_CLOCK, FIELD_B.map(([et, , , n]) => ({ type: et, preview: png(n) })))

    // ticks: one CANVAS; 12/3/6/9 are left out for the numerals
    const ticks = hmUI.createWidget(hmUI.widget.CANVAS, { x: 0, y: 0, w: SIZE, h: SIZE, show_level: NORMAL })
    for (let i = 0; i < 60 && ticks.setPaint; i++) { // CANVAS only draws on the normal layer
      if (i % 15 === 0) continue
      const major = i % 5 === 0, [r0, r1] = major ? [224 * K, 236 * K] : [228 * K, 236 * K], t = (i * Math.PI) / 30
      ticks.setPaint({ color: major ? 0xe9e9e9 : 0x4a4a4a, line_width: major ? s(4) : 2 })
      ticks.drawLine({ x1: C + r0 * Math.sin(t), y1: C - r0 * Math.cos(t), x2: C + r1 * Math.sin(t), y2: C - r1 * Math.cos(t) })
    }
    ;[['12', 240, 14], ['3', 464, 241], ['6', 240, 469], ['9', 16, 241]].forEach(([t, x, y]) =>
      text({ x, base: y + 9, size: 26, text: t, color: 0xe9e9e9, font: FONT_B, align: 'center', w: 40 }))

    Object.values(ARCS).forEach(track)
    const powerArc = fill(ARCS.power)
    const hrArc = fill(ARCS.hr)
    fill(ARCS.bio, DEMO ? { level: 92 } : { type: hmUI.data_type.BIO_CHARGE })
    fill(ARCS.hrv, DEMO ? { level: 60 } : { type: hmUI.data_type.HRV })
    ;['btn_flashlight', 'btn_runner', 'btn_dots', 'btn_card'].forEach((n) => img(n, NORMAL))
    img('wind', NORMAL, META.wind.x - s(12), META.wind.y)
    img('drop', NORMAL, META.drop.x + s(28), META.drop.y)

    // values next to the arc labels
    const LS = LABEL_SPAN
    const powerText = arcText({ text: 'POWER', center: 0, span: LS.power, baseline: AT.r })
    // label + live value as one string, centred as a whole (value counted as two digits)
    // -1.5 deg: the firmware draws an R mirrored when the glyph sits at ~90-91 deg (seen in the simulator)
    const hrText = arcText({ text: 'HEART RATE 89', at: 90 - LS.hr / 2 - 1.5, span: LS.hr, baseline: AT.r }) // live value set in showHeart
    // HRV, BioCharge: no JS sensor, so the word and the bound value are two widgets on one radius, value one space after the word
    const bioTotal = LS.bio + LS.gapB + LS.valB, bioEnd = 180 + bioTotal / 2 // mode 1 reads from its end angle downwards
    arcText({ text: 'HYBRIDCHARGE', center: 180, span: LS.bio, at: bioEnd, baseline: AT.rBottom, mode: 1 })
    arcValue({ type: hmUI.data_type.BIO_CHARGE, demo: '92', at: bioEnd - LS.bio - LS.gapB, span: LS.valB, baseline: AT.rBottom, mode: 1 })
    const hrvTotal = LS.hrv + LS.gap + LS.val, hrvStart = -90 - hrvTotal / 2 - 2 // -2 deg: same firmware glitch, a V at ~270 deg
    arcText({ text: 'HRV', center: -90, span: LS.hrv, at: hrvStart, baseline: AT.r })
    arcValue({ type: hmUI.data_type.HRV, demo: '72', at: hrvStart + LS.hrv + LS.gap, span: LS.val, baseline: AT.r })

    // weather
    const wxIcon = img('w_25', NORMAL, s(209) - Math.round(META.w_25.w / 2), s(105) - Math.round(META.w_25.h / 2)) // w_<i>: official icon of weather index i, 25 = unknown
    bound({ type: hmUI.data_type.WEATHER_CURRENT, set: 'd32', x: 242, y: 85, w: 90, negative_image: png('u_minus32'), unit: png('u_deg32'), demo: '22' })
    bound({ type: hmUI.data_type.WIND_SPEED, set: 'd21', x: 182, y: 141, w: 80, unit: png('u_kmh21'), demo: '18' })
    bound({ type: hmUI.data_type.HUMIDITY, set: 'd21', x: 309, y: 141, w: 60, unit: png('u_pct21'), demo: '56' })

    // steps, date
    // field A: live value (only outside edit mode)
    const [, dtA, iconA, demoA, sepA] = FIELD_A.find((f) => f[0] === curA) || FIELD_A[0]
    // icon and value share the vertical axis x=146; the value is centre-aligned, so it stays centred for any digit count
    hmUI.createWidget(hmUI.widget.IMG, { x: s(146) - Math.round(META['ic_' + iconA].w / 2), y: META['ic_' + iconA].y + s(9.5), src: pa('ic_' + iconA), show_level: NORMAL_LIVE })
    bound({ type: dtA, set: 'd36', x: 146 - 60, y: 236, // the icon/value gap sits on the horizontal diameter (measured in the simulator)
      w: 120, align: 'center', dot_image: png(sepA), demo: demoA, show_level: NORMAL_LIVE })
    const weekText = text({ x: 342, base: 204, size: 21, color: accent, space: 1.5, align: 'center', w: 80 })
    const dayText = text({ x: 342, base: 262, size: 52, color: 0xffffff, font: FONT_B, align: 'center', w: 100, space: 3 })
    const monthText = text({ x: 342, base: 290, size: 21, color: 0xcfcfcf, space: 1.5, align: 'center', w: 80 })

    // inner box of ib_batt.svg (x -9..6, y -4..4 around 188,340), grown by the icon scale
    const BATT = { x: 188 - 9 * IS, y: 340 - 4 * IS, w: 15 * IS, h: 8 * IS }
    let battFill
    // field B: alarm icon (system-driven, only when an alarm is set) or battery / sunrise / sunset
    const [, dtB, iconB, , unitB] = FIELD_B.find((f) => f[0] === curB) || FIELD_B[0]
    if (iconB === 'alarm') { // always there: dimmed badge, the lit one is drawn over it only while an alarm is on
      hmUI.createWidget(hmUI.widget.IMG, { x: META.alarm_off.x, y: META.alarm_off.y, src: png('alarm_off'), show_level: NORMAL_LIVE })
      hmUI.createWidget(hmUI.widget.IMG_STATUS, { x: META.alarm.x, y: META.alarm.y, type: hmUI.system_status.CLOCK, src: pa('alarm'), show_level: NORMAL_LIVE })
    }
    else {
      hmUI.createWidget(hmUI.widget.IMG, { x: META[iconB].x, y: META[iconB].y, src: pa(iconB), show_level: NORMAL_LIVE })
      if (iconB === 'ib_batt') battFill = hmUI.createWidget(hmUI.widget.FILL_RECT, { // charge fill inside the outline, from the left
        x: s(BATT.x), y: s(BATT.y), w: 0, h: s(BATT.h), radius: 1, color: accent, show_level: NORMAL_LIVE })
      bound({ type: dtB, set: 'd17', x: 206, y: 330.5, w: 60, demo: dtB === hmUI.data_type.BATTERY ? '75' : '06:41',
        show_level: NORMAL_LIVE, ...(unitB === 'u_pct17' ? { unit: png(unitB) } : { dot_image: png(unitB) }) })
    }
    hmUI.createWidget(hmUI.widget.IMG, { x: META.bt_off.x, y: META.bt_off.y, src: png('bt_off'), show_level: NORMAL }) // dimmed badge, always
    const bt = hmUI.createWidget(hmUI.widget.IMG, { x: META.bt.x, y: META.bt.y, src: pa('bt'), show_level: NORMAL })
    // (bluetooth is not editable: it is a status, not a data slot)

    // hands, then the center cap on top
    const p = (n) => ({ x: META[n].pivot[0], y: META[n].pivot[1] })
    const hands = {
      hour_centerX: C, hour_centerY: C, hour_posX: p('hour').x, hour_posY: p('hour').y, hour_path: png('hour'),
      minute_centerX: C, minute_centerY: C, minute_posX: p('minute').x, minute_posY: p('minute').y, minute_path: png('minute'),
      show_level: NORMAL,
    }
    if (secSel !== SEC_OFF) Object.assign(hands, {
      second_centerX: C, second_centerY: C, second_posX: p('second').x, second_posY: p('second').y,
      second_path: secSel === SEC_ACC ? pa('second_accent') : png('second'),
    })
    pointer(hands)
    img('center', NORMAL)

    // ===== taps: open the system screen of a value (like the stock face); normal mode only, edit mode keeps its frames =====
    const TAP = hmUI.show_level.ONLY_NORMAL
    const tap = (type, [x, y, w, h]) => type !== undefined && hmUI.createWidget(hmUI.widget.IMG_CLICK, { x: s(x), y: s(y), w: s(w), h: s(h), src: png('tap'), type, show_level: TAP })
    // no data type for these: a transparent BUTTON (FILL_RECT got no clicks on the watch) that launches a system app
    const tapApp = (open, [x, y, w, h]) => hmUI.createWidget(hmUI.widget.BUTTON, { x: s(x), y: s(y), w: s(w), h: s(h), text: '',
      normal_src: png('tap'), press_src: png('tap'), show_level: TAP, click_func: () => { try { open() } catch (e) { console.log('tap ' + e) } } })
    const native = (appId) => () => launchApp({ appId, native: true }) // only an app's start screen: sub-pages are refused
    tap(D.BATTERY, [150, 34, 180, 58]) // POWER
    tap(D.WEATHER_CURRENT, [176, 72, 160, 58]) // icon + temperature
    tap(D.WIND_SPEED, [136, 136, 104, 38])
    tap(D.HUMIDITY, [256, 136, 106, 38])
    tap(D.HEART, [404, 130, 66, 220])
    tap(D.HEART, [10, 130, 66, 220]) // HRV: IMG_CLICK with HRV does nothing on the watch, the heart rate app shows HRV
    tap(D.BIO_CHARGE, [130, 384, 220, 70])
    tap(dtA, [84, 204, 126, 78]) // field A: steps / calories / ...
    tap(dtB === undefined ? D.ALARM_CLOCK : dtB, [160, 316, 62, 46]) // field B: alarm list or the chosen value
    // Bluetooth: Settings home. The firmware's Bluetooth page (Settings_bluetoothhomeScreen) is not reachable from JS: launchApp
    // with that url / params, router push and hmSysApi.startApp/launchApp all refused it in the simulator (2026-12-21)
    tapApp(native(SYSTEM_APP_SETTING), [262, 316, 60, 46])
    tapApp(native(SYSTEM_APP_CALENDAR), [298, 180, 90, 118]) // date

    // ===== AOD (always on): grey ring, no seconds, outline hands =====
    const AOD_DY = 18 // px: steps icon/value gap on the horizontal diameter (measured in the simulator)
    hmUI.createWidget(hmUI.widget.FILL_RECT, { x: 0, y: 0, w: SIZE, h: SIZE, color: 0x000000, show_level: AOD })
    img('aod_ring', AOD) // bitmap: CANVAS has no drawing methods in AOD mode (verified in the simulator)
    const btAod = img('bt_aod', AOD, META.bt_aod.x + s(10), META.bt_aod.y) // after the AOD background, or the black rect covers it
    img('aod_marker', AOD)
    ;[['12', 240, 44], ['3', 436, 240], ['6', 240, 436], ['9', 44, 240]].forEach(([t, x, y]) =>
      text({ x, base: y + 10, size: 30, text: t, color: 0x8a8a8a, align: 'center', w: 40, level: AOD }))
    img('steps_aod', AOD, META.steps_aod.x, META.steps_aod.y - s(10) + AOD_DY)
    const stepsAod = text({ x: 138, base: 254 + AOD_DY / K, size: 36, color: 0x9a9a9a, align: 'center', w: 130, level: AOD, space: 3 })
    const weekAod = text({ x: 342, base: 204, size: 21, color: 0x8a8a8a, space: 1.5, align: 'center', w: 80, level: AOD })
    const dayAod = text({ x: 342, base: 262, size: 52, color: 0x9a9a9a, align: 'center', w: 100, level: AOD, space: 3 })
    img('battery_aod', AOD)
    const batAod = text({ x: 208, base: 349, size: 18, color: 0x9a9a9a, font: FONT_B, align: 'center', level: AOD, w: 50 }) // inside the battery body
    pointer({
      hour_centerX: C, hour_centerY: C, hour_posX: p('hour_aod').x, hour_posY: p('hour_aod').y, hour_path: png('hour_aod'),
      minute_centerX: C, minute_centerY: C, minute_posX: p('minute_aod').x, minute_posY: p('minute_aod').y, minute_path: png('minute_aod'),
      show_level: AOD,
    })
    img('center_aod', AOD)

    // ===== data =====
    const setText = (w, v) => w.setProperty(hmUI.prop.TEXT, String(v))
    const showSteps = () => setText(stepsAod, DEMO ? 8670 : step.getCurrent())
    const showBattery = () => {
      const v = DEMO ? 75 : battery.getCurrent()
      powerArc.setProperty(hmUI.prop.LEVEL, v)
      if (battFill) battFill.setProperty(hmUI.prop.W, Math.max(1, Math.round(s(BATT.w) * v / 100)))
      setText(powerText, 'POWER ' + v + '%'); setText(batAod, v)
    }
    // scale: resting HR (measured, HeartRate.getResting) .. 220 - age (the range the HEART data type documents)
    let hrMax = 190
    try { hrMax = 220 - (getProfile().age || 30) } catch (e) { console.log('profile ' + e) }
    const showHeart = () => {
      const hr = DEMO ? 86 : heart.getLast()
      setText(hrText, 'HEART RATE ' + (hr > 0 ? hr : '--'))
      let rest = 55
      try { rest = heart.getResting() || 55 } catch (e) { /* keep default */ }
      hrArc.setProperty(hmUI.prop.LEVEL, DEMO ? 60 : clamp(Math.round(((hr - rest) / (hrMax - rest)) * 100), 0, 100))
    }
    const showDate = () => {
      const w = DEMO ? 'THU' : WEEK[time.getDay() - 1], d = DEMO ? '08' : String(time.getDate()).padStart(2, '0'), m = DEMO ? 'FEB' : MONTH[time.getMonth() - 1]
      setText(weekText, w); setText(weekAod, w); setText(dayText, d); setText(dayAod, d)
      setText(monthText, m)
    }
    const showWeather = () => {
      const f = weather.getForecast().forecastData
      const idx = DEMO ? 3 : f && f.count > 0 ? f.data[0].index : 25
      wxIcon.setProperty(hmUI.prop.SRC, png('w_' + (idx >= 0 && idx <= 28 ? idx : 25)))
    }
    const showBt = () => {
      const on = !!connectStatus()
      bt.setProperty(hmUI.prop.VISIBLE, on); btAod.setProperty(hmUI.prop.VISIBLE, on)
    }
    const all = () => { showSteps(); showBattery(); showHeart(); showDate(); showWeather(); showBt() }
    all()
    step.onChange(showSteps)
    battery.onChange(showBattery)
    heart.onLastChange(showHeart)
    time.onPerMinute(all) // date, weather and Bluetooth state are refreshed once a minute
  },
})
