// DJ LIFE 本体: 画面の流れ・入力・盛り上がりの計算・採点・描画
import * as THREE from 'three'
import { Audio } from './audio.js?v=3'
import { SONGS, songInfo, pickSong } from './songs.js?v=1'
import { TEXT, pickLang } from './i18n.js?v=1'
import { loadModels, MODELS, Crowd } from './crowd.js?v=3'
import { buildClub, updateClub } from './club.js?v=3'
import { buildDeck, layoutDeck, hitDeck, whatAt, faderFromZ, platterTurn, updateDeck, setDeckSong, drawLcd, screenOf, DECK } from './deck.js?v=1'
window.__jsUp = true

const $ = id => document.getElementById(id)
const Q = new URLSearchParams(location.search)
const MOBILE = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 900)
let lang = pickLang(), L = TEXT[lang]
// 開店時の客（2026-12-20 本人「冷めててやってても楽しくない。基本の規模をもう少し大きく」: 7 → 18）
const START_N = 18
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
// 再現できる乱数（検査で ?seed= を付ける）
let seed = +(Q.get('seed') || 0) || (Math.random() * 1e9 | 0)
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }

// ---------------------------------------------------------------- 描画の準備
const cv = $('cv')
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !MOBILE, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.6 : 2))
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15
renderer.autoClear = false
const scene = new THREE.Scene()
const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 80)
const club = buildClub(scene)
// DJ ブースの前の板（客から見たブース。手前の機材の向こうに少し見える）
const booth = new THREE.Mesh(new THREE.BoxGeometry(6, 1.9, 0.5), new THREE.MeshLambertMaterial({ color: 0x0a0a0d })); booth.position.set(0, 0.95, -0.9); scene.add(booth)
const stage = new THREE.Mesh(new THREE.BoxGeometry(12, 1.3, 3), new THREE.MeshLambertMaterial({ color: 0x08080a })); stage.position.set(0, 0.65, 0.5); scene.add(stage)
const deck = buildDeck()

const G = {
  mode: 'load', song: null, info: null, t: 0, paused: false, speed: 1,
  heat: 0, volS: 0.8, volF: 1, fader: 0.8, lastBeat: -1, beatEdge: false,
  scratch: null, scratches: [], scratchHist: [], fxHist: [], cutLow: -99,
  stats: null, peak: { h: 0 }, hypeAvg: 0, ended: false, lowFor: 0, spawnT: 0, hint: true,
  log: [],
}
let crowd = null, W = 1, H = 1, topNdc = -0.3
const CAM_Y = portrait => portrait ? 3.2 : 3.0   // ステージ（約1.3m）の上に立った目の高さ

// ---------------------------------------------------------------- 画面の大きさ
function resize() {
  W = innerWidth; H = innerHeight
  renderer.setSize(W, H, false)
  const portrait = H > W
  cam.aspect = W / H
  cam.fov = portrait ? 62 : 48
  cam.position.set(0, CAM_Y(portrait), 0.6)
  deck.botPx = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--inapp-bot')) || 0
  topNdc = layoutDeck(deck, W, H)
  // 客の前列（足元）が機材の上端のすぐ上に来るよう、見下ろす角度を合わせる
  let pitch = -0.1
  for (let i = 0; i < 30; i++) {
    cam.rotation.set(pitch, 0, 0, 'YXZ'); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true)
    const v = new THREE.Vector3(0, 0.95, -3.2).project(cam)
    pitch += (v.y - (topNdc + 0.02)) * 0.25
  }
  cam.rotation.set(pitch, 0, 0, 'YXZ'); cam.updateProjectionMatrix()
  G.layout = { portrait, deckTopPx: (1 - topNdc) / 2 * H, crowdArea: (1 - (topNdc + 1) / 2) }
}
addEventListener('resize', resize)
if (window.visualViewport) visualViewport.addEventListener('resize', resize)

// ---------------------------------------------------------------- 文言
function applyText() {
  document.documentElement.lang = lang
  $('tSub').textContent = L.sub; $('bStart').textContent = L.start; $('bAgain').textContent = L.again
  $('bLang').textContent = { ja: 'EN', en: '한', ko: '日' }[lang]; $('loadT').textContent = L.loading
  $('hintT').textContent = L.hintScratch
  setMuteIcon()
}
function setMuteIcon() {
  $('bMute').innerHTML = Audio.muted ? '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#fff"/><path d="M16 9l5 6M21 9l-5 6" stroke="#fff" stroke-width="2"/></svg>' : '<svg width="20" height="20" viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#fff"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="#fff" stroke-width="2" fill="none"/></svg>'
  $('bMute').setAttribute('aria-label', Audio.muted ? L.muteOff : L.muteOn)
}
$('bLang').onclick = () => { lang = { ja: 'en', en: 'ko', ko: 'ja' }[lang]; L = TEXT[lang]; try { localStorage.setItem('djlife.lang', lang) } catch (e) {} applyText() }
$('bMute').onclick = () => { Audio.setMute(!Audio.muted); setMuteIcon() }

// ---------------------------------------------------------------- 遊び方（3ページ）
const HOW_ART = [
  '<svg viewBox="0 0 150 110"><circle cx="75" cy="58" r="44" fill="#0b0b0d" stroke="#8c8e96" stroke-width="4"/><circle cx="75" cy="58" r="15" fill="#ff3d6e"/><path d="M30 20 q45-22 90 0" stroke="#fff" stroke-width="4" fill="none" marker-end="url(#a)"/><path d="M120 100 q-45 20 -90 0" stroke="#36d6ff" stroke-width="4" fill="none" marker-end="url(#b)"/><defs><marker id="a" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto"><path d="M0 0L6 3L0 6z" fill="#fff"/></marker><marker id="b" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto"><path d="M0 0L6 3L0 6z" fill="#36d6ff"/></marker></defs></svg>',
  '<svg viewBox="0 0 150 110"><rect x="68" y="8" width="14" height="94" rx="4" fill="#000" stroke="#555"/><rect x="52" y="30" width="46" height="22" rx="4" fill="#18181c" stroke="#fff" stroke-width="2"/><line x1="56" y1="41" x2="94" y2="41" stroke="#fff" stroke-width="3"/>' + [0, 1, 2, 3, 4, 5, 6, 7].map(i => `<rect x="104" y="${92 - i * 11}" width="12" height="8" fill="${i < 5 ? '#22ff66' : i < 7 ? '#ffcc22' : '#ff3344'}"/>`).join('') + '<path d="M30 70 v-40 M22 40 l8-12 8 12" stroke="#fff" stroke-width="4" fill="none"/></svg>',
  '<svg viewBox="0 0 150 110"><circle cx="75" cy="60" r="34" fill="#c3163f" stroke="#ff3d6e" stroke-width="5"/><path d="M58 76h34M62 74l2-20q11-14 22 0l2 20" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M75 34v-9M50 44l-7-6M100 44l7-6" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>',
]
let howPage = 0
function showHow(i) {
  howPage = i
  $('howArt').innerHTML = HOW_ART[i]
  $('howT').textContent = L['p' + (i + 1) + 't']; $('howP').textContent = L['p' + (i + 1)]
  $('howPg').textContent = `${i + 1} / 3`
  $('howNext').textContent = i < 2 ? L.next : L.go
}
$('howNext').onclick = () => { Audio.init(); if (howPage < 2) showHow(howPage + 1); else { G.seenHow = true; startGame() } }
$('bStart').onclick = () => { Audio.init(); Audio.decodeAll(); if (G.seenHow) startGame(); else { setView('howto'); showHow(0) } }
$('bHow').onclick = () => { Audio.init(); setView('howto'); showHow(0) }
$('bAgain').onclick = () => { Audio.init(); startGame() }
$('bShare').onclick = () => {
  const s = G.stats; if (!s) return
  const text = L.share(s.score, s.maxCrowd, G.song.title) + '\n' + L.credit + '\n#DJLIFE'
  open('https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent('https://tom3games.github.io/dj-life/'), '_blank', 'noopener')
}
function setView(v) {
  G.mode = v
  for (const id of ['title', 'howto', 'hud', 'result']) $(id).hidden = id !== (v === 'play' ? 'hud' : v)
}

// ---------------------------------------------------------------- 始める・終わる
async function startGame(songId) {
  const song = songId ? SONGS.find(s => s.id === songId) : (Q.get('song') ? SONGS.find(s => s.id === Q.get('song')) || pickSong() : pickSong())
  G.song = song; G.t = 0; G.heat = 0; G.volS = Audio.fader; G.fader = Audio.fader; G.lastBeat = -1; G.ended = false
  G.scratches = []; G.scratchHist = []; G.fxHist = []; G.peak = { h: 0, t: 0, n: 0, kind: 'groove', jumpers: 0 }; G.lowFor = 0; G.spawnT = 0
  G.hypeSum = 0; G.hypeN = 0; G.scoreAcc = 0; G.entered = 0; G.left = 0; G.maxCrowd = 0; G.cut = null
  setDeckSong(deck, song)
  // 客を入れ直す（最初は少なく）
  for (const p of crowd.people) { if (p.state !== 'off') { if (p.spot) p.spot.used = null; p.spot = null; p.state = 'off'; p.obj.visible = false; p.buddy = null } }
  crowd.events.length = 0
  crowd.seed(+(Q.get('start') || START_N)); G.entered = crowd.count(); G.initial = new Set(crowd.people.filter(p => p.state === 'dance').map(p => p.id))
  setView('play')
  await Audio.startSong(song)
  G.mode = 'play'
}
function endGame() {
  if (G.ended) return; G.ended = true
  Audio.play('applause', { bus: 'crowd', vol: 0.9 }); Audio.play('roar', { bus: 'crowd', vol: 0.7, delay: 0.3 })
  Audio.stopSong(2.5)
  const s = G.stats = computeStats()
  setTimeout(() => showResult(s), Q.has('fast') ? 50 : 2600)
}
function computeStats() {
  const avg = G.hypeN ? G.hypeSum / G.hypeN : 0
  const stayed = crowd.people.filter(p => p.state === 'dance').length
  const goodS = G.scratches.filter(x => x.reward > 0.02).length, goodF = G.fxHist.filter(x => x.reward > 0.02).length
  // スコア: 盛り上がり × 人数 を時間で足したもの（押した回数では増えない）＋ 一番の瞬間
  const score = Math.round(G.scoreAcc * 2 + G.peak.h * G.peak.n * 20)
  const rank = score < 2500 ? 0 : score < 6000 ? 1 : score < 10000 ? 2 : score < 14000 ? 3 : 4
  return { score, rank, avg, peak: G.peak, maxCrowd: G.maxCrowd, stayed, entered: G.entered, goodS, nS: G.scratches.length, goodF, nF: G.fxHist.length }
}
function fmt(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${m}:${String(s).padStart(2, '0')}` }
function showResult(s) {
  setView('result')
  $('rSong').textContent = `${G.song.genre} / ${G.song.title} — ${G.song.artist}`
  $('rTitle').textContent = L.resTitle[s.rank]
  $('rScore').textContent = s.score.toLocaleString()
  const pk = s.peak
  $('rBest').textContent = pk.jumpers >= 3 ? L.best(fmt(pk.t), L.kinds[pk.kind] || '', pk.jumpers) : L.bestCalm(fmt(pk.t), Math.max(1, Math.round(pk.n * pk.h)))
  const ppl = n => lang === 'en' ? String(n) : n + L.people
  $('rStats').innerHTML = [
    [L.avg, Math.round(s.avg * 100) + '%'], [L.maxp, ppl(s.maxCrowd)], [L.keep, ppl(s.stayed)],
    [L.scr, lang === 'en' ? `${s.goodS} ${L.ok} / ${s.nS}` : `${s.nS}${L.of} ${s.goodS} ${L.ok}`],
    [L.fx, lang === 'en' ? `${s.goodF} ${L.ok} / ${s.nF}` : `${s.nF}${L.of} ${s.goodF} ${L.ok}`],
  ].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')
}

// ---------------------------------------------------------------- 入力（タッチとマウスを同じに扱う）
const ptrs = new Map()
cv.addEventListener('pointerdown', e => {
  if (G.mode !== 'play') return
  Audio.init()
  const p = hitDeck(deck, e.clientX, e.clientY, W, H), what = whatAt(deck, p)
  if (!what) return
  e.preventDefault(); try { cv.setPointerCapture(e.pointerId) } catch (er) {}
  ptrs.set(e.pointerId, { what, last: p })
  if (what === 'platter') beginScratch(p, e)
  else if (what === 'fader') setFader(faderFromZ(p.z))
  else if (what === 'fx') pressFx()
}, { passive: false })
cv.addEventListener('pointermove', e => {
  const s = ptrs.get(e.pointerId); if (!s) return
  const t0 = performance.now(); e.__t0 = t0
  // OS が指の動きを作ってからここに届くまで（参考。検査の自動操作では大きく出る）
  const lv = Audio.lat.ev || (Audio.lat.ev = []); lv.push(t0 - e.timeStamp); if (lv.length > 60) lv.shift()
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]
  for (const ev of (evs.length ? evs : [e])) {
    const p = hitDeck(deck, ev.clientX, ev.clientY, W, H); if (!p) continue
    if (s.what === 'platter') moveScratch(s, p, e)
    else if (s.what === 'fader') setFader(faderFromZ(p.z))
    s.last = p
  }
})
const up = e => { const s = ptrs.get(e.pointerId); if (!s) return; ptrs.delete(e.pointerId); if (s.what === 'platter') endScratch() }
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up)
// PC: キー（左右でこする・上下で音量・スペースで効果音）は付けない（指示書: 操作はマウスとタッチで同じ）

function setFader(v) { G.fader = v; Audio.setFader(v) }

// スクラッチ: 往復の回数・拍（16分）に合っているか・長さ・最近こすりすぎていないか で決まる
function beginScratch(p, e) {
  deck.touchScratch = true
  G.scratch = { t0: G.t, dir: 0, rev: [], moved: 0, lastT: G.t }
  Audio.scratch(deck.rec, true, performance.now())
  if (G.hint) { G.hint = false; $('hint').hidden = $('hintT').hidden = true }
}
function moveScratch(s, p, e) {
  const da = platterTurn(s.last, p)
  if (!da) return
  deck.rec += da / (Math.PI * 2) * DECK.REC_SEC
  const sc = G.scratch; if (!sc) return
  sc.moved += Math.abs(da)
  const d = Math.sign(da)
  if (Math.abs(da) > 0.004) { if (sc.dir && d !== sc.dir) sc.rev.push(G.t); sc.dir = d }
  Audio.scratch(deck.rec, true, e.__t0 || performance.now())
}
function endScratch() {
  deck.touchScratch = false
  Audio.scratch(deck.rec, false)
  const sc = G.scratch; G.scratch = null
  if (!sc || !G.song || G.mode !== 'play') return
  judgeScratch(sc)
}
function judgeScratch(sc) {
  const song = G.song, dur = G.t - sc.t0, n = sc.rev.length
  // 8分の格子に乗っているか（±40ms。でたらめに往復すると3割ほどしか乗らない）
  const q = song.beatLen / 2
  let on = 0; for (const t of sc.rev) { const x = (t - song.first) / q; if (Math.abs(x - Math.round(x)) * q < 0.04) on++ }
  const align = n ? on / n : 0
  // 最近 8 小節でこすった時間（長くこすり続けると飽きられる）
  const recent = G.scratchHist.filter(x => G.t - x.t < song.barLen * 8).reduce((a, x) => a + x.dur, 0)
  const times = G.scratchHist.filter(x => G.t - x.t < song.barLen * 8).length
  const tired = Math.max(smooth(song.barLen * 1.5, song.barLen * 5, recent), smooth(3, 7, times))
  let q2 = smooth(1, 4, n) * smooth(0.35, 0.8, align) * (dur < song.barLen * 2.2 ? 1 : 0.4) * (sc.moved > 0.6 ? 1 : 0)
  const kind = G.info ? G.info.sec.kind : 'groove'
  const ctxMul = kind === 'break' || kind === 'build' || kind === 'intro' ? 1.35 : kind === 'drop' ? 0.85 : 1
  let reward = (0.03 + 0.14 * q2) * ctxMul * (1 - tired)
  if (q2 < 0.15) reward = 0
  if (tired > 0.7) reward = -0.03
  G.scratchHist.push({ t: G.t, dur })
  if (n || sc.moved > 0.6) G.scratches.push({ t: G.t, n, align, dur, reward })
  applyReward(reward, 'scratch')
  log('scratch', { n, align: +align.toFixed(2), dur: +dur.toFixed(2), tired: +tired.toFixed(2), reward: +reward.toFixed(3) })
}
// 効果音: 小節の頭（とくに曲の区間が変わる頭）で効く。拍から外れたり、連打すると逆効果
function pressFx() {
  const song = G.song, info = G.info; if (!song || !info) return
  deck.fxGlow = 1
  Audio.play(song.fx, { vol: song.fx === 'siren' ? 0.55 : 0.8 })
  const bl = song.beatLen, bf = info.beatF, nearBeat = Math.abs(bf - Math.round(bf)) * bl
  const rb = Math.round(bf), barHead = rb % 4 === 0
  // 区間の頭までの距離
  let toSec = 99; for (const s of song.sections) toSec = Math.min(toSec, Math.abs(G.t - s.t))
  const recent = G.fxHist.filter(x => G.t - x.t < song.barLen * 4).length
  const many = G.fxHist.filter(x => G.t - x.t < song.barLen * 16).length   // 16小節で4回を超えると飽きられる
  let reward
  if (recent >= 2) reward = -0.04 - 0.02 * (recent - 2)
  else if (toSec < 0.12) reward = 0.18
  else if (nearBeat < 0.09 && barHead) reward = 0.06
  else if (nearBeat < 0.09) reward = 0
  else reward = -0.03
  if (reward > 0 && many >= 4) reward = -0.02
  reward *= reward > 0 ? (0.5 + 0.6 * info.e) : 1
  G.fxHist.push({ t: G.t, reward })
  applyReward(reward, 'fx')
  log('fx', { nearBeat: +nearBeat.toFixed(3), barHead, toSec: +toSec.toFixed(2), recent, reward: +reward.toFixed(3) })
}
function applyReward(r, kind) {
  G.heat = Math.max(-0.25, Math.min(0.42, G.heat + r * 1.4))
  if (r > 0) {
    crowd.impulse(r * 0.9, kind, new THREE.Vector3(0, 0, -3.5))
    if (r > 0.09) Audio.play('roar', { bus: 'crowd', vol: 0.35 + r * 2 * Math.min(1, crowd.count() / 30), rate: 1, jitter: 0.05 })
    else if (r > 0.04) Audio.play('ooh', { bus: 'crowd', vol: 0.3 * Math.min(1, crowd.count() / 20) + 0.15 })
  } else if (r < 0) crowd.impulse(r * 0.6, kind)
}
// 音量を下げて、区間の頭でちょうど戻す（DJ の「カット」）と沸く
function watchCut(info, prevSec) {
  if (G.fader < 0.2) G.cutLow = G.t
  if (prevSec && prevSec !== info.sec && info.sec.e > prevSec.e) G.cut = { t: info.sec.t, armed: G.t - G.cutLow < G.song.beatLen * 2.5 }
  if (G.cut && G.cut.armed && G.fader > 0.6 && Math.abs(G.t - G.cut.t) < G.song.beatLen * 0.6) { applyReward(0.16, 'cut'); log('cut', { ok: true }); G.cut = null }
  if (G.cut && G.t - G.cut.t > G.song.beatLen) G.cut = null
}
function log(k, d) { G.log.push({ k, t: +G.t.toFixed(2), ...d }); if (G.log.length > 200) G.log.shift() }

// ---------------------------------------------------------------- 毎フレーム
let last = performance.now(), fpsN = 0, fpsT = 0, fps = 60, lcdT = 0
function frame(now) {
  requestAnimationFrame(frame)
  let dt = Math.min(0.05, (now - last) / 1000); last = now
  fpsN++; fpsT += dt; if (fpsT > 1) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0 }
  if (G.paused) dt = 0
  step(dt * G.speed)
  render()
}
function step(dt) {
  if (!crowd) return
  let info = null
  if (G.mode === 'play' && G.song) {
    Audio.tick(dt)
    G.t = Audio.time()
    info = songInfo(G.song, Math.max(0, G.t))
    G.beatEdge = info.beat !== G.lastBeat; const prevSec = G.info && G.info.sec; G.lastBeat = info.beat; G.info = info
    // 音量は少し遅れて効く（一瞬下げただけで冷めない）
    G.volS += (G.fader - G.volS) * Math.min(1, dt / (G.fader < G.volS ? 2.5 : 0.8))
    G.volF = 0.12 + 0.88 * smooth(0.06, 0.6, G.volS)
    G.heat *= Math.exp(-dt / 14)
    watchCut(info, prevSec)
    // 曲の展開に客が自分から沸く（サビの頭で歓声・盛り上がっている間はときどき「フー」）
    if (prevSec && info.sec !== prevSec && !G.ended) {
      const h = crowd.avgHype(), nn = Math.min(1, crowd.count() / 30)
      if (info.sec.kind === 'drop') Audio.play('roar', { bus: 'crowd', vol: (0.45 + 0.6 * h) * (0.5 + 0.5 * nn) })
      else if (info.sec.e > 0.6 && h > 0.4) Audio.play('roar', { bus: 'crowd', vol: 0.25 + 0.35 * h, rate: 1.05 })
    }
    if (G.beatEdge && info.beat % 8 === 0 && crowd.avgHype() > 0.5 && Math.random() < 0.35) Audio.play('ooh', { bus: 'crowd', vol: 0.15 + 0.3 * crowd.avgHype(), rate: 1.1 + Math.random() * 0.15 })
    if (G.t >= G.song.len - 0.3 && !G.ended) endGame()
  }
  const playing = G.mode === 'play' && !G.ended
  const env = {
    song: G.song, time: performance.now() / 1000, playing, beatLen: G.song ? G.song.beatLen : 0.5,
    beatF: info ? info.beatF : performance.now() / 1000 * 1.9, sec: info ? info.sec : { kind: 'intro' }, e: info ? info.e : 0.15,
    volF: G.volF, heat: G.heat, beatEdge: G.beatEdge && playing,
  }
  crowd.update(dt, env)
  const hype = crowd.avgHype(), n = crowd.count()
  if (playing) {
    // 集客: 盛り上がると入口から入ってくる・冷めると帰る（急に増えたり消えたりしない）
    G.spawnT -= dt
    if (G.spawnT <= 0) {
      G.spawnT = 1.4 + rnd() * 1.2
      if (hype > 0.36 && G.volS > 0.35 && n < crowd.max) { const k = hype > 0.6 ? 3 : hype > 0.48 ? 2 : 1; for (let i = 0; i < k; i++) if (crowd.spawn(false)) G.entered++ }
      if (G.lowFor > 7 && n > 3) { const cold = crowd.people.filter(p => p.state === 'dance').sort((a, b) => a.h - b.h)[0]; if (cold) { crowd.leave(cold); G.left++; G.lowFor = 4 } }
    }
    G.lowFor = hype < 0.24 || G.volS < 0.1 ? G.lowFor + dt : Math.max(0, G.lowFor - dt * 2)
    G.hypeSum += hype * dt; G.hypeN += dt; G.scoreAcc += hype * n * dt
    G.maxCrowd = Math.max(G.maxCrowd, n)
    const v = hype * Math.sqrt(n) + crowd.jumpers * 0.05
    if (v > (G.peak.v || 0)) G.peak = { v, h: hype, n, t: G.t, kind: info.sec.kind, jumpers: crowd.jumpers }
    $('hype').firstChild.style.width = Math.round(6 + 94 * hype) + '%'
    $('crowdN').lastChild.textContent = n
  }
  const beatGlow = info ? Math.pow(1 - info.phase, 3) : 0
  updateClub(club, dt, { hype, e: env.e, beat: beatGlow, kind: env.sec.kind, song: G.song })
  // 盛り上がった所だけ、拍に合わせてほんの少し視点がゆれる
  if (!G.camFree && info && hype > 0.7 && info.sec.kind === 'drop') cam.position.y += (Math.sin(info.beatF * Math.PI * 2) * 0.006 - (cam.position.y - CAM_Y(G.layout.portrait)) * 0.2)
  updateDeck(deck, dt, { playing: G.mode === 'play' && !!G.song && !G.ended, fader: G.fader, level: Audio.faderLevel() * (info ? 0.55 + 0.45 * info.e * (0.7 + 0.3 * beatGlow) : 0), beat: beatGlow, song: G.song })
  lcdT -= dt
  if (G.song && lcdT <= 0) { lcdT = 0.25; drawLcd(deck, { title: G.song.title, bpm: G.song.bpm, left: '-' + fmt(Math.max(0, G.song.len - G.t)), sections: G.song.sections.map((s, i) => ({ t: s.t, e: s.e, kind: s.kind, next: G.song.sections[i + 1] && G.song.sections[i + 1].t })), len: G.song.len, pos: G.t }) }
  // 最初の1回だけ、円盤の上で指のお手本
  if (G.mode === 'play' && G.hint && G.t > 1.5) {
    const c = screenOf(deck, DECK.PC.x, DECK.PC.z + 0.06, W, H)
    $('hint').hidden = $('hintT').hidden = false
    $('hint').style.left = c.x + 'px'; $('hint').style.top = c.y + 'px'; $('hintT').style.left = c.x + 'px'; $('hintT').style.top = (c.y - 30) + 'px'
    if (G.t > 12) { G.hint = false; $('hint').hidden = $('hintT').hidden = true }
  }
  G.hypeNow = hype
}
function render() {
  renderer.clear()
  renderer.render(scene, cam)
  renderer.clearDepth()
  if (!G.hideDeck) renderer.render(deck.scene, deck.cam)
}

// ---------------------------------------------------------------- 起動
async function boot() {
  applyText(); resize()
  requestAnimationFrame(frame)
  let done = 0; const total = 6
  const prog = () => { done++; $('loadBar').style.width = Math.round(done / total * 100) + '%' }
  // 最初は軽い5体で始め、残りの4体は裏で読んで後から足す（最初の読み込みを短く）
  const maxN = +(Q.get('max') || (MOBILE ? 64 : 80)), first = 5
  const tpls = await loadModels(MODELS.slice(0, first), prog)
  crowd = new Crowd(scene, tpls, { rnd, max: Math.round(maxN * 0.55), extra: maxN - Math.round(maxN * 0.55) })
  loadModels(MODELS.slice(first), prog).then(t2 => { crowd.addTemplates(t2); G.allModels = true }).catch(e => console.warn('models', e))
  crowd.seed(START_N)
  // 効果音・客の声は先に取っておく（曲は選ばれてから）
  for (const n of ['siren', 'crash', 'roar', 'ooh', 'applause', 'chatter']) Audio.load(`snd/${n}.mp3`)
  prog()
  $('load').style.opacity = 0; setTimeout(() => { $('load').hidden = true }, 400)
  setView('title')
  window.__djlifeReady = true
}
boot().catch(e => { console.error(e); throw e })
setInterval(() => { if (Audio.ctx && crowd) Audio.bed('snd/chatter.mp3', G.mode === 'play' ? 0.08 + 0.25 * Math.min(1, crowd.count() / 40) * (1 - 0.4 * (G.hypeNow || 0)) : 0.05) }, 500)
document.addEventListener('pointerdown', () => { if (Audio.ctx && Audio.ctx.state === 'suspended' && document.visibilityState === 'visible') Audio.ctx.resume() }, true)

// ---------------------------------------------------------------- 検査用の窓口
window.djlife = {
  G, Audio, SONGS, get crowd() { return crowd }, deck,
  dbg: {
    pause(v = true) { G.paused = v }, speed(v) { G.speed = v },
    step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) step(dt); render() },
    skip(t) { if (Audio.running() && Audio.src) return false; Audio.fake.t = t; return true },
    start: id => startGame(id), end: () => endGame(),
    fps: () => fps, layout: () => G.layout,
    // 機材の画面の座標（本物の指で押すため）
    xy(what) {
      if (what === 'platter') return screenOf(deck, DECK.PC.x, DECK.PC.z, W, H)
      if (what === 'platterEdge') return screenOf(deck, DECK.PC.x + DECK.R * 0.7, DECK.PC.z, W, H)
      if (what === 'fx') return screenOf(deck, DECK.FX.x, DECK.FX.z, W, H)
      if (what.startsWith('fader')) { const v = +what.slice(5) || 0; return screenOf(deck, DECK.FAD.x, DECK.FAD.z0 + (DECK.FAD.z1 - DECK.FAD.z0) * v, W, H) }
    },
    state() {
      const ppl = crowd.people.filter(p => p.state !== 'off')
      return { mode: G.mode, song: G.song && G.song.id, t: G.t, hype: crowd.avgHype(), n: crowd.count(), jumpers: crowd.jumpers, heat: G.heat, fader: G.fader, faderGain: Audio.faderLevel(), volF: G.volF, sec: G.info && G.info.sec.kind, e: G.info && G.info.e, states: ppl.map(p => p.state), rec: deck.rec, angle: deck.angle }
    },
    poses() {   // 人ごとの手首と頭の高さ（踊りがそろっていないか・手を上げたか）
      return crowd.people.filter(p => p.state === 'dance').map(p => { p.obj.updateMatrixWorld(true); const v = new THREE.Vector3(); const r = {}; for (const b of ['Head', 'WristL', 'WristR', 'Body', 'FootL']) { p.bones[b].getWorldPosition(v); r[b] = v.y } r.h = p.h; r.type = p.type; r.jump = p.jump; return r })
    },
    cam(x, y, z, lx, ly, lz, fov) { G.camFree = true; cam.position.set(x, y, z); if (fov) cam.fov = fov; cam.lookAt(lx, ly, lz); cam.updateProjectionMatrix(); G.hideDeck = true },
    latency: () => Audio.latency(), log: () => G.log, stats: () => computeStats(),
  },
}
