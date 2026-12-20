// スクラッチの音の計算（worklet と同じ ScratchCore）を Node で鳴らさずに回し、指の速さ・向きで音が変わるかを数える
// node tools/scratch-test.mjs
import { ScratchCore } from '../js/scratch-worklet.js'
import { execFileSync } from 'node:child_process'
const SR = 48000
const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', '118.75', '-t', '0.86', '-i', 'snd/song_edm.mp3', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'])
const smp = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
// 指の動き（レコードの位置の時系列）を与えて、出てきた音の大きさ・高さ（ゼロ交差の数）・向きを測る
function run(posAt, sec = 0.4) {
  const c = new ScratchCore(SR); c.setSample(smp, smp)
  const N = Math.floor(sec * SR), out = new Float32Array(N), o2 = new Float32Array(128)
  let pos0 = null, moves = []
  for (let i = 0; i < N; i += 128) {
    const t = i / SR; c.set(posAt(t), true)
    c.render(out.subarray(i, i + 128), o2, Math.min(128, N - i))
    moves.push(c.vel)
  }
  let e = 0, zc = 0; for (let i = 1; i < N; i++) { e += out[i] * out[i]; if ((out[i] > 0) !== (out[i - 1] > 0)) zc++ }
  const v = moves.slice(10).reduce((a, b) => a + b, 0) / (moves.length - 10)
  return { rms: Math.sqrt(e / N), zcPerSec: zc / sec, meanVel: v }
}
const base = 0.2
const fwdSlow = run(t => base + t * 0.5), fwdFast = run(t => base + t * 1.6), back = run(t => base - t * 1.0), hold = run(t => base)
const res = { fwdSlow, fwdFast, back, hold }
for (const k in res) console.log(k, JSON.stringify(Object.fromEntries(Object.entries(res[k]).map(([a, b]) => [a, +b.toFixed(4)]))))
const ok = [
  ['前へ回すと前へ読む', fwdSlow.meanVel > 0],
  ['逆へ回すと逆に読む', back.meanVel < 0],
  ['速いほど音が高い（ゼロ交差が多い）', fwdFast.zcPerSec > fwdSlow.zcPerSec * 1.6],
  ['止めると無音', hold.rms < 0.002],
  ['動かすと鳴る', fwdSlow.rms > 0.02 && back.rms > 0.02],
]
let ng = 0; for (const [n, c] of ok) { console.log((c ? 'OK ' : 'NG ') + n); if (!c) ng++ }
process.exit(ng ? 1 : 0)
