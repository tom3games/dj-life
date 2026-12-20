// スクラッチの音（AudioWorklet）。いま流れている曲そのものを、指でレコードを前後に動かした分だけ前後に読む。
// 指の速さ＝読む速さ（速いほど高い音・逆向きは逆再生）。止めれば無音、離すとモーターで回り直す（0.05秒の時定数で普通の速さへ）。
// 曲は前後数秒の「窓」だけを受け取る（全部送ると重い）。target は曲の中の位置（秒）。
// 本体と同じ計算を Node の検査でも使えるように、計算は ScratchCore に分けてある（tools/scratch-test.mjs）
export class ScratchCore {
  constructor(sr) {
    this.sr = sr; this.L = null; this.R = null; this.n = 0; this.start = 0
    this.pos = 0; this.target = 0; this.touch = false
    this.vel = 0; this.gain = 0; this.spin = 0
    // 位置を追う速さ（小さいほど指にぴったり付く）。2ms
    this.follow = 1 - Math.exp(-1 / (sr * 0.002))
    this.gUp = 1 - Math.exp(-1 / (sr * 0.0015))
    this.gDown = 1 - Math.exp(-1 / (sr * 0.004))
    this.spinUp = 1 - Math.exp(-1 / (sr * 0.05))
    this.relFade = 1 - Math.exp(-1 / (sr * 0.07))
    this.lp = [0, 0]; this.nz = 0; this.seed = 12345
    // 指の位置は画面の更新ごと（8〜16ms おき）にしか届かない。そのままだと階段状に動いて「ブルブル」鳴るので、
    // 直前2回から速さを出して、次が届くまでその速さで進めておく（最長 25ms）
    this.clock = 0; this.lastSet = -1; this.lastT = 0; this.tv = 0; this.hold = sr * 0.025
  }
  // 窓を差し替える。触っている最中でも、読んでいる位置が飛ばないように付け替える
  setSample(L, R, start = 0) {
    if (this.n) this.pos += (this.start - start) * this.sr
    this.L = L; this.R = R || L; this.n = L.length; this.start = start
  }
  set(target, touch) {
    if (touch && !this.touch) { this.pos = (target - this.start) * this.sr; this.gain = 0; this.spin = 0; this.tv = 0 }
    else if (touch) {
      const d = this.clock - this.lastSet
      this.tv = d > 0 && d < this.sr * 0.05 ? (target - this.lastT) / d : 0
      // 予測で先に進んでいた分は、新しい位置から差し引かずにそのまま追わせる（遅れを足さない）
    }
    this.lastSet = this.clock; this.lastT = target
    this.cur = target
    if (!touch && this.touch) this.spin = Math.max(0, this.vel)   // 離した: 今の速さからモーターで回り直す
    this.target = target; this.touch = touch
  }
  render(outL, outR, len) {
    const n = this.n, sr = this.sr
    if (!n) { outL.fill(0); outR.fill(0); return }
    for (let i = 0; i < len; i++) {
      const prev = this.pos
      this.clock++
      if (this.touch) {
        if (this.clock - this.lastSet < this.hold) this.cur += this.tv
        this.pos += ((this.cur - this.start) * sr - this.pos) * this.follow
      }
      else { this.spin += (1 - this.spin) * this.spinUp; this.pos += this.spin }
      const v = this.pos - prev   // 1サンプルあたりに進んだ量（1 = 普通の速さ、負 = 逆回し）
      this.vel = v
      const a = Math.abs(v)
      // 音の大きさ: 本物はほぼ止まった時だけ聞こえなくなる（低すぎる音になる）。0.03 以下で消え、0.2 でほぼ全開
      const want = this.touch ? Math.min(1, Math.max(0, (a - 0.03) / 0.17)) : 0
      this.gain += (want - this.gain) * (this.touch ? (want > this.gain ? this.gUp : this.gDown) : this.relFade)
      const p = this.pos
      let l = 0, r = 0
      if (p >= 0 && p < n - 1) {
        const i0 = p | 0, f = p - i0
        l = this.L[i0] * (1 - f) + this.L[i0 + 1] * f
        r = this.R[i0] * (1 - f) + this.R[i0 + 1] * f
      }
      // ゆっくりだと針の音はこもり、速いほど高い音まで出る（低い通過のフィルタを速さで開く）
      const k = Math.min(1, 0.08 + a * 0.9)
      this.lp[0] += (l - this.lp[0]) * k; this.lp[1] += (r - this.lp[1]) * k
      // 針と盤のこすれる音（速さに比例・ごく小さく）
      this.seed = (this.seed * 1664525 + 1013904223) >>> 0
      this.nz += ((this.seed / 4294967296 - 0.5) - this.nz) * 0.35
      const fr = this.touch ? this.nz * Math.min(0.05, a * 0.03) : 0
      outL[i] = this.lp[0] * this.gain + fr
      outR[i] = this.lp[1] * this.gain + fr
    }
  }
}
if (typeof registerProcessor === 'function') {
  registerProcessor('scratch', class extends AudioWorkletProcessor {
    constructor() {
      super(); this.core = new ScratchCore(sampleRate)
      this.port.onmessage = e => {
        const d = e.data
        if (d.sample) this.core.setSample(d.sample[0], d.sample[1], d.start || 0)
        if (d.t != null) { this.core.set(d.t, d.touch); if (d.ping != null) this.port.postMessage({ pong: d.ping, at: currentTime }) }
      }
    }
    process(_, outputs) {
      const o = outputs[0]; if (!o || !o[0]) return true
      this.core.render(o[0], o[1] || o[0], o[0].length)
      return true
    }
  })
}
