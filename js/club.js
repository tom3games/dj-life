// クラブの箱: 暗いフロア・奥の LED の壁・天井のトラス・スポットライト・レーザー・スモーク。
// 明るさと動きは「曲の盛り上がり × 客の盛り上がり」で変える（DROP ボタンで強制しない）
import * as THREE from 'three'

const add = (p, o) => (p.add(o), o)
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t }

export function buildClub(scene, opt = {}) {
  const C = { lasers: [], spots: [], smoke: [], t: 0 }
  scene.background = new THREE.Color(0x020205)
  scene.fog = new THREE.FogExp2(0x05040a, 0.035)
  // 床（暗い・少しつや）。客の足元が分かるよう、ステージの光を受ける
  const floorTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#0b0b10'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2) }
    g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h)
  })
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(10, 12)
  const floor = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(26, 30), new THREE.MeshPhongMaterial({ map: floorTex, color: 0x9a9aa8, shininess: 60, specular: 0x222233 })))
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -9)
  // 壁と天井
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x0d0c12 })
  for (const s of [-1, 1]) { const w = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(30, 9), wallMat)); w.rotation.y = -s * Math.PI / 2; w.position.set(s * 12.5, 4.5, -9) }
  const ceil = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(26, 30), new THREE.MeshLambertMaterial({ color: 0x050508 }))); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 8, -9)
  // 奥の LED の壁（拍で光る帯）
  const ledMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, beat: { value: 0 }, e: { value: 0.3 }, c1: { value: new THREE.Color(0.2, 0.7, 1) }, c2: { value: new THREE.Color(1, 0.2, 0.7) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float t, beat, e; uniform vec3 c1, c2;
      void main(){
        vec2 g = vec2(vUv.x*96.0, vUv.y*28.0); vec2 f = fract(g); float px = step(0.18,f.x)*step(0.18,f.y);
        float col = floor(g.x)/96.0, row = floor(g.y)/28.0;
        float bars = step(row, 0.25 + 0.65*e*(0.55+0.45*sin(col*23.0 + t*2.0)) * (0.6+0.4*beat));
        float wave = 0.5+0.5*sin(col*6.28*2.0 - t*1.5 + row*3.0);
        vec3 c = mix(c1, c2, wave);
        float lum = (0.06 + 0.85*bars*e + 0.12*beat*e) * px;
        gl_FragColor = vec4(c*lum, 1.0);
      }`,
  })
  const led = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(20, 6), ledMat)); led.position.set(0, 4.2, -23.8)
  C.led = ledMat
  const backWall = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(26, 9), wallMat)); backWall.position.set(0, 4.5, -24)
  // 入口（左奥。人が出入りする）
  const doorGlow = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), new THREE.MeshBasicMaterial({ color: 0x3a2a18 })))
  doorGlow.rotation.y = Math.PI / 2; doorGlow.position.set(-12.45, 1.2, -15.5)
  const exitSign = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.25), new THREE.MeshBasicMaterial({ color: 0x1fbf5a }))); exitSign.rotation.y = Math.PI / 2; exitSign.position.set(-12.44, 2.7, -15.5)
  // トラス（天井の梁）
  const trussMat = new THREE.MeshLambertMaterial({ color: 0x2a2a30 })
  for (const z of [-4, -10, -16]) { const tr = add(scene, new THREE.Mesh(new THREE.BoxGeometry(20, 0.25, 0.25), trussMat)); tr.position.set(0, 6.4, z) }
  // ステージの前の縁（ブースの手前）とブースの側板は deck.js 側。ここではブースの下の光る帯
  const lip = add(scene, new THREE.Mesh(new THREE.BoxGeometry(9, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: 0x3355ff }))); lip.position.set(0, 1.85, -1.17); C.lip = lip
  // 光
  C.hemi = add(scene, new THREE.HemisphereLight(0x5a5c90, 0x0a0812, 0.55))
  C.key = add(scene, new THREE.DirectionalLight(0xffffff, 0.9)); C.key.position.set(0, 5, 3); C.key.target.position.set(0, 0, -8); scene.add(C.key.target)
  C.back = add(scene, new THREE.DirectionalLight(0x88aaff, 0.8)); C.back.position.set(0, 5, -26); C.back.target.position.set(0, 0, -6); scene.add(C.back.target)
  // スポットライトの光の筋（本物の光は重いので、光る円すいで見せる）
  const coneGeo = new THREE.ConeGeometry(1.4, 7, 20, 1, true); coneGeo.translate(0, -3.5, 0)
  const beamTex = canvasTex(4, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) })
  for (let i = 0; i < 6; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, map: beamTex, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    const cone = new THREE.Mesh(coneGeo, m); const g = new THREE.Group(); g.add(cone)
    g.position.set(-7.5 + i * 3, 6.3, i % 2 ? -10 : -4); scene.add(g)
    C.spots.push({ g, m, ph: i * 1.3 })
  }
  // レーザー（ステージの左右と奥から、客の上をなでる）
  const laserGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4, 1, true); laserGeo.translate(0, 0.5, 0); laserGeo.rotateX(Math.PI / 2)
  const emit = [[-4.5, 2.2, -1.6], [4.5, 2.2, -1.6], [0, 6.0, -23]]
  for (let e = 0; e < emit.length; e++) for (let i = 0; i < 6; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x33ff66, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    const l = new THREE.Mesh(laserGeo, m); l.position.set(...emit[e]); l.scale.z = 30; scene.add(l)
    C.lasers.push({ l, m, e, i })
  }
  // スモーク（床の上にうっすら）
  const smokeTex = canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) })
  for (let i = 0; i < 14; i++) {
    const m = new THREE.SpriteMaterial({ map: smokeTex, color: 0x8888aa, transparent: true, opacity: 0.0, depthWrite: false })
    const s = new THREE.Sprite(m); s.scale.set(7, 3.5, 1); s.position.set(-9 + Math.random() * 18, 0.8 + Math.random() * 1.2, -3 - Math.random() * 16); scene.add(s)
    C.smoke.push({ s, m, v: (Math.random() - 0.5) * 0.3, ph: Math.random() * 6 })
  }
  C.color1 = new THREE.Color(); C.color2 = new THREE.Color(); C.tmp = new THREE.Color()
  return C
}

// 毎フレーム: hype=フロアの盛り上がり、e=曲の盛り上がり、beat=拍の光り方（0〜1）、info=曲の位置
export function updateClub(C, dt, s) {
  C.t += dt
  const t = C.t, heat = Math.min(1, 0.5 * s.e + 0.8 * s.hype), drop = s.kind === 'drop' ? 1 : 0
  const c1 = C.color1.setRGB(...(s.song ? s.song.color : [0.3, 0.4, 1])), c2 = C.color2.setRGB(...(s.song ? s.song.color2 : [0.8, 0.3, 1]))
  C.led.uniforms.t.value = t; C.led.uniforms.beat.value = s.beat; C.led.uniforms.e.value = 0.15 + 0.85 * heat
  C.led.uniforms.c1.value.copy(c1); C.led.uniforms.c2.value.copy(c2)
  // 低い時は青や紫で落ち着かせ、上がると曲の色が強くなる
  C.tmp.setRGB(0.25, 0.25, 0.6).lerp(c1, heat)
  C.key.color.copy(C.tmp); C.key.intensity = 0.9 + 0.8 * heat + (0.5 + 1.2 * drop) * s.beat * heat
  C.back.color.copy(c2); C.back.intensity = 0.4 + 1.2 * heat * (0.7 + 0.3 * s.beat)
  C.hemi.intensity = 0.55 + 0.3 * heat
  C.lip.material.color.copy(c1).multiplyScalar(0.4 + 0.6 * s.beat)
  // スポット: 盛り上がるほど速く・明るく・大きく振る
  for (const sp of C.spots) {
    const sw = 0.25 + 0.5 * heat
    sp.g.rotation.z = Math.sin(t * (0.4 + heat * 0.9) + sp.ph) * sw
    sp.g.rotation.x = Math.cos(t * (0.33 + heat * 0.7) + sp.ph * 1.7) * sw * 0.6
    sp.m.opacity = 0.03 + 0.16 * heat + 0.14 * s.beat * heat
    sp.m.color.copy(sp.ph % 2.6 < 1.3 ? c1 : c2)
  }
  // レーザー: 曲の山（drop）と客の熱で本数が増える
  const nOn = Math.round(heat * 5 + drop * 2 + (heat > 0.75 ? 1 : 0))
  for (const L of C.lasers) {
    const on = L.i < nOn && heat > 0.25
    const target = on ? (0.35 + 0.4 * s.beat) * (L.e === 2 ? 0.8 : 1) : 0
    L.m.opacity += (target - L.m.opacity) * Math.min(1, dt * 10)
    const spread = (L.i - 2.5) * (0.12 + 0.05 * heat)
    const yaw = L.e === 2 ? spread + Math.sin(t * 0.8 + L.i) * 0.2 : (L.e === 0 ? 1 : -1) * (0.25 + 0.2 * Math.sin(t * (0.9 + heat) + L.i * 0.6)) + spread
    const pitch = L.e === 2 ? 0.15 + Math.sin(t * 1.1 + L.i) * 0.05 : -0.05 - 0.05 * Math.sin(t * 1.3 + L.i)
    L.l.rotation.set(pitch, L.e === 2 ? yaw : Math.PI + yaw, 0, 'YXZ')
    L.m.color.copy(L.i % 2 ? c1 : c2).lerp(C.tmp.setRGB(0.2, 1, 0.4), 0.5)
  }
  // スモーク: 盛り上がると濃く
  for (const k of C.smoke) {
    k.s.position.x += k.v * dt; if (k.s.position.x > 10) k.s.position.x = -10; if (k.s.position.x < -10) k.s.position.x = 10
    k.m.opacity = (0.02 + 0.1 * heat) * (0.7 + 0.3 * Math.sin(t * 0.3 + k.ph))
    k.m.color.copy(c1).lerp(c2, 0.5 + 0.5 * Math.sin(t * 0.2 + k.ph)).multiplyScalar(0.6)
  }
}
