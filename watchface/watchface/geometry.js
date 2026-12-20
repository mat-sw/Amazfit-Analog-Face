// Design angles are degrees clockwise from 12 o'clock. ARC widgets use 0 = 3 o'clock
// (docs), so subtract 90. Clockwise-positive is assumed and verified in the simulator.
export const arcAngles = (startDeg, endDeg) => ({ start: Math.round(startDeg - 90), end: Math.round(endDeg - 90) })

// Rect of w x h centred on the circle of radius r at angle deg (clockwise from 12), rotated by deg.
export function tickRect(c, r, deg, w, h) {
  const a = (deg * Math.PI) / 180
  const cx = c + r * Math.sin(a), cy = c - r * Math.cos(a)
  return { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h, angle: deg }
}
