// スクラッチの音の計算（worklet と同じ ScratchCore）を Node で鳴らさずに回し、指の速さ・向きで音が変わるかを数える。
// 前の版（tools/scratch-old-core.js: 曲の0.86秒を切り出して輪にした物）と今の版（曲の今の位置そのものを擦る）を同じ指の動きで比べ、
// shots/scratch-old.wav・scratch-new.wav に書き出す。node tools/scratch-test.mjs
import { ScratchCore } from '../js/scratch-worklet.js'
import { ScratchCore as OldCore } from './scratch-old-core.js'
import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'
const SR = 48000, AT = 118.75
const dec = (ss, t) => { const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(ss), '-t', String(t), '-i', 'snd/song_edm.mp3', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 26 }); return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)) }
const slice = dec(AT, 0.86), win = dec(AT - 3, 8)
// 指の動き: 0.25秒止め → 8分の往復（前へ0.12秒分・戻す）を8回 → 0.3秒止め → 速い往復4回
function finger(t) {
  if (t < 0.25) return 0
  let u = t - 0.25
  const P = 0.25   // 1往復 0.25秒
  if (u < P * 8) { const ph = (u % P) / P; return 0.12 * (ph < 0.5 ? ph * 2 : 2 - ph * 2) }
  u -= P * 8
  if (u < 0.3) return 0
  u -= 0.3
  const Q = 0.12; if (u < Q * 4) { const ph = (u % Q) / Q; return 0.16 * (ph < 0.5 ? ph * 2 : 2 - ph * 2) }
  return 0
}
const SEC = 0.25 + 0.25 * 8 + 0.3 + 0.12 * 4 + 0.2
function render(kind) {
  const c = kind === 'old' ? new OldCore(SR) : new ScratchCore(SR)
  if (kind === 'old') c.setSample(slice, slice); else c.setSample(win, win, AT - 3)
  const N = Math.floor(SEC * SR), out = new Float32Array(N), o2 = new Float32Array(128), vel = []
  // 指の位置は画面の更新（約 8ms ごと）で届く
  let nextEv = 0, pos = 0
  for (let i = 0; i < N; i += 128) {
    const t = i / SR
    const touch = t < SEC - 0.2
    // 指の位置は動いた時だけ届く（本物の pointermove と同じ）
    if (t >= nextEv) { const np = finger(t); nextEv += 1 / 120; if (np !== pos || i === 0 || !touch) { pos = np; c.set(kind === 'old' ? 0.3 + pos : AT + pos, touch) } }
    c.render(out.subarray(i, i + 128), o2, Math.min(128, N - i)); vel.push(c.vel)
  }
  return { out, vel }
}
function measure({ out, vel }) {
  const at = s => Math.floor(s * SR)
  const rms = (a, b) => { let e = 0; for (let i = at(a); i < at(b); i++) e += out[i] * out[i]; return Math.sqrt(e / (at(b) - at(a))) }
  // 1) 止めている間（最初の0.25秒・途中の0.3秒）の音
  const still = Math.max(rms(0.02, 0.24), rms(2.3, 2.5))
  // 2) 動かし始めてから音が立ち上がるまで（最初の山の半分の大きさに届くまで）
  let pk = 0; for (let i = at(0.25); i < at(0.37); i++) pk = Math.max(pk, Math.abs(out[i]))
  let rise = null; for (let i = at(0.25); i < at(0.37); i++) if (Math.abs(out[i]) >= pk * 0.5) { rise = (i / SR - 0.25) * 1000; break }
  // 3) 指の位置が飛び飛びに届くことによる速さのガタつき（遅い往復の間、128サンプルごとの速さの変化の平均 ÷ 速さの平均）
  const vs = vel.slice(Math.ceil(0.3 * SR / 128), Math.floor(2.2 * SR / 128))
  let dv = 0, av = 0; for (let k = 1; k < vs.length; k++) { dv += Math.abs(vs[k] - vs[k - 1]); av += Math.abs(vs[k]) }
  const jitter = dv / av
  // 4) 音の高さが指の速さで変わる: 遅い往復と速い往復の 1秒あたりゼロ交差
  const zc = (a, b) => { let z = 0; for (let i = at(a) + 1; i < at(b); i++) if ((out[i] > 0) !== (out[i - 1] > 0)) z++; return z / (b - a) }
  const zSlow = zc(0.25, 2.25), zFast = zc(2.55, 3.03)
  // 5) 往復のたびの音の切れ目（向きが変わる瞬間に一度小さくなる）: 遅い往復8回の中の 5ms 区切りの大きさの最小/最大
  let mn = 1, mx = 0; for (let s = 0.3; s < 2.2; s += 0.002) { const r = rms(s, s + 0.002); mn = Math.min(mn, r); mx = Math.max(mx, r) }
  return { stillRms: +still.toFixed(4), riseMs: rise && +rise.toFixed(1), jitter: +jitter.toFixed(3), zcSlow: Math.round(zSlow), zcFast: Math.round(zFast), pitchRatio: +(zFast / zSlow).toFixed(2), dipRatio: +(mn / mx).toFixed(3) }
}
const wav = (f, x) => { const b = Buffer.alloc(44 + x.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40); for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2); writeFileSync(f, b) }
mkdirSync('shots', { recursive: true })
const res = {}
for (const k of ['old', 'new']) { const r = render(k); res[k] = measure(r); wav(`shots/scratch-${k}.wav`, r.out); console.log(k, JSON.stringify(res[k])) }
const n = res.new
// 向き（前後）の確認は今の版だけ
const c = new ScratchCore(SR); c.setSample(win, win, AT - 3); const o = new Float32Array(480), o2 = new Float32Array(480)
c.set(AT, true); c.render(o, o2, 400); c.set(AT + 0.004, true); c.render(o, o2, 96); const fwd = c.vel
c.render(o, o2, 400); c.set(AT - 0.004, true); c.render(o, o2, 96); const back = c.vel
const ok = [
  ['前へ回すと前へ・戻すと逆に読む', fwd >= 0 && back < 0],
  ['止めると無音', n.stillRms < 0.002],
  ['動かして 1コマ（8.3ms）＋4ms 以内に音が立つ', n.riseMs != null && n.riseMs <= 12.5],
  ['速さのガタつきが前の版の半分以下', n.jitter < res.old.jitter * 0.5],
  ['速い往復の方が音が高い（1.3倍以上）', n.pitchRatio > 1.3],
]
let ng = 0; for (const [m, x] of ok) { console.log((x ? 'OK ' : 'NG ') + m); if (!x) ng++ }
process.exit(ng ? 1 : 0)
