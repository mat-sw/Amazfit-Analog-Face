// Side-by-side: reference | emulator capture | abs difference.
// usage: node tools/compare.mjs <emulator-capture.png> <reference.png> <out.png> [size=466]
// The capture is a retina (2x) screenshot of the QEMU window: 32pt title bar on top, face below.
import { PNG } from 'pngjs'
import { readFileSync, writeFileSync } from 'node:fs'

const [capPath, refPath, outPath, sizeArg] = process.argv.slice(2)
const N = Number(sizeArg ?? 466)
const load = (p) => PNG.sync.read(readFileSync(p))

function resample(src, sx, sy, sw, sh, n) { // bilinear (area-averaged when shrinking), returns n x n RGBA
  const out = new Uint8Array(n * n * 4)
  const k = sw / n
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const acc = [0, 0, 0, 0]; let cnt = 0
    const x0 = sx + x * k, y0 = sy + y * k
    for (let yy = Math.floor(y0); yy < Math.max(Math.floor(y0) + 1, Math.ceil(y0 + k)); yy++)
      for (let xx = Math.floor(x0); xx < Math.max(Math.floor(x0) + 1, Math.ceil(x0 + k)); xx++) {
        const i = (Math.min(yy, src.height - 1) * src.width + Math.min(xx, src.width - 1)) * 4
        for (let c = 0; c < 4; c++) acc[c] += src.data[i + c]
        cnt++
      }
    for (let c = 0; c < 4; c++) out[(y * n + x) * 4 + c] = acc[c] / cnt
  }
  return out
}

const cap = load(capPath), ref = load(refPath)
const scale = cap.width / N / 1 // capture pixels per face pixel (2 on retina)
const face = Math.round(N * scale)
const a = resample(ref, 0, 0, ref.width, ref.height, N)
const b = resample(cap, 0, cap.height - face, face, face, N)
const out = new PNG({ width: N * 3, height: N })
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const i = (y * N + x) * 4, o = (y * N * 3 + x) * 4
  for (let c = 0; c < 3; c++) {
    out.data[o + c] = a[i + c]
    out.data[o + N * 4 + c] = b[i + c]
    out.data[o + N * 8 + c] = Math.min(255, Math.abs(a[i + c] - b[i + c]) * 2)
  }
  out.data[o + 3] = out.data[o + N * 4 + 3] = out.data[o + N * 8 + 3] = 255
}
writeFileSync(outPath, PNG.sync.write(out))
console.log('wrote', outPath)
