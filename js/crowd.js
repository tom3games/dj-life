// 観客: 少数のモデル（Quaternius Modular 男5・女4）を、色・体格・踊り方・性格を変えて並べる。
// 動きは全部この中で骨を回して作る（曲の拍に合わせるため）。足は床に着けたまま腰を落とす（脚は2本の骨の IK）。
// 腕は手の行き先を決めて肘を曲げる（両手を上げる・こぶしを突き上げる・手拍子・スマホで撮る・腕組み・だらんと下げる）
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js'

export const MODELS = ['m_casual_2', 'w_casual', 'm_casual_hoodie', 'w_punk', 'm_punk', 'w_formal', 'm_beach', 'w_suit', 'm_suit']
// 客のタイプ（指示書 6章の 1〜8）。genre は曲のジャンルへの乗りやすさ、gain は上がりやすさ、max は上限、follow は周りにつられる度合い
export const TYPES = {
  party: { genre: { edm: 1, house: 1.05, disco: 1, hiphop: 0.95 }, gain: 1.15, max: 1, follow: 0.3, jump: 1, rate: 0.16 },
  raver: { genre: { edm: 1.25, house: 1.05, disco: 0.6, hiphop: 0.45 }, gain: 1.1, max: 1, follow: 0.25, jump: 1.3, rate: 0.15 },
  bboy: { genre: { edm: 0.45, house: 0.75, disco: 0.85, hiphop: 1.3 }, gain: 1.05, max: 1, follow: 0.25, jump: 0.35, rate: 0.12 },
  chill: { genre: { edm: 0.6, house: 0.9, disco: 1.05, hiphop: 0.95 }, gain: 0.75, max: 0.72, follow: 0.2, jump: 0.15, rate: 0.12 },
  friend: { genre: { edm: 0.9, house: 1, disco: 1, hiphop: 0.9 }, gain: 0.9, max: 0.95, follow: 0.45, jump: 0.8, rate: 0.12 },
  follower: { genre: { edm: 0.8, house: 0.8, disco: 0.8, hiphop: 0.8 }, gain: 0.45, max: 0.95, follow: 0.8, jump: 0.8, rate: 0.12 },
  tough: { genre: { edm: 0.7, house: 0.75, disco: 0.7, hiphop: 0.75 }, gain: 0.5, max: 0.7, follow: 0.3, jump: 0, rate: 0.05 },
  phone: { genre: { edm: 0.95, house: 0.9, disco: 0.9, hiphop: 0.9 }, gain: 0.85, max: 0.9, follow: 0.3, jump: 0.5, rate: 0.1 },
}
const TYPE_BAG = ['party', 'raver', 'bboy', 'chill', 'friend', 'friend', 'follower', 'follower', 'tough', 'phone', 'party', 'raver']

const SKIN = [0xf1c7a5, 0xe0ac86, 0xc68a62, 0x9c6644, 0x6e4630, 0xf5d0b5].map(c => new THREE.Color(c))
const HAIR = [0x16100c, 0x2a1a10, 0x4a2c18, 0x0c0c0e, 0x8a6a3a, 0xc9c2b8, 0x7a1f2a, 0x1f2f55].map(c => new THREE.Color(c))
const CLOTH = [0x111114, 0x1b1b22, 0xe8e6e0, 0x2b3a55, 0x3d4652, 0x5a1420, 0x1e4636, 0x6b5b45, 0x8c8c94, 0x2a2a30, 0xd8c8a8, 0x7d2a6e, 0x0f5f7a, 0xb84a1a].map(c => new THREE.Color(c))

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const Q = () => new THREE.Quaternion()
const _q = Q(), _q2 = Q(), _v = V(), _v2 = V(), _v3 = V(), _e = new THREE.Euler()
const NAMES = ['Root', 'Body', 'Hips', 'Abdomen', 'Torso', 'Chest', 'Neck', 'Head', 'ShoulderL', 'UpperArmL', 'LowerArmL', 'WristL',
  'ShoulderR', 'UpperArmR', 'LowerArmR', 'WristR', 'UpperLegL', 'LowerLegL', 'UpperLegR', 'LowerLegR', 'FootL', 'FootR']
const CHILD = { UpperArmL: 'LowerArmL', LowerArmL: 'WristL', UpperArmR: 'LowerArmR', LowerArmR: 'WristR', UpperLegL: 'LowerLegL', LowerLegL: 'FootL', UpperLegR: 'LowerLegR', LowerLegR: 'FootR', Neck: 'Head' }

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t

// ---------------------------------------------------------------- モデルの読み込み（形を1つにまとめ、色は頂点の色で持つ）
export async function loadModels(names, onOne) {
  const loader = new GLTFLoader()
  const out = []
  await Promise.all(names.map(async (n, k) => {
    const g = await new Promise((ok, ng) => loader.load(`assets/${n}.glb?v=1`, ok, undefined, ng))
    out[k] = buildTemplate(g, n); if (onOne) onOne()
  }))
  return out
}
function buildTemplate(g, name) {
  const root = g.scene; root.updateMatrixWorld(true)
  const meshes = [], extra = []; root.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); else if (o.isMesh) extra.push(o) })
  for (const o of extra) o.parent.remove(o)
  const skel = meshes[0].skeleton
  const slotNames = []
  const geos = meshes.map(m => {
    const geo = m.geometry.clone()
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(k)) geo.deleteAttribute(k)
    const mn = (m.material.name || 'x').split('.')[0]
    let si = slotNames.indexOf(mn); if (si < 0) { si = slotNames.length; slotNames.push(mn) }
    const n = geo.attributes.position.count
    geo.setAttribute('slot', new THREE.BufferAttribute(new Float32Array(n).fill(si), 1))
    const base = m.material.color.clone()
    const col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = base.r; col[i * 3 + 1] = base.g; col[i * 3 + 2] = base.b }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return geo
  })
  const merged = mergeGeometries(geos, false)
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true })
  const mesh = new THREE.SkinnedMesh(merged, mat)
  mesh.name = 'body'; mesh.frustumCulled = false
  const arm = root.getObjectByName('CharacterArmature') || skel.bones[0].parent
  for (const m of meshes) m.parent.remove(m)
  arm.add(mesh); mesh.bind(skel, meshes[0].bindMatrix)
  // 骨の休みの形（キャラの空間＝アーマチュアの空間）
  arm.updateMatrixWorld(true)
  const inv = arm.matrixWorld.clone().invert(), rest = {}
  for (const nm of NAMES) {
    const b = skel.bones.find(x => x.name === nm); if (!b) continue
    const m = inv.clone().multiply(b.matrixWorld), p = V(), q = Q(), s = V(); m.decompose(p, q, s)
    rest[nm] = { p, q, lq: b.quaternion.clone(), lp: b.position.clone(), parent: b.parent && NAMES.includes(b.parent.name) ? b.parent.name : null }
  }
  for (const nm in rest) { const c = CHILD[nm]; if (c && rest[c]) rest[nm].dir = rest[c].p.clone().sub(rest[nm].p).normalize().applyQuaternion(rest[nm].q.clone().invert()); if (c && rest[c]) rest[nm].len = rest[c].p.distanceTo(rest[nm].p) }
  return { name, root, mesh, rest, slotNames, female: name.startsWith('w_') }
}

// ---------------------------------------------------------------- 1人
let SEQ = 0
class Person {
  constructor(tpl, rnd) {
    this.id = SEQ++; this.tpl = tpl
    this.obj = skClone(tpl.root)
    this.mesh = null; this.obj.traverse(o => { if (o.isSkinnedMesh) this.mesh = o })
    this.mesh.frustumCulled = false
    this.bones = {}; for (const b of this.mesh.skeleton.bones) if (NAMES.includes(b.name)) this.bones[b.name] = b
    this.Q = {}; this.P = {}; for (const n of NAMES) { this.Q[n] = Q(); this.P[n] = V() }
    // 色: 頂点の色だけ人ごとに作り直す（位置などは共有）
    const g0 = this.mesh.geometry, g = new THREE.BufferGeometry()
    for (const k in g0.attributes) if (k !== 'color') g.setAttribute(k, g0.attributes[k])
    g.setIndex(g0.index); g.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 1.2)
    this.mesh.geometry = g
    this.recolor(rnd)
    const sh = 0.93 + rnd() * 0.14, w = 0.95 + rnd() * 0.12
    this.obj.scale.set(w * sh, sh, w * sh); this.height = sh
    // 踊りの癖（同じ動きにならないように）
    this.seed = rnd(); this.timing = (rnd() - 0.5) * 0.09; this.amp = 0.75 + rnd() * 0.5; this.offbeat = rnd() < 0.25
    this.swayAmp = 0.6 + rnd() * 0.8; this.nod = 0.5 + rnd() * 0.9; this.stance = 0.03 + rnd() * 0.06; this.armStyle = rnd()
    this.h = 0.08 + rnd() * 0.1; this.target = 0; this.react = 0; this.reactKind = 0; this.kick = 0; this.kickT = 0
    this.jump = -1; this.jumpH = 0; this.wantJump = 0; this.lean = 0; this.lookYaw = 0
    this.state = 'off'; this.path = []; this.walkPh = rnd(); this.speed = 1.1 + rnd() * 0.3
    this.armW = { relax: 1, bent: 0, pump: 0, up: 0, clap: 0, phone: 0, fold: 0 }
    this.vis = true
  }
  recolor(rnd) {
    const tpl = this.tpl, slots = tpl.slotNames, cols = slots.map(() => null)
    const skin = SKIN[rnd() * SKIN.length | 0], hair = HAIR[rnd() * HAIR.length | 0]
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]
      if (/^Skin_Darker/i.test(s)) cols[i] = skin.clone().multiplyScalar(0.82)
      else if (/^Skin/i.test(s)) cols[i] = skin.clone()
      else if (/Hair|Eyebrow/i.test(s)) cols[i] = hair.clone()
      else if (/^Eye$/i.test(s)) cols[i] = new THREE.Color(0x120c08)
      else cols[i] = rnd() < 0.25 ? null : CLOTH[rnd() * CLOTH.length | 0].clone()
    }
    const g = this.mesh.geometry, slot = g.attributes.slot.array, base = this.tpl.mesh.geometry.attributes.color.array
    const col = new Float32Array(base.length)
    // ライトの色を受けやすいよう、元の色を少しだけ明るく（暗いクラブで黒くつぶれないように）
    for (let i = 0; i < slot.length; i++) {
      const c = cols[slot[i]]
      const r = c ? c.r : base[i * 3], gg = c ? c.g : base[i * 3 + 1], b = c ? c.b : base[i * 3 + 2]
      col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  }
}

// ---------------------------------------------------------------- 骨の計算（キャラの空間で前から順に）
const ORDER = NAMES
function fkDefault(p, n) {
  const r = p.tpl.rest[n], pn = r.parent
  if (!pn) { p.Q[n].copy(r.q); p.P[n].copy(r.p); return }
  p.Q[n].copy(p.Q[pn]).multiply(r.lq)
  _v.copy(r.p).sub(p.tpl.rest[pn].p).applyQuaternion(_q.copy(p.tpl.rest[pn].q).invert())
  p.P[n].copy(_v.applyQuaternion(p.Q[pn])).add(p.P[pn])
}
function aim(p, n, dir) {
  const r = p.tpl.rest[n]
  _v2.copy(r.dir).applyQuaternion(p.Q[n])
  _q.setFromUnitVectors(_v2, _v3.copy(dir).normalize())
  p.Q[n].premultiply(_q)
}
// 2本の骨の IK: a（付け根）→ b → 先が target へ。pole は肘・膝を向ける向き
const _t = V(), _u = V(), _w = V(), _el = V()
function ik2(p, a, b, target, pole) {
  fkDefault(p, a)
  const A = p.P[a], l1 = p.tpl.rest[a].len, l2 = p.tpl.rest[b].len
  _t.copy(target).sub(A); let d = _t.length()
  d = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, d))
  _u.copy(_t).normalize()
  _w.copy(pole).addScaledVector(_u, -pole.dot(_u)); if (_w.lengthSq() < 1e-6) _w.set(0, 0, 1); _w.normalize()
  const ca = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), sa = Math.sqrt(1 - ca * ca)
  _el.copy(A).addScaledVector(_u, l1 * ca).addScaledVector(_w, l1 * sa)
  aim(p, a, _v.copy(_el).sub(A))
  fkDefault(p, b)
  _v.copy(A).addScaledVector(_u, d).sub(p.P[b])
  aim(p, b, _v)
}
function write(p) {
  for (const n of ORDER) {
    const b = p.bones[n]; if (!b) continue
    const pn = p.tpl.rest[n].parent
    if (!pn) { b.quaternion.copy(p.Q[n]); continue }
    _q2.copy(p.Q[pn]).invert()
    b.quaternion.copy(_q2).multiply(p.Q[n])
    if (n === 'Body' || n === 'FootL' || n === 'FootR') b.position.copy(_v.copy(p.P[n]).sub(p.P[pn]).applyQuaternion(_q2))
  }
}

// ---------------------------------------------------------------- 1人の姿勢を作る
const HAND = { L: V(), R: V() }, POLE = { L: V(), R: V() }
const tmpA = V(), tmpB = V()
function addArm(side, w, x, y, z, px, py, pz) { const s = side === 'L' ? 1 : -1; HAND[side].x += w * x * s; HAND[side].y += w * y; HAND[side].z += w * z; POLE[side].x += w * px * s; POLE[side].y += w * py; POLE[side].z += w * pz }

function pose(p, env, dt) {
  const R = p.tpl.rest, song = env.song, st = song ? song.style : { jump: 0, sway: 0.5, bounce: 1, half: false }
  const h = p.h, ty = p.type
  // 拍（人ごとに少しずらす）
  const bf = env.beatF + p.timing + (p.offbeat ? 0.5 : 0)
  const ph = bf - Math.floor(bf)
  const onBeat = Math.pow(0.5 + 0.5 * Math.cos(ph * Math.PI * 2), 2.2)   // 拍の頭で1
  const dance = smooth(0.12, 0.5, h) * (env.playing ? 1 : 0.3)
  const big = smooth(0.55, 0.9, h)
  let bodyY = 0, bodyX = 0, bodyZ = 0, roll = 0, pitch = 0, yaw = 0, nod = 0, tilt = 0
  // 待機の呼吸と重心の移動（棒立ちでも固まらない）
  const t = env.time
  const idleSway = Math.sin(t * 0.7 + p.seed * 9) * 0.012
  bodyX += idleSway; roll += idleSway * 1.4; bodyY += Math.sin(t * 1.6 + p.seed * 5) * 0.004
  // 上下の弾み（膝で）
  const bAmp = (0.012 + 0.05 * dance * p.amp) * st.bounce * (1 - 0.6 * big * (p.jump >= 0 ? 1 : 0))
  bodyY -= bAmp * onBeat + 0.02 * dance
  // 左右の揺れ（half の曲は2拍で1往復）
  const swPh = st.half ? bf * Math.PI / 2 : bf * Math.PI
  const sw = Math.sin(swPh) * (0.015 + 0.04 * dance * st.sway * p.swayAmp)
  bodyX += sw; roll += -sw * 1.6; yaw += Math.sin(swPh * 0.5 + p.seed * 3) * 0.12 * dance
  // 前後のノリ・首のノリ
  pitch += 0.05 * dance + 0.05 * dance * onBeat
  nod += (0.04 + 0.16 * smooth(0.05, 0.4, h) * p.nod) * onBeat
  tilt += Math.sin(swPh + 1) * 0.05 * dance
  // 跳ぶ（曲が盛り上がっている所で・跳ぶタイプほど）
  let air = 0, crouch = 0
  if (p.jump >= 0) {
    p.jump += dt / Math.max(0.36, env.beatLen)
    const j = p.jump
    if (j < 0.18) crouch = Math.sin(j / 0.18 * Math.PI / 2) * 0.09
    else if (j < 0.82) { const a = (j - 0.18) / 0.64; air = 4 * a * (1 - a) * p.jumpH }
    else if (j < 1.15) crouch = Math.sin(Math.min(1, (j - 0.82) / 0.33) * Math.PI) * 0.07
    if (j >= 1.15) p.jump = -1
  }
  bodyY += air - crouch; pitch += crouch * 1.4
  // 帰る・入る時は歩く
  const walking = p.state === 'enter' || p.state === 'leave'
  let stepL = 0, stepR = 0, liftL = 0, liftR = 0, swingArm = 0
  if (walking) {
    const w = p.walkPh * Math.PI * 2
    stepL = Math.sin(w) * 0.22; stepR = -stepL; liftL = Math.max(0, Math.cos(w)) * 0.09; liftR = Math.max(0, -Math.cos(w)) * 0.09
    bodyY = -0.035 + Math.abs(Math.sin(w)) * 0.03; roll = Math.sin(w) * 0.04; pitch = 0.06; swingArm = Math.sin(w)
    nod = 0; yaw = 0; bodyX = Math.sin(w) * 0.015
  } else if (dance > 0.4 && p.jump < 0) {
    // ステップ（2拍ごとに片足を横へ）
    const sp = (bf / 2) % 2, k = Math.floor(sp), f = sp - k
    const s = Math.sin(Math.min(1, f * 1.6) * Math.PI) * 0.08 * dance * (p.armStyle > 0.5 ? 1 : 0.4)
    if (k === 0) { stepL = 0; liftL = s * 0.5 } else { liftR = s * 0.5 }
  }
  // ---- 体幹
  fkDefault(p, 'Root')
  const rb = R.Body
  p.P.Body.set(rb.p.x + bodyX, rb.p.y + bodyY, rb.p.z + bodyZ)
  _e.set(pitch * 0.5, yaw, roll, 'YXZ'); p.Q.Body.setFromEuler(_e).multiply(rb.q)
  fkDefault(p, 'Hips'); _e.set(0, -yaw * 0.4, -roll * 0.6, 'YXZ'); p.Q.Hips.premultiply(_q.setFromEuler(_e))
  for (const n of ['Abdomen', 'Torso', 'Chest']) { fkDefault(p, n); _e.set(pitch * 0.25, yaw * 0.15, roll * 0.15, 'YXZ'); p.Q[n].premultiply(_q.setFromEuler(_e)) }
  fkDefault(p, 'Neck')
  // 顔は DJ の方へ少し向ける
  _e.set(nod * 0.4 - pitch * 0.4, p.lookYaw * 0.4, tilt * 0.5, 'YXZ'); p.Q.Neck.premultiply(_q.setFromEuler(_e))
  fkDefault(p, 'Head'); _e.set(nod * 0.6, p.lookYaw * 0.5, tilt * 0.5, 'YXZ'); p.Q.Head.premultiply(_q.setFromEuler(_e))
  // ---- 腕（手の行き先を、ポーズの重みで混ぜる）
  const w = p.armW
  for (const s of ['L', 'R']) { HAND[s].set(0, 0, 0); POLE[s].set(0, 0, 0) }
  const pumpY = 0.1 * onBeat, wave = Math.sin(swPh) * 0.12
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1
    addArm(s, w.relax, 0.015, -0.47, 0.1 + swingArm * 0.16 * sg + sw * 0.4, 0.5, -0.3, -1)
    addArm(s, w.bent, 0.06 + 0.05 * Math.sin(swPh) * sg, -0.27 + 0.06 * onBeat, 0.25, 0.7, -0.6, -1)
    addArm(s, w.up, 0.24 + wave * sg, 0.52, 0.06, 1, 0.1, -0.4)
    addArm(s, w.clap, -0.13 - (1 - onBeat) * 0.1, -0.1, 0.32, 1, -0.6, -0.6)
    addArm(s, w.fold, -0.16, -0.18, 0.15, 0.8, -0.7, -0.4)
  }
  // こぶしを突き上げる（右手。左はだらん）
  addArm('R', w.pump, 0.12, 0.3 + pumpY, 0.24, 1, 0, -0.3); addArm('L', w.pump, 0.14, -0.3 + 0.05 * onBeat, 0.22, 0.6, -0.5, -1)
  // スマホで撮る（右手を顔の前、左はだらん）
  addArm('R', w.phone, -0.02, 0.1, 0.36, 1, -1, 0); addArm('L', w.phone, 0.1, -0.48, 0.06, 0.3, 0, -1)
  let tw = 0; for (const k in w) tw += w[k]
  for (const s of ['L', 'R']) {
    const up = 'UpperArm' + s, lo = 'LowerArm' + s, sh = 'Shoulder' + s
    fkDefault(p, sh)
    // 肩もすくめる（手を上げると上がる）
    fkDefault(p, up)
    tmpA.copy(HAND[s]).multiplyScalar(1 / tw).add(p.P[up])
    tmpB.copy(POLE[s]).multiplyScalar(1 / tw)
    ik2(p, up, lo, tmpA, tmpB)
    fkDefault(p, 'Wrist' + s)
  }
  // ---- 脚（足は床に。腰が下がれば膝が曲がる）
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1, f = 'Foot' + s, rf = R[f]
    const fx = rf.p.x + sg * p.stance + (s === 'L' ? 0 : 0), fz = rf.p.z + (s === 'L' ? stepL : stepR)
    const lift = (s === 'L' ? liftL : liftR) + Math.max(0, air - 0.04) * 0.9
    p.P[f].set(fx + bodyX * 0.15, rf.p.y + lift, fz)
    _e.set(0, yaw * 0.2 + sg * 0.12, 0, 'YXZ'); p.Q[f].setFromEuler(_e).multiply(rf.q)
    fkDefault(p, 'UpperLeg' + s)
    // 足首の位置（足の骨の頭の少し上）へ
    tmpA.copy(p.P[f]); tmpA.y += 0.0
    ik2(p, 'UpperLeg' + s, 'LowerLeg' + s, tmpA, tmpB.set(sg * 0.15, 0, 1))
  }
  write(p)
}

// ---------------------------------------------------------------- 群衆
export class Crowd {
  constructor(scene, templates, opt) {
    this.scene = scene; this.templates = templates; this.people = []; this.events = []
    this.rnd = opt.rnd || Math.random
    this.max = opt.max || 48
    this.extra = opt.extra || 0
    this.door = V(-9.2, 0, -15.5); this.doorIn = V(-7.6, 0, -14.2)
    // 立つ場所（DJ ブースに近い所から）
    this.spots = []
    const rnd = this.rnd
    for (let z = -3.2; z > -15.5; z -= 0.95) {
      const half = Math.min(7.6, 3.8 + (-z - 3.2) * 0.45)
      for (let x = -half; x <= half + 0.01; x += 0.92) this.spots.push({ p: V(x + (rnd() - 0.5) * 0.45, 0, z + (rnd() - 0.5) * 0.4), used: null, score: -z * 0.6 + Math.abs(x) * 0.35 + rnd() * 1.6 })
    }
    this.spots.sort((a, b) => a.score - b.score)
    // 人を先に全部作っておき、出し入れだけする（途中で作ると引っかかる）
    for (let i = 0; i < this.max; i++) {
      const tpl = templates[i % templates.length]
      const p = new Person(tpl, rnd)
      p.type = TYPE_BAG[(i * 7 + (rnd() * 3 | 0)) % TYPE_BAG.length]
      p.T = TYPES[p.type]
      p.obj.visible = false; scene.add(p.obj); this.people.push(p)
    }
  }
  get active() { return this.people.filter(p => p.state !== 'off') }
  count() { let n = 0; for (const p of this.people) if (p.state === 'dance' || p.state === 'enter') n++; return n }
  // 最初からいる人（その場に立っている）
  seed(n) { for (let i = 0; i < n; i++) this.spawn(true) }
  freeSpot() {
    const free = this.spots.filter(s => !s.used); if (!free.length) return null
    // 前の方から、少しばらして
    const k = Math.min(free.length - 1, Math.floor(Math.pow(this.rnd(), 1.6) * Math.min(free.length, 18)))
    return free[k]
  }
  // 後から届いたモデルの人を足す（最初は軽いモデルだけで始める）
  addTemplates(tpls) {
    const rnd = this.rnd
    for (let i = 0; i < this.extra; i++) {
      const p = new Person(tpls[i % tpls.length], rnd)
      p.type = TYPE_BAG[(i * 5 + (rnd() * 3 | 0)) % TYPE_BAG.length]; p.T = TYPES[p.type]
      p.obj.visible = false; this.scene.add(p.obj)
      // 入れる順がばらけるよう、まだ出ていない人の間に混ぜる
      const off = this.people.map((q, k) => q.state === 'off' ? k : -1).filter(k => k >= 0)
      const at = off.length ? off[(rnd() * off.length) | 0] : this.people.length
      this.people.splice(at, 0, p)
    }
    this.max += this.extra; this.extra = 0
  }
  spawn(instant) {
    const p = this.people.find(x => x.state === 'off'); if (!p) return null
    const s = this.freeSpot(); if (!s) return null
    s.used = p; p.spot = s; p.h = instant ? 0.06 + this.rnd() * 0.12 : 0.25; p.jump = -1
    p.face = (this.rnd() - 0.5) * 0.4
    if (instant) { p.obj.position.copy(s.p); p.state = 'dance'; p.obj.rotation.y = Math.atan2(-s.p.x * 0.15, 8) + p.face }
    else { p.obj.position.copy(this.door); p.state = 'enter'; p.path = [this.doorIn.clone(), s.p.clone()] }
    p.obj.visible = true; p.stay = 0
    this.linkNeighbors()
    return p
  }
  leave(p) {
    if (p.state !== 'dance') return
    if (p.spot) { p.spot.used = null; p.spot = null }
    p.state = 'leave'; p.path = [this.doorIn.clone(), this.door.clone()]
    this.linkNeighbors()
  }
  linkNeighbors() {
    const act = this.people.filter(p => p.state === 'dance' || p.state === 'enter')
    for (const p of act) {
      const sp = p.spot ? p.spot.p : p.obj.position
      p.nb = act.filter(q => q !== p && (q.spot ? q.spot.p : q.obj.position).distanceTo(sp) < 2.3)
      // 友達は隣と組む（少し向き合う）
      if (p.type === 'friend' && !p.buddy) { const b = p.nb.find(q => !q.buddy); if (b) { p.buddy = b; b.buddy = p } }
    }
  }
  // 盛り上がりのきっかけ（スクラッチ・効果音・音量）を、近い人ほど強く・少し遅れて伝える
  impulse(amount, kind, center) {
    for (const p of this.people) {
      if (p.state !== 'dance') continue
      const d = center ? p.obj.position.distanceTo(center) : 0
      const k = center ? Math.exp(-d / 6) : 1
      const delay = 0.08 + d * 0.035 + this.rnd() * 0.25
      this.events.push({ p, at: delay, amount: amount * k * (0.7 + this.rnd() * 0.6) * (p.type === 'tough' ? 0.4 : 1), kind })
    }
  }
  update(dt, env) {
    // 届いたきっかけ
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i]; e.at -= dt
      if (e.at > 0) continue
      this.events.splice(i, 1)
      const p = e.p; if (p.state !== 'dance') continue
      p.h = Math.min(1, Math.max(0, p.h + e.amount))
      if (e.amount > 0.02) { p.react = Math.max(p.react, 0.6 + e.amount * 4); p.reactKind = e.kind }
    }
    const songG = env.song ? env.song.id : 'house'
    let jumpers = 0
    for (const p of this.people) {
      if (p.state === 'off') continue
      if (p.state === 'enter' || p.state === 'leave') this.walk(p, dt)
      if (p.state === 'dance') {
        // 目指す盛り上がり = 曲の盛り上がり × 好み × 上がりやすさ × 音量 ＋ DJ の熱 ＋ 周りにつられる
        const T = p.T
        let like = T.genre[songG] ?? 0.8
        // 曲だけでは 6 割ほどまで。残りは DJ の操作（スクラッチ・効果音・カット）で積み上がった熱で上がる
        let own = Math.min(T.max, env.e * like * T.gain * env.volF * 0.62 + env.heat * 1.1 * env.volF * (0.4 + 0.6 * env.e))
        let nb = 0; if (p.nb && p.nb.length) { for (const q of p.nb) nb += q.h; nb /= p.nb.length }
        p.target = Math.min(T.max, (1 - T.follow) * own + T.follow * Math.max(own, nb) * env.volF)
        if (!env.playing) p.target = 0.05
        const up = p.target > p.h
        p.h += (p.target - p.h) * Math.min(1, dt * (up ? 0.45 + T.rate * 2 : 0.36))
        p.react = Math.max(0, p.react - dt)
        // 跳ぶ: 盛り上がっていて、曲の跳べる所（drop・groove の山）で、拍の頭から
        const canJump = env.song && env.song.style.jump > 0 && T.jump > 0 && (env.sec.kind === 'drop' || env.e > 0.75)
        const jt = env.sec.kind === 'drop' ? 0.58 : 0.72
        if (p.jump < 0 && canJump && p.h > jt && env.beatEdge) {
          const chance = (p.h - jt + 0.08) * 1.6 * T.jump * env.song.style.jump * (p.react > 0 ? 1.5 : 1)
          if (this.rnd() < chance) { p.jump = 0; p.jumpH = 0.12 + 0.2 * p.h * Math.min(1.2, T.jump) * (0.7 + this.rnd() * 0.5); this.chain(p) }
        }
        if (p.jump >= 0) jumpers++
        // 腕のポーズを選ぶ
        this.chooseArms(p, env, dt)
        // DJ の方を向く（友達同士は少し向き合う）
        const sp = p.obj.position
        let want = Math.atan2(-sp.x, -sp.z > 0 ? 9 : 9) * 0.4 + p.face * (1 - p.h * 0.6)
        if (p.buddy && p.buddy.state === 'dance') { const bp = p.buddy.obj.position; want = lerp(want, Math.atan2(bp.x - sp.x, bp.z - sp.z), 0.35 * (1 - smooth(0.7, 0.95, p.h))) }
        p.obj.rotation.y += (want - p.obj.rotation.y) * Math.min(1, dt * 2)
        p.lookYaw = (Math.atan2(-sp.x, 9) - p.obj.rotation.y) * 0.6
      }
      if (p.vis) pose(p, env, dt)
    }
    this.jumpers = jumpers
  }
  // 跳んだ人を見て、隣も跳びたくなる
  chain(p) {
    if (!p.nb) return
    for (const q of p.nb) this.events.push({ p: q, at: 0.25 + this.rnd() * 0.5, amount: 0.035 * (q.T.follow + 0.3), kind: 'jump' })
  }
  chooseArms(p, env, dt) {
    const h = p.h, w = p.armW, tgt = { relax: 0, bent: 0, pump: 0, up: 0, clap: 0, phone: 0, fold: 0 }
    const dance = smooth(0.15, 0.5, h)
    if (p.type === 'tough' && h < 0.45) tgt.fold = 1
    else if (p.type === 'phone' && (h > 0.5 || p.react > 0)) tgt.phone = 1
    else if (p.react > 0 && p.reactKind !== 'jump') { tgt.up = 1 }
    else if (h > 0.8 && (env.sec.kind === 'drop' || p.jump >= 0)) { if (p.armStyle < 0.45) tgt.up = 1; else tgt.pump = 1 }
    else if (h > 0.62) { if (p.armStyle < 0.3) tgt.pump = 1; else if (p.armStyle < 0.5 && env.song && env.song.style.half) tgt.clap = 1; else tgt.bent = 1 }
    else { tgt.relax = 1 - dance * 0.9; tgt.bent = dance * 0.9 }
    // 音量が下がって冷めた人は腕を下ろす
    let s = 0; for (const k in tgt) s += tgt[k]; if (!s) tgt.relax = 1
    const k = Math.min(1, dt * 4)
    for (const n in w) w[n] += (tgt[n] - w[n]) * k
  }
  walk(p, dt) {
    const to = p.path[0]; if (!to) return
    const pos = p.obj.position, d = _v.copy(to).sub(pos); d.y = 0
    const L = d.length(), step = p.speed * dt
    p.walkPh += dt * p.speed / 1.3
    p.obj.rotation.y = Math.atan2(d.x, d.z)
    if (L <= step) {
      pos.copy(to); p.path.shift()
      if (!p.path.length) {
        if (p.state === 'enter') { p.state = 'dance' }
        else { p.state = 'off'; p.obj.visible = false; p.buddy && (p.buddy.buddy = null); p.buddy = null }
      }
    } else pos.addScaledVector(d, step / L)
  }
  avgHype() { const a = this.people.filter(p => p.state === 'dance'); if (!a.length) return 0; return a.reduce((s, p) => s + p.h, 0) / a.length }
}
