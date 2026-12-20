// 音の部分（画面の演出とは分ける）。曲のデッキ・音量のつまみ・スクラッチ・効果音ボタン・客の声
// 曲の音量（つまみ）と、客の声・効果音・UI の音は別の道で混ぜる（つまみは曲の道だけに効く）
import { ScratchCore } from './scratch-worklet.js?v=3'

export const Audio = {
  ctx: null, muted: false, bufs: {}, song: null, src: null, startAt: 0, offset: 0,
  fader: 0.8, faderGain: null, scratchMode: 'none', calls: {}, lat: { handler: [], ping: [] },
  // 音を鳴らせない時（無音の検査・iOS で最初の操作の前）も曲の時間は進める
  fake: { on: true, t: 0, last: 0 },
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return
    const c = this.ctx = new AC({ latencyHint: 'interactive' })
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 1
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -10; this.comp.ratio.value = 4
    this.master.connect(this.comp); this.comp.connect(c.destination)
    this.musicBus = c.createGain(); this.musicBus.gain.value = 0.9
    this.faderGain = c.createGain(); this.faderGain.gain.value = this.curve(this.fader)
    this.duckGain = c.createGain()   // スクラッチ中に曲を少し下げる
    this.musicBus.connect(this.duckGain); this.duckGain.connect(this.faderGain); this.faderGain.connect(this.master)
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = 0.8; this.sfxBus.connect(this.master)
    this.crowdBus = c.createGain(); this.crowdBus.gain.value = 0.7; this.crowdBus.connect(this.master)
    this.scratchGain = c.createGain(); this.scratchGain.gain.value = 1.15; this.scratchGain.connect(this.faderGain)
    this.setupScratch()
  },
  async setupScratch() {
    const c = this.ctx
    try {
      if (!c.audioWorklet) throw new Error('no worklet')
      await c.audioWorklet.addModule('js/scratch-worklet.js?v=3')
      this.sn = new AudioWorkletNode(c, 'scratch', { numberOfInputs: 0, outputChannelCount: [2] })
      this.sn.port.onmessage = e => { const d = e.data; if (d.pong != null) { this.lat.ping.push(performance.now() - d.pong); if (this.lat.ping.length > 40) this.lat.ping.shift() } }
      this.sn.connect(this.scratchGain); this.scratchMode = 'worklet'
    } catch (e) {
      // 古い端末: ScriptProcessor で同じ計算
      const core = this.core = new ScratchCore(c.sampleRate)
      const sp = this.sn = c.createScriptProcessor(512, 0, 2)
      sp.onaudioprocess = ev => { const o = ev.outputBuffer; core.render(o.getChannelData(0), o.getChannelData(1), o.length) }
      sp.connect(this.scratchGain); this.scratchMode = 'script'
    }
    if (this.pendingSample) this.sendSample(...this.pendingSample)
  },
  curve(v) { return v <= 0.001 ? 0 : v * v },   // つまみの位置と聞こえ方をそろえる（2乗）。位置0で無音・1で最大
  setMute(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 1 },
  async load(url) {
    if (this.bufs[url]) return this.bufs[url]
    const ab = await (await fetch(url)).arrayBuffer()
    if (!this.ctx) { this.bufs[url] = { raw: ab }; return this.bufs[url] }
    const b = await new Promise((ok, ng) => this.ctx.decodeAudioData(ab, ok, ng))
    this.bufs[url] = b; return b
  },
  async decodeAll() {   // 最初の操作で ctx を作った後、先に取ってあった物を音にする
    for (const k in this.bufs) { const v = this.bufs[k]; if (v && v.raw) { try { this.bufs[k] = await new Promise((ok, ng) => this.ctx.decodeAudioData(v.raw.slice(0), ok, ng)) } catch (e) { delete this.bufs[k] } } }
  },
  running() { return !!(this.ctx && this.ctx.state === 'running') },
  // 曲の今の位置（秒）。音が鳴っていれば音の時計、鳴っていなければ画面の時計で進める
  time() {
    if (!this.song) return 0
    if (this.running() && this.src) return this.ctx.currentTime - this.startAt
    return this.fake.t
  },
  tick(dt) { if (this.song && !(this.running() && this.src)) this.fake.t += dt; this.sendWindow(false) },
  async startSong(song) {
    this.song = song; this.fake.t = 0
    const buf = await this.load(song.file)
    if (this.ctx && buf && !buf.raw) {
      const s = this.src = this.ctx.createBufferSource(); s.buffer = buf
      if (song.loopPlays > 1) { s.loop = true; s.loopStart = 0; s.loopEnd = buf.duration }
      s.connect(this.musicBus)
      this.startAt = this.ctx.currentTime + 0.05; s.start(this.startAt)
      this.songBuf = buf; this.winAt = -99
      this.sendWindow(true)
    }
    this.call('song')
  },
  // スクラッチの素材＝曲そのもの。今の位置の前3秒〜後5秒を窓にして音の側へ渡す（1.5秒ごと・触っていない間だけ差し替える）
  sendWindow(force) {
    const buf = this.songBuf; if (!buf || !this.song) return
    const now = this.time()
    if (!force && (this.scrTouch || Math.abs(now - this.winAt) < 1.5)) return
    this.winAt = now
    const sr = buf.sampleRate, len = buf.length
    const loopLen = this.song.loopPlays > 1 ? buf.duration : 0
    const t = loopLen ? now % loopLen : now
    const a = Math.max(0, Math.floor((t - 3) * sr)), b = Math.min(len, Math.floor((t + 5) * sr))
    if (b - a < 256) return
    const L = buf.getChannelData(0).slice(a, b), R = (buf.numberOfChannels > 1 ? buf.getChannelData(1) : buf.getChannelData(0)).slice(a, b)
    this.sendSample([L, R], now - t + a / sr)
  },
  sendSample(s, start = 0) {
    if (!this.sn) { this.pendingSample = [s, start]; return }
    if (this.scratchMode === 'worklet') this.sn.port.postMessage({ sample: s, start }, [s[0].buffer, s[1].buffer])
    else if (this.core) this.core.setSample(s[0], s[1], start)
  },
  stopSong(fade = 1.2) {
    if (this.src && this.ctx) { const t = this.ctx.currentTime; this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, t); this.musicBus.gain.linearRampToValueAtTime(0.0001, t + fade); try { this.src.stop(t + fade + 0.05) } catch (e) {} }
    this.src = null; this.song = null
    if (this.musicBus && this.ctx) setTimeout(() => { this.musicBus.gain.value = 0.9 }, fade * 1000 + 100)
  },
  setFader(v) {
    this.fader = Math.max(0, Math.min(1, v)); this.faderTarget = this.curve(this.fader)
    if (this.faderGain) { const t = this.ctx.currentTime; this.faderGain.gain.cancelScheduledValues(t); this.faderGain.gain.setTargetAtTime(this.curve(this.fader), t, 0.012) }
  },
  // 音量の値（つまみを動かした後 12ms でこの値に着く。止めた音の検査では実際の値が進まないので、行き先を返す）
  faderLevel() { return this.curve(this.fader) },
  faderActual() { return this.faderGain ? this.faderGain.gain.value : null },
  // スクラッチ: レコードの位置（秒）と触っているか。evT は入力の時刻（遅れを測る）
  // evT は入力を受け取った時刻（performance.now）。受け取ってから音の側へ送るまでを測る
  scratch(pos, touch, evT) {
    this.call('scratch')
    // 触った瞬間の曲の位置にレコードの位置を合わせる。以後は指で動かした分だけ曲の中を前後する
    if (touch && !this.scrTouch) this.scrAnchor = this.time() - pos
    this.scrTouch = touch
    const t = pos + (this.scrAnchor || 0)
    if (this.scratchMode === 'worklet') this.sn.port.postMessage({ t, touch, ping: Math.random() < 0.15 ? performance.now() : null })
    else if (this.core) this.core.set(t, touch)
    if (this.duckGain) { const t = this.ctx.currentTime; this.duckGain.gain.setTargetAtTime(touch ? 0.3 : 1, t, touch ? 0.012 : 0.06) }
    if (evT != null) { this.lat.handler.push(performance.now() - evT); if (this.lat.handler.length > 60) this.lat.handler.shift() }
  },
  play(name, o = {}) {
    this.call(name)
    if (!this.ctx || this.muted) return
    const url = Array.isArray(o.urls) ? o.urls[Math.random() * o.urls.length | 0] : (o.url || `snd/${name}.mp3`)
    const b = this.bufs[url]; if (!b || b.raw) { this.load(url); return }
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain()
    s.buffer = b; s.playbackRate.value = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * (o.jitter ?? 0.03))
    g.gain.value = o.vol ?? 1; s.connect(g); g.connect(o.bus === 'crowd' ? this.crowdBus : this.sfxBus); s.start(this.ctx.currentTime + (o.delay || 0), o.offset || 0)
    return s
  },
  // 客のざわめき（人数と盛り上がりで音量を変える）
  bed(url, vol) {
    if (!this.ctx) return
    const b = this.bufs[url]; if (!b || b.raw) { this.load(url); return }
    if (!this.bedNode) { const s = this.bedNode = this.ctx.createBufferSource(), g = this.bedG = this.ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.crowdBus); s.start() }
    this.bedG.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.4)
  },
  call(n) { this.calls[n] = (this.calls[n] || 0) + 1 },
  latency() {
    const med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null
    const c = this.ctx
    return { handlerMs: med(this.lat.handler), eventMs: med(this.lat.ev || []), pingRoundMs: med(this.lat.ping), blockMs: c ? 128 / c.sampleRate * 1000 : null, baseMs: c && c.baseLatency != null ? c.baseLatency * 1000 : null, outMs: c && c.outputLatency ? c.outputLatency * 1000 : null, mode: this.scratchMode }
  },
}
addEventListener('pagehide', () => { if (Audio.ctx) try { Audio.ctx.suspend() } catch (e) {} })
document.addEventListener('visibilitychange', () => { if (Audio.ctx && document.visibilityState === 'hidden') try { Audio.ctx.suspend() } catch (e) {} })
