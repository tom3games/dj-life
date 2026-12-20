// 手元の機材（ターンテーブル1台・音量のつまみ・効果音のボタン・小さな画面）。
// 機材は別の場面に置き、画面の下に収まるよう大きさを毎回合わせる（縦でも横でも同じ操作）。
// 触った所は機材の上面へ光線を飛ばして、上面のどこかで判定する（円盤・つまみ・ボタン）
import * as THREE from 'three'

const REC_SEC = 1.8   // 円盤1回転＝1.8秒（33 1/3 回転）
const R = 0.27, PC = new THREE.Vector3(-0.19, 0.035, 0.0)          // 円盤の中心と半径（機材の上面の座標）
const FX = { x: 0.405, z: 0.13, r: 0.075 }, FAD = { x: 0.235, z0: 0.2, z1: -0.22, w: 0.075 }   // z0=音量0（手前）z1=最大（奥）

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return { t, c, g } }

export function buildDeck() {
  const D = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(36, 1, 0.05, 20), group: new THREE.Group(), angle: 0, rec: 0, touchScratch: null, fader: 0.8, fxGlow: 0, beat: 0 }
  const S = D.scene, G = D.group; S.add(G)
  S.add(new THREE.HemisphereLight(0x8088a8, 0x08080c, 0.45))
  const top = new THREE.DirectionalLight(0xffffff, 0.85); top.position.set(-0.6, 3, 1.5); S.add(top)
  D.rim = new THREE.DirectionalLight(0x4466ff, 1.2); D.rim.position.set(0, 1, -3); S.add(D.rim)
  // 台（金属の天板と、手前の縁）
  const metal = new THREE.MeshPhongMaterial({ color: 0x141519, specular: 0x3a3a44, shininess: 40 })
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.06, 0.66), metal); base.position.y = -0.03; G.add(base)
  const edge = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 0.04), new THREE.MeshPhongMaterial({ color: 0x111114, shininess: 20 })); edge.position.set(0, -0.06, 0.34); G.add(edge)
  const split = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.004, 0.6), new THREE.MeshBasicMaterial({ color: 0x050507 })); split.position.set(0.13, 0.001, 0); G.add(split)
  // ターンテーブル: 銀の皿・黒いレコード（溝）・ラベル・縁の点（回っているのが見える）
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.02, R + 0.022, 0.025, 64), new THREE.MeshPhongMaterial({ color: 0x8c8e96, specular: 0xffffff, shininess: 90 })); plate.position.set(PC.x, 0.012, PC.z); G.add(plate)
  const vinylTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#060607'; g.beginPath(); g.arc(256, 256, 256, 0, 7); g.fill()
    for (let r = 250; r > 96; r -= 2.2) { g.strokeStyle = `rgba(255,255,255,${0.025 + Math.random() * 0.04})`; g.lineWidth = 1; g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke() }
    // 光の当たり（溝のつや）
    const gr = g.createConicGradient ? g.createConicGradient(0.6, 256, 256) : null
    if (gr) { gr.addColorStop(0, 'rgba(255,255,255,0.13)'); gr.addColorStop(0.08, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.1)'); gr.addColorStop(0.58, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.13)'); g.fillStyle = gr; g.beginPath(); g.arc(256, 256, 250, 0, 7); g.fill() }
  })
  D.labelTex = canvasTex(256, 256, () => {})
  const vinyl = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.008, 64), [new THREE.MeshPhongMaterial({ color: 0x050505 }), new THREE.MeshPhongMaterial({ map: vinylTex.t, shininess: 60, specular: 0x222226 }), new THREE.MeshPhongMaterial({ color: 0x050505 })])
  vinyl.position.set(PC.x, 0.03, PC.z); G.add(vinyl); D.vinyl = vinyl
  const label = new THREE.Mesh(new THREE.CircleGeometry(R * 0.36, 48), new THREE.MeshPhongMaterial({ map: D.labelTex.t, shininess: 30 })); label.rotation.x = -Math.PI / 2; label.position.y = 0.0045; vinyl.add(label)
  // 指を置く目印（白い線）：回っているのが一目で分かる
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.012, R * 0.55), new THREE.MeshBasicMaterial({ color: 0xf2f2f2 })); mark.rotation.x = -Math.PI / 2; mark.position.set(0, 0.0048, -R * 0.66); vinyl.add(mark)
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 12), new THREE.MeshPhongMaterial({ color: 0xdddddd, shininess: 100 })); spindle.position.set(0, 0.012, 0); vinyl.add(spindle)
  // 皿の縁の点（ストロボの点）
  const dots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.008, 0.006, 0.008), new THREE.MeshBasicMaterial({ color: 0xc8c8c8 }), 72)
  const m4 = new THREE.Matrix4(); for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; m4.makeTranslation(Math.cos(a) * (R + 0.012), 0.026, Math.sin(a) * (R + 0.012)); dots.setMatrixAt(i, m4) }
  const dotsG = new THREE.Group(); dotsG.add(dots); dotsG.position.set(PC.x, 0, PC.z); G.add(dotsG); D.dots = dotsG
  // トーンアーム
  const armMat = new THREE.MeshPhongMaterial({ color: 0xc0c2c8, specular: 0xffffff, shininess: 120 })
  const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.04, 24), armMat); pivot.position.set(PC.x + R + 0.035, 0.02, PC.z - R + 0.02); G.add(pivot)
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.34, 10), armMat); arm.rotation.z = Math.PI / 2; arm.rotation.y = -0.95; arm.position.set(PC.x + R - 0.08, 0.05, PC.z - R * 0.42); G.add(arm)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.05), new THREE.MeshPhongMaterial({ color: 0x111111 })); head.rotation.y = -0.95; head.position.set(PC.x + R * 0.2, 0.04, PC.z - R * 0.02); G.add(head)
  // 音量のつまみ（奥へ押し上げると大きく）と、横の音量の光
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.004, Math.abs(FAD.z1 - FAD.z0) + 0.02), new THREE.MeshBasicMaterial({ color: 0x000000 })); slot.position.set(FAD.x, 0.002, (FAD.z0 + FAD.z1) / 2); G.add(slot)
  for (let i = 0; i <= 10; i++) { const tick = new THREE.Mesh(new THREE.BoxGeometry(i % 5 ? 0.018 : 0.03, 0.002, 0.003), new THREE.MeshBasicMaterial({ color: 0x77777f })); tick.position.set(FAD.x - 0.04, 0.002, FAD.z0 + (FAD.z1 - FAD.z0) * i / 10); G.add(tick) }
  const knob = new THREE.Group()
  const kb = new THREE.Mesh(new THREE.BoxGeometry(FAD.w, 0.04, 0.045), new THREE.MeshPhongMaterial({ color: 0x18181c, shininess: 40 })); kb.position.y = 0.022; knob.add(kb)
  const kl = new THREE.Mesh(new THREE.BoxGeometry(FAD.w * 0.92, 0.002, 0.006), new THREE.MeshBasicMaterial({ color: 0xffffff })); kl.position.y = 0.043; knob.add(kl)
  knob.position.set(FAD.x, 0, 0); G.add(knob); D.knob = knob
  D.leds = []
  for (let i = 0; i < 12; i++) {
    const c = i < 8 ? 0x22ff66 : i < 10 ? 0xffcc22 : 0xff3344
    const m = new THREE.MeshBasicMaterial({ color: c }); const led = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.004, 0.022), m)
    led.position.set(FAD.x + 0.062, 0.003, FAD.z0 - 0.01 - i * 0.034); G.add(led); D.leds.push({ m, c: new THREE.Color(c) })
  }
  // 効果音のボタン（丸い押しボタン。光の輪）
  const fxBase = new THREE.Mesh(new THREE.CylinderGeometry(FX.r + 0.012, FX.r + 0.014, 0.01, 48), new THREE.MeshPhongMaterial({ color: 0x0b0b0d })); fxBase.position.set(FX.x, 0.005, FX.z); G.add(fxBase)
  D.fxRing = new THREE.Mesh(new THREE.TorusGeometry(FX.r + 0.004, 0.006, 8, 48), new THREE.MeshBasicMaterial({ color: 0xff3355 })); D.fxRing.rotation.x = Math.PI / 2; D.fxRing.position.set(FX.x, 0.012, FX.z); G.add(D.fxRing)
  D.fxTex = canvasTex(256, 256, () => {})
  D.fxCap = new THREE.Mesh(new THREE.CylinderGeometry(FX.r, FX.r, 0.024, 48), [new THREE.MeshPhongMaterial({ color: 0x3a0f18 }), new THREE.MeshPhongMaterial({ map: D.fxTex.t, shininess: 60 }), new THREE.MeshPhongMaterial({ color: 0x3a0f18 })])
  D.fxCap.position.set(FX.x, 0.014, FX.z); G.add(D.fxCap)
  // 小さな画面（曲名・BPM・残り時間）
  D.lcd = canvasTex(320, 220, () => {})
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.117), new THREE.MeshBasicMaterial({ map: D.lcd.t })); lcd.rotation.x = -Math.PI / 2; lcd.position.set(0.405, 0.004, -0.15); G.add(lcd)
  D.ray = new THREE.Raycaster(); D.plane = new THREE.Plane(); D.tmp = new THREE.Vector3(); D.ndc = new THREE.Vector2()
  drawFxCap(D, 'siren')
  return D
}

function drawFxCap(D, kind) {
  const { g, t } = D.fxTex; g.clearRect(0, 0, 256, 256)
  const gr = g.createRadialGradient(128, 110, 10, 128, 128, 128); gr.addColorStop(0, '#ff5a74'); gr.addColorStop(1, '#8a1026'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256)
  g.strokeStyle = 'rgba(255,255,255,0.92)'; g.fillStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 12; g.lineCap = 'round'; g.lineJoin = 'round'
  if (kind === 'siren') {   // サイレンの灯
    g.beginPath(); g.moveTo(80, 170); g.lineTo(176, 170); g.stroke()
    g.beginPath(); g.moveTo(92, 166); g.lineTo(96, 112); g.quadraticCurveTo(128, 70, 160, 112); g.lineTo(164, 166); g.stroke()
    for (const [x1, y1, x2, y2] of [[128, 52, 128, 30], [70, 84, 54, 68], [186, 84, 202, 68]]) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke() }
  } else {   // シンバル
    g.beginPath(); g.ellipse(128, 118, 78, 22, -0.12, 0, 7); g.stroke()
    g.beginPath(); g.moveTo(128, 120); g.lineTo(128, 196); g.stroke(); g.beginPath(); g.moveTo(96, 196); g.lineTo(160, 196); g.stroke()
    for (const [x1, y1, x2, y2] of [[60, 80, 44, 62], [196, 80, 212, 62], [128, 76, 128, 52]]) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke() }
  }
  t.needsUpdate = true
}

export function setDeckSong(D, song) {
  const { g, t } = D.labelTex, [r, gg, b] = song.color
  g.fillStyle = `rgb(${r * 255 | 0},${gg * 255 | 0},${b * 255 | 0})`; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill()
  g.fillStyle = 'rgba(0,0,0,0.75)'; g.font = 'bold 30px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(song.genre, 128, 96)
  g.font = '20px system-ui,sans-serif'; g.fillText(song.title.slice(0, 18), 128, 182); g.fillStyle = '#000'; g.beginPath(); g.arc(128, 128, 9, 0, 7); g.fill()
  t.needsUpdate = true
  drawFxCap(D, song.fx)
  D.song = song
}

export function drawLcd(D, s) {
  const { g, t } = D.lcd, W = 320, H = 220
  g.fillStyle = '#06110d'; g.fillRect(0, 0, W, H)
  g.fillStyle = '#5dffb0'; g.font = 'bold 30px ui-monospace,Menlo,monospace'; g.textAlign = 'left'
  g.fillText((s.title || '').slice(0, 14), 14, 42)
  g.font = '24px ui-monospace,Menlo,monospace'; g.fillStyle = '#9dffd0'; g.fillText(`${s.bpm.toFixed(1)} BPM`, 14, 80)
  g.textAlign = 'right'; g.fillText(s.left, W - 14, 80)
  // 曲の流れ（区間の盛り上がりの帯）と今の位置
  const x0 = 14, x1 = W - 14, y1 = H - 20
  for (const sec of s.sections) {
    const a = x0 + (x1 - x0) * sec.t / s.len, b = x0 + (x1 - x0) * (sec.next ?? s.len) / s.len
    g.fillStyle = sec.kind === 'drop' ? '#ff4d79' : sec.kind === 'break' || sec.kind === 'build' ? '#3f7fff' : '#2fbf7f'
    const hh = 12 + 80 * sec.e; g.globalAlpha = 0.85; g.fillRect(a, y1 - hh, Math.max(1, b - a - 1), hh)
  }
  g.globalAlpha = 1; const px = x0 + (x1 - x0) * Math.min(1, s.pos / s.len)
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x0, y1 - 96, px - x0, 96)
  g.fillStyle = '#fff'; g.fillRect(px - 1.5, y1 - 100, 3, 104)
  t.needsUpdate = true
}

// 画面の大きさに合わせて、機材が下の帯にちょうど収まるようにする
export function layoutDeck(D, w, h) {
  const cam = D.cam; cam.aspect = w / h; cam.updateProjectionMatrix()
  const portrait = h > w
  D.group.rotation.set(portrait ? 0.98 : 0.9, 0, 0)
  // 横幅: 縦長は画面の幅いっぱい、横長は画面の幅の 52%
  const wantW = portrait ? 0.985 : 0.52
  const G = D.group; G.scale.setScalar(1); G.position.set(0, 0, -2)
  const box = new THREE.Box3(), pts = []
  for (const x of [-0.56, 0.56]) for (const z of [-0.33, 0.36]) for (const y of [-0.12, 0.06]) pts.push(new THREE.Vector3(x, y, z))
  for (let it = 0; it < 4; it++) {
    G.updateMatrixWorld(true)
    let minX = 9, maxX = -9, minY = 9, maxY = -9
    for (const p of pts) { const v = p.clone().applyMatrix4(G.matrixWorld).project(cam); minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y) }
    const sw = (maxX - minX) / 2
    G.scale.multiplyScalar(wantW / sw)
    G.updateMatrixWorld(true)
    minY = 9; maxY = -9
    for (const p of pts) { const v = p.clone().applyMatrix4(G.matrixWorld).project(cam); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y) }
    // 下端を画面の下（X のアプリのバーの分 --bot を空ける）に合わせる
    const botNdc = -1 + 2 * (D.botPx || 0) / h
    const dy = botNdc - minY
    const dist = -G.position.z, halfH = Math.tan(cam.fov * Math.PI / 360) * dist
    G.position.y += dy * halfH
    D.topNdc = maxY + dy
  }
  D.portrait = portrait
  return D.topNdc   // 機材の上端（-1〜1）。客の見える範囲の計算に使う
}

// 画面の座標 → 機材の上面の座標（x, z）。上面に当たらなければ null
export function hitDeck(D, cx, cy, w, h) {
  D.ndc.set(cx / w * 2 - 1, -(cy / h) * 2 + 1)
  D.ray.setFromCamera(D.ndc, D.cam)
  D.group.updateMatrixWorld(true)
  const n = new THREE.Vector3(0, 1, 0).transformDirection(D.group.matrixWorld)
  const p0 = new THREE.Vector3(0, 0.03, 0).applyMatrix4(D.group.matrixWorld)
  D.plane.setFromNormalAndCoplanarPoint(n, p0)
  const hit = D.ray.ray.intersectPlane(D.plane, D.tmp); if (!hit) return null
  const local = D.group.worldToLocal(hit.clone())
  return { x: local.x, z: local.z }
}
export function whatAt(D, p) {
  if (!p) return null
  const dx = p.x - PC.x, dz = p.z - PC.z
  if (dx * dx + dz * dz < (R * 1.12) ** 2) return 'platter'
  if (Math.hypot(p.x - FX.x, p.z - FX.z) < FX.r * 1.35) return 'fx'
  if (Math.abs(p.x - FAD.x) < 0.085 && p.z < FAD.z0 + 0.06 && p.z > FAD.z1 - 0.06) return 'fader'
  return null
}
export function faderFromZ(z) { return Math.max(0, Math.min(1, (z - FAD.z0) / (FAD.z1 - FAD.z0))) }
// 円盤の上で指が動いた量 → 回した角度（中心に近い所はぶれやすいので、半径の下限を置く）
export function platterTurn(p0, p1) {
  const rx = p0.x - PC.x, rz = p0.z - PC.z, dx = p1.x - p0.x, dz = p1.z - p0.z
  const r2 = Math.max(rx * rx + rz * rz, (R * 0.45) ** 2)
  return (rx * dz - rz * dx) / r2   // 上から見て時計回り＝正（前へ）
}
// 画面の座標（検査で指を置く所）
export function screenOf(D, x, z, w, h) {
  D.group.updateMatrixWorld(true)
  const v = new THREE.Vector3(x, 0.03, z).applyMatrix4(D.group.matrixWorld).project(D.cam)
  return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h }
}
export const DECK = { R, PC, FX, FAD, REC_SEC }

export function updateDeck(D, dt, s) {
  // 触っていない時は回り続ける（33回転）。触っている時は指のとおり
  if (!D.touchScratch && s.playing) D.rec += dt
  D.angle = D.rec / REC_SEC * Math.PI * 2
  D.vinyl.rotation.y = -D.angle; D.dots.rotation.y = -D.angle
  D.knob.position.z = FAD.z0 + (FAD.z1 - FAD.z0) * s.fader
  const lv = s.level
  D.leds.forEach((L, i) => { const on = lv * 12 > i + 0.3; L.m.color.copy(L.c).multiplyScalar(on ? 1 : 0.12) })
  D.fxGlow = Math.max(0, D.fxGlow - dt * 3)
  const pulse = 0.35 + 0.25 * s.beat + D.fxGlow
  D.fxRing.material.color.setRGB(1 * pulse + 0.1, 0.2 * pulse, 0.33 * pulse)
  D.fxCap.position.y = 0.014 - (D.fxGlow > 0.7 ? 0.006 : 0)
  if (s.song) D.rim.color.setRGB(...s.song.color)
}
