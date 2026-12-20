// 曲を実際の音から測る: BPM・最初の拍の位置・小節ごとの音量（全体と低音）。曲データ（js/songs.js）の数字はこれで決める
// 使い方: node tools/analyze.mjs <音声ファイル> [bpm下限=85] [bpm上限=150]
import { execFileSync } from 'node:child_process'
const [file, lo = 85, hi = 150, fixed] = process.argv.slice(2)
const SR = 11025
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 })
const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
const dur = x.length / SR
// 低音（1極の低域通過 ~150Hz）
const a = Math.exp(-2 * Math.PI * 150 / SR)
const low = new Float32Array(x.length); let y = 0
for (let i = 0; i < x.length; i++) { y = a * y + (1 - a) * x[i]; low[i] = y }
// 100Hz のフレームで音量と立ち上がり
const H = SR / 100 | 0, nF = Math.floor(x.length / H)
const e = new Float32Array(nF), el = new Float32Array(nF)
for (let f = 0; f < nF; f++) { let s = 0, sl = 0; for (let i = f * H; i < (f + 1) * H; i++) { s += x[i] * x[i]; sl += low[i] * low[i] } e[f] = Math.sqrt(s / H); el[f] = Math.sqrt(sl / H) }
const flux = new Float32Array(nF)
for (let f = 1; f < nF; f++) { const d1 = Math.log(1e-4 + e[f]) - Math.log(1e-4 + e[f - 1]); const d2 = Math.log(1e-4 + el[f]) - Math.log(1e-4 + el[f - 1]); flux[f] = Math.max(0, d1) + 1.5 * Math.max(0, d2) }
// BPM: 立ち上がりの自己相関（0.01 BPM 刻みで櫛を当てる）
let best = 0, bpm = fixed ? +fixed : 0
for (let b = +lo; !fixed && b <= +hi; b += 0.01) {
  const p = 6000 / b; let s = 0, n = 0
  for (let f = 0; f + 4 * p < nF; f += 1) { const v = flux[f]; if (!v) continue; s += v * (flux[Math.round(f + p)] + 0.5 * flux[Math.round(f + 2 * p)] + 0.5 * flux[Math.round(f + 4 * p)]); n++ }
  if (s > best) { best = s; bpm = b }
}
// 位相: 拍の格子に立ち上がりが一番乗る位置
const P = 6000 / bpm; let bp = 0, bs = -1
for (let o = 0; o < P; o += 0.25) { let s = 0; for (let t = o; t < nF; t += P) s += flux[Math.round(t)] || 0; if (s > bs) { bs = s; bp = o } }
const first = bp / 100
// 確かめ: 拍の上の立ち上がり ÷ 半拍ずらした所の立ち上がり（1.3 を超えれば拍が合っている）
let on = 0, off = 0
for (let t = bp; t + P / 2 < nF; t += P) { on += flux[Math.round(t)] || 0; off += flux[Math.round(t + P / 2)] || 0 }
const onOff = on / Math.max(1e-6, off)
console.log(JSON.stringify({ file, dur: +dur.toFixed(2), bpm: +bpm.toFixed(2), firstBeat: +first.toFixed(3), onOff: +onOff.toFixed(2) }))
// 小節（4拍）ごとの音量（dB）と低音
const bar = 4 * 60 / bpm
let out = []
for (let t = first, k = 0; t < dur; t += bar, k++) {
  const f0 = Math.floor(t * 100), f1 = Math.min(nF, Math.floor((t + bar) * 100)); let s = 0, sl = 0
  for (let f = f0; f < f1; f++) { s += e[f] * e[f]; sl += el[f] * el[f] }
  const n = Math.max(1, f1 - f0)
  out.push(`${k}@${t.toFixed(1)}:${(20 * Math.log10(Math.sqrt(s / n) + 1e-6)).toFixed(0)}/${(20 * Math.log10(Math.sqrt(sl / n) + 1e-6)).toFixed(0)}`)
}
console.log(out.join(' '))
