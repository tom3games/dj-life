// スクラッチの音（AudioWorklet）。円盤の角度＝レコードの位置。指の速さ・向きで読み出す速さが変わり、逆向きなら逆に鳴る。
// 本体と同じ計算を Node の検査でも使えるように、計算は ScratchCore に分けてある（tools/scratch-test.mjs）
export class ScratchCore {
  constructor(sr) {
    this.sr = sr; this.L = null; this.R = null; this.n = 0
    this.pos = 0; this.target = 0; this.touch = false
    this.vel = 0; this.gain = 0
    // 位置を追う速さ（小さいほど指にぴったり付く・大きいほど滑らか）。6ms
    this.follow = 1 - Math.exp(-1 / (sr * 0.006))
    this.gfollow = 1 - Math.exp(-1 / (sr * 0.004))
  }
  setSample(L, R) { this.L = L; this.R = R || L; this.n = L.length }
  // target はレコードの位置（秒）。触っている間だけ鳴る
  set(target, touch) { if (touch && !this.touch) { this.pos = target * this.sr; this.gain = 0 } this.target = target; this.touch = touch }
  render(outL, outR, len) {
    const n = this.n, sr = this.sr
    if (!n) { outL.fill(0); outR.fill(0); return }
    for (let i = 0; i < len; i++) {
      const tgt = this.target * sr
      const prev = this.pos
      if (this.touch) this.pos += (tgt - this.pos) * this.follow
      const v = this.pos - prev   // 1サンプルあたりに進んだ量（1 = 普通の速さ、負 = 逆回し）
      this.vel = v
      // 止まっている時は無音、動かすほど大きく（ただし普通の速さで頭打ち）。触っていなければ無音
      const want = this.touch ? Math.min(1, Math.abs(v) * 1.6) : 0
      this.gain += (want - this.gain) * this.gfollow
      let p = this.pos % n; if (p < 0) p += n
      const i0 = p | 0, f = p - i0, i1 = (i0 + 1) % n
      outL[i] = (this.L[i0] * (1 - f) + this.L[i1] * f) * this.gain
      outR[i] = (this.R[i0] * (1 - f) + this.R[i1] * f) * this.gain
    }
  }
}
if (typeof registerProcessor === 'function') {
  registerProcessor('scratch', class extends AudioWorkletProcessor {
    constructor() {
      super(); this.core = new ScratchCore(sampleRate)
      this.port.onmessage = e => {
        const d = e.data
        if (d.sample) this.core.setSample(d.sample[0], d.sample[1])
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
