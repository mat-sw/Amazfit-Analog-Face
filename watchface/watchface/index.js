import * as hmUI from '@zos/ui'
import { Battery, HeartRate, Step, Time, Weather } from '@zos/sensor'
import { connectStatus } from '@zos/ble'
import { META, ACCENT, DEMO, PREVIEW_AOD } from './generated-meta.js'

// The design is 480x480, this watch (T-Rex 3 Pro 44 mm) is 466x466: design numbers go through s().
const SIZE = 466
const K = SIZE / 480
const C = SIZE / 2
const s = (n) => Math.round(n * K)
// PREVIEW_AOD swaps the two levels so the AOD layout can be inspected in normal mode (dev only)
const NORMAL = PREVIEW_AOD ? hmUI.show_level.ONLY_AOD : hmUI.show_level.ONLY_NORMAL
const AOD = PREVIEW_AOD ? hmUI.show_level.ONLY_NORMAL : hmUI.show_level.ONLY_AOD
const png = (name) => 'gen/' + name + '.png'
const FONT_SB = 'gen/BarlowCondensed-SemiBold.ttf'
const FONT_B = 'gen/BarlowCondensed-Bold.ttf'
const WEEK = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
const MONTH = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
// Zepp OS weather index 0..28 -> icon name
const WEATHER_ORDER = ['cloudy', 'showers', 'snow', 'sunny', 'overcast', 'light_rain', 'light_snow', 'rain', 'snow', 'snow',
  'heavy_rain', 'dust', 'sleet', 'fog', 'fog', 'storm', 'snow', 'dust', 'heavy_rain', 'sleet',
  'storm', 'heavy_rain', 'dust', 'dust', 'heavy_rain', 'unknown', 'cloudy_night', 'showers_night', 'clear_night']

const img = (name, level, x, y) => hmUI.createWidget(hmUI.widget.IMG, {
  x: x ?? META[name].x, y: y ?? META[name].y, src: png(name), show_level: level,
})

// Text positioned by baseline in design pixels. align: left | center | right around x.
const ALIGN = { left: hmUI.align.LEFT, center: hmUI.align.CENTER_H, right: hmUI.align.RIGHT }
function text({ x, base, size, text: t = '', color, font = FONT_SB, align = 'left', space = 0, level = NORMAL, w = 120 }) {
  const px = Math.round(size * K), h = Math.round(px * 1.5), bw = s(w)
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
  bio: { from: 220, to: 140, width: s(14) }, // fills from 220 (left)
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
    end_angle: Math.round(a.to - dir * cap), line_width: a.width, color: ACCENT, level: 0, show_level: NORMAL, ...extra,
  })
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

WatchFace({
  build() {
    const battery = new Battery(), heart = new HeartRate(), step = new Step(), time = new Time(), weather = new Weather()

    // ===== NORMAL =====
    hmUI.createWidget(hmUI.widget.FILL_RECT, { x: 0, y: 0, w: SIZE, h: SIZE, color: 0x000000, show_level: NORMAL })

    // ticks: one CANVAS; 12/3/6/9 are left out for the numerals
    const ticks = hmUI.createWidget(hmUI.widget.CANVAS, { x: 0, y: 0, w: SIZE, h: SIZE, show_level: NORMAL })
    for (let i = 0; i < 60 && ticks.setPaint; i++) { // CANVAS only draws on the normal layer
      if (i % 15 === 0) continue
      const major = i % 5 === 0, [r0, r1] = major ? [224 * K, 236 * K] : [228 * K, 236 * K], t = (i * Math.PI) / 30
      ticks.setPaint({ color: major ? 0xe9e9e9 : 0x4a4a4a, line_width: major ? s(4) : 2 })
      ticks.drawLine({ x1: C + r0 * Math.sin(t), y1: C - r0 * Math.cos(t), x2: C + r1 * Math.sin(t), y2: C - r1 * Math.cos(t) })
    }
    ;[['12', 240, 14], ['3', 464, 241], ['6', 240, 465], ['9', 16, 241]].forEach(([t, x, y]) =>
      text({ x, base: y + 9, size: 26, text: t, color: 0xe9e9e9, font: FONT_B, align: 'center', w: 40 }))

    Object.values(ARCS).forEach(track)
    const powerArc = fill(ARCS.power)
    const hrArc = fill(ARCS.hr)
    fill(ARCS.bio, DEMO ? { level: 92 } : { type: hmUI.data_type.BIO_CHARGE })
    fill(ARCS.hrv, DEMO ? { level: 60 } : { type: hmUI.data_type.HRV })
    img('bio_mask', NORMAL)
    ;['label_power', 'label_hr', 'label_bio', 'label_hrv', 'btn_flashlight', 'btn_runner', 'btn_dots', 'btn_card',
      'wind', 'drop', 'steps'].forEach((n) => img(n, NORMAL))

    // values next to the arc labels
    const powerText = text({ x: 254, base: 56, size: 17, color: 0xe9e9e9, space: 1 })
    bound({ type: hmUI.data_type.HEART, set: 'd17', x: 410, y: 232, align: 'right', demo: '89' })
    bound({ type: hmUI.data_type.BIO_CHARGE, set: 'd17', x: 273, y: 419, demo: '92' })
    bound({ type: hmUI.data_type.HRV, set: 'd17', x: 72, y: 232, demo: '72' })

    // weather
    const wxIcon = img('w_unknown', NORMAL, s(186), s(90))
    bound({ type: hmUI.data_type.WEATHER_CURRENT, set: 'd32', x: 236, y: 96, w: 90, negative_image: png('u_minus32'), unit: png('u_deg32'), demo: '26' })
    bound({ type: hmUI.data_type.WIND_SPEED, set: 'd21', x: 191, y: 144, w: 80, unit: png('u_kmh21'), demo: '18' })
    bound({ type: hmUI.data_type.HUMIDITY, set: 'd21', x: 279, y: 144, w: 60, unit: png('u_pct21'), demo: '56' })

    // steps, date
    const stepsText = text({ x: 146, base: 254, size: 36, color: 0xffffff, font: FONT_B, align: 'center', w: 130, space: 3 })
    const weekText = text({ x: 342, base: 218, size: 17, color: ACCENT, space: 1.5, align: 'center', w: 80 })
    const dayText = text({ x: 342, base: 256, size: 42, color: 0xffffff, font: FONT_B, align: 'center', w: 80, space: 3 })
    const monthText = text({ x: 342, base: 278, size: 17, color: 0xcfcfcf, space: 1.5, align: 'center', w: 80 })

    // status: alarm (system-driven), bluetooth (only while connected)
    hmUI.createWidget(hmUI.widget.IMG_STATUS, { x: META.alarm.x, y: META.alarm.y, type: hmUI.system_status.CLOCK, src: png('alarm'), show_level: NORMAL })
    const bt = img('bt', NORMAL)

    // hands, then the center cap on top
    const p = (n) => ({ x: META[n].pivot[0], y: META[n].pivot[1] })
    hmUI.createWidget(hmUI.widget.TIME_POINTER, {
      hour_centerX: C, hour_centerY: C, hour_posX: p('hour').x, hour_posY: p('hour').y, hour_path: png('hour'),
      minute_centerX: C, minute_centerY: C, minute_posX: p('minute').x, minute_posY: p('minute').y, minute_path: png('minute'),
      second_centerX: C, second_centerY: C, second_posX: p('second').x, second_posY: p('second').y, second_path: png('second'),
      show_level: NORMAL,
    })
    img('center', NORMAL)

    // ===== AOD (always on): grey ring, no seconds, outline hands =====
    hmUI.createWidget(hmUI.widget.FILL_RECT, { x: 0, y: 0, w: SIZE, h: SIZE, color: 0x000000, show_level: AOD })
    img('aod_ring', AOD) // bitmap: CANVAS has no drawing methods in AOD mode (verified in the simulator)
    const btAod = img('bt_aod', AOD) // after the AOD background, or the black rect covers it
    img('aod_marker', AOD)
    ;[['12', 240, 44], ['3', 436, 240], ['6', 240, 436], ['9', 44, 240]].forEach(([t, x, y]) =>
      text({ x, base: y + 10, size: 30, text: t, color: 0x8a8a8a, align: 'center', w: 40, level: AOD }))
    img('steps_aod', AOD)
    const stepsAod = text({ x: 138, base: 254, size: 36, color: 0x9a9a9a, align: 'center', w: 130, level: AOD, space: 3 })
    const weekAod = text({ x: 342, base: 218, size: 17, color: 0x8a8a8a, space: 1.5, align: 'center', w: 80, level: AOD })
    const dayAod = text({ x: 342, base: 256, size: 42, color: 0x9a9a9a, align: 'center', w: 80, level: AOD, space: 3 })
    img('battery_aod', AOD)
    const batAod = text({ x: 228, base: 348, size: 19, color: 0x9a9a9a, level: AOD, w: 50 })
    hmUI.createWidget(hmUI.widget.TIME_POINTER, {
      hour_centerX: C, hour_centerY: C, hour_posX: p('hour_aod').x, hour_posY: p('hour_aod').y, hour_path: png('hour_aod'),
      minute_centerX: C, minute_centerY: C, minute_posX: p('minute_aod').x, minute_posY: p('minute_aod').y, minute_path: png('minute_aod'),
      show_level: AOD,
    })
    img('center_aod', AOD)

    // ===== data =====
    const setText = (w, v) => w.setProperty(hmUI.prop.TEXT, String(v))
    const showSteps = () => { const v = DEMO ? 8432 : step.getCurrent(); setText(stepsText, v); setText(stepsAod, v) }
    const showBattery = () => {
      const v = DEMO ? 89 : battery.getCurrent()
      powerArc.setProperty(hmUI.prop.LEVEL, v)
      setText(powerText, v + '%'); setText(batAod, v + '%')
    }
    const showHeart = () => hrArc.setProperty(hmUI.prop.LEVEL, DEMO ? 60 : clamp(Math.round(((heart.getLast() - 40) / 140) * 100), 0, 100))
    const showDate = () => {
      const w = DEMO ? 'THU' : WEEK[time.getDay() - 1], d = DEMO ? '08' : String(time.getDate()).padStart(2, '0'), m = DEMO ? 'FEB' : MONTH[time.getMonth() - 1]
      setText(weekText, w); setText(weekAod, w); setText(dayText, d); setText(dayAod, d)
      setText(monthText, m)
    }
    const showWeather = () => {
      const f = weather.getForecast().forecastData
      const idx = DEMO ? 3 : f && f.count > 0 ? f.data[0].index : 25
      wxIcon.setProperty(hmUI.prop.SRC, png('w_' + (WEATHER_ORDER[idx] || 'unknown')))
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
