import './mute-auto.mjs'
// DJ LIFE の検査（chromium と webkit）。node verify.mjs [--quick]
// 起動・曲のランダム・スクラッチで位置が前後に動く・音量のつまみと音量が一致・効果音・観客の動きが曲の盛り上がりで変わる・
// 連打で点が上がらない・コンソールエラー0・390x844 と横（844x390）で一画面・本物の指（マウスとタッチ）で押す
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
const PORT = +(process.env.VPORT || 8892), URL = `http://localhost:${PORT}/`
const QUICK = process.argv.includes('--quick')
const srv = spawn('node', ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 600))
let ok = 0, ng = 0
const check = (name, cond, info = '') => { if (cond) ok++; else ng++; console.log(`${cond ? 'OK ' : 'NG '} ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`) }

// 古い iPhone で読めない正規表現の後読みが無いこと
const js = readdirSync('js').map(f => readFileSync('js/' + f, 'utf8')).join('\n')
check('後読み (?<= (?<! が無い', !/\(\?<[=!]/.test(js))

async function page(browser, w, h, q = '') {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: false })
  await muteContext(ctx)
  const pg = await ctx.newPage()
  pg.errs = []; pg.on('pageerror', e => pg.errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') pg.errs.push(m.text()) })
  await pg.goto(URL + '?seed=7' + q)
  await pg.waitForFunction('window.__djlifeReady', null, { timeout: 40000 })
  return pg
}
const S = pg => pg.evaluate(() => window.djlife.dbg.state())
const XY = (pg, w) => pg.evaluate(w => window.djlife.dbg.xy(w), w)

for (const [bname, B] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await B.launch(bname === 'chromium' ? MUTE_LAUNCH : {})
  console.log(`--- ${bname}`)
  // 1. 起動・OGP・拡大止め・一画面
  const pg = await page(browser, 390, 844)
  const head = await pg.evaluate(() => ({ og: !!document.querySelector('meta[property="og:image"]') && !!document.querySelector('meta[name="twitter:card"]'), vp: document.querySelector('meta[name=viewport]').content }))
  check('OGP 一式', head.og); check('拡大止め', /maximum-scale=1/.test(head.vp) && /user-scalable=no/.test(head.vp))
  check('タイトルが出る', await pg.isVisible('#bStart'))
  // 2. 本物の指で START → 遊び方3ページ → 開始
  await pg.click('#bStart'); check('遊び方が出る', await pg.isVisible('#howto'))
  for (let i = 0; i < 3; i++) await pg.click('#howNext')
  await pg.waitForFunction(() => window.djlife.G.mode === 'play' && window.djlife.G.song, null, { timeout: 15000 })
  let st = await S(pg)
  check('曲が自動で始まる（時間が進む）', await pg.waitForFunction(() => window.djlife.G.t > 0.5, null, { timeout: 8000 }).then(() => true).catch(() => false))
  const fit = await pg.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth }))
  check('390x844 一画面', fit.sh <= fit.ih && fit.sw <= fit.iw, fit)
  // 3. スクラッチ: 円盤の右側を下へ＝時計回り＝前、上へ＝逆
  const e = await XY(pg, 'platterEdge')
  const r0 = (await S(pg)).rec
  await pg.mouse.move(e.x, e.y - 30); await pg.mouse.down()
  for (let i = 1; i <= 12; i++) await pg.mouse.move(e.x, e.y - 30 + i * 5)
  const r1 = (await S(pg)).rec
  for (let i = 1; i <= 12; i++) await pg.mouse.move(e.x, e.y + 30 - i * 5)
  const r2 = (await S(pg)).rec
  await pg.mouse.up()
  check('スクラッチ: 時計回りでレコードが前へ', r1 > r0 + 0.05, { r0, r1 })
  check('スクラッチ: 反時計回りで戻る', r2 < r1 - 0.05, { r1, r2 })
  const lat = await pg.evaluate(() => window.djlife.dbg.latency())
  check('スクラッチの音の命令が出ている', (await pg.evaluate(() => window.djlife.Audio.calls.scratch || 0)) > 10)
  check('指の動きを受けてから音の側へ送るまで < 2ms（中央値）', lat.handlerMs != null && lat.handlerMs < 2, lat)
  // 4. 音量のつまみ: 指の位置 → つまみ → 音量が一致
  for (const v of [0.1, 0.5, 1.0]) {
    const f = await XY(pg, 'fader' + v)
    await pg.mouse.click(f.x, f.y)
    const s = await S(pg)
    check(`音量 ${v}: つまみ ${s.fader.toFixed(2)}・音量 ${s.faderGain.toFixed(3)}（2乗）`, Math.abs(s.fader - v) < 0.06 && Math.abs(s.faderGain - s.fader * s.fader) < 0.02)
  }
  // 5. 効果音: タッチで押す
  const fx = await XY(pg, 'fx')
  const before = await pg.evaluate(() => { const c = window.djlife.Audio.calls; return (c.siren || 0) + (c.crash || 0) })
  await pg.touchscreen.tap(fx.x, fx.y)
  const after = await pg.evaluate(() => { const c = window.djlife.Audio.calls; return (c.siren || 0) + (c.crash || 0) })
  check('効果音ボタン（タッチ）で鳴る', after === before + 1)
  // 6. 連打は逆効果（熱が下がる）
  await pg.evaluate(() => { window.djlife.G.heat = 0.2 })
  for (let i = 0; i < 8; i++) { await pg.touchscreen.tap(fx.x, fx.y); await pg.waitForTimeout(90) }
  const heatSpam = (await S(pg)).heat
  check('効果音の連打で熱が上がらない', heatSpam < 0.2, { heat: heatSpam })
  check('無音のまま', await pg.evaluate(() => window.__muteOk()))
  // 7. 曲のランダム: 8回始めて、続けて同じ曲が無く、3曲以上出る
  const seq = []
  for (let i = 0; i < 8; i++) { await pg.evaluate(() => window.djlife.dbg.start()); seq.push((await S(pg)).song) }
  check('曲はランダムで同じ曲が続かない', new Set(seq).size >= 3 && seq.every((s, i) => i === 0 || s !== seq[i - 1]), seq.join(','))
  check('コンソールエラー 0', pg.errs.length === 0, pg.errs.slice(0, 3))
  await pg.context().close()

  // 8. 観客が曲の盛り上がりで変わる（EDM: ブレイクとサビ）・踊りがそろっていない・音量で冷める
  if (bname === 'chromium' || !QUICK) {
    const p2 = await page(browser, 390, 844, '&song=edm&start=22')
    await p2.evaluate(() => window.djlife.dbg.start('edm'))
    await p2.evaluate(() => window.djlife.dbg.skip(103)); await p2.waitForTimeout(7000)
    const brk = await S(p2); const poseB = await p2.evaluate(() => window.djlife.dbg.poses())
    await p2.evaluate(() => window.djlife.dbg.skip(122)); await p2.waitForTimeout(7000)
    let jmax = 0; for (let i = 0; i < 8; i++) { jmax = Math.max(jmax, (await S(p2)).jumpers); await p2.waitForTimeout(250) }
    const drop = await S(p2); const poseD = await p2.evaluate(() => window.djlife.dbg.poses())
    check('サビの方がブレイクより盛り上がる', drop.hype > brk.hype + 0.15, { brk: +brk.hype.toFixed(2), drop: +drop.hype.toFixed(2) })
    check('サビで跳ぶ人がいる', jmax >= 2, { jumpers: jmax, n: drop.n })
    const handsUp = ps => ps.filter(p => Math.max(p.WristL, p.WristR) > p.Head).length
    check('サビで手を上げる人が増える', handsUp(poseD) > handsUp(poseB), { brk: handsUp(poseB), drop: handsUp(poseD) })
    const ys = poseD.map(p => p.Body), mean = ys.reduce((a, b) => a + b, 0) / ys.length, sd = Math.sqrt(ys.reduce((a, b) => a + (b - mean) ** 2, 0) / ys.length)
    check('全員が同じ動きをしていない（腰の高さのばらつき）', sd > 0.01, { sd: +sd.toFixed(3) })
    // 音量を下げる → 盛り上がりがゆっくり下がる（3秒ではまだ帰らない）
    const n0 = drop.n, h0 = drop.hype
    const f = await XY(p2, 'fader0.03'); await p2.mouse.click(f.x, f.y)
    await p2.waitForTimeout(5000)
    const low = await S(p2)
    check('音量を下げると5秒で冷める（すぐ帰らない）', low.hype < h0 - 0.1 && low.n >= n0 - 1, { h0: +h0.toFixed(2), h: +low.hype.toFixed(2), n0, n: low.n, fader: low.fader, volF: +low.volF.toFixed(2) })
    check('コンソールエラー 0（観客）', p2.errs.length === 0, p2.errs.slice(0, 3))
    await p2.context().close()
  }
  // 9. 横持ちでも一画面・機材が画面内
  const p3 = await page(browser, 844, 390)
  await p3.evaluate(() => window.djlife.dbg.start('house')); await p3.waitForTimeout(800)
  const pts = await Promise.all(['platter', 'fx', 'fader0', 'fader1'].map(w => XY(p3, w)))
  const fit3 = await p3.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth }))
  check('844x390 一画面・機材が画面内', fit3.sh <= fit3.ih && pts.every(p => p.x > 0 && p.x < 844 && p.y > 0 && p.y < 390), pts.map(p => [p.x | 0, p.y | 0]))
  check('コンソールエラー 0（横）', p3.errs.length === 0, p3.errs.slice(0, 3))
  await p3.context().close()
  for (const [w, h] of [[360, 640], [430, 932]]) {
    const p4 = await page(browser, w, h); await p4.evaluate(() => window.djlife.dbg.start('disco')); await p4.waitForTimeout(500)
    const pts4 = await Promise.all(['platter', 'fx', 'fader0', 'fader1'].map(x => XY(p4, x)))
    check(`${w}x${h} 機材が画面内`, pts4.every(p => p.x > 0 && p.x < w && p.y > 0 && p.y < h))
    await p4.context().close()
  }
  await browser.close()
}
console.log(`\n${ok} OK / ${ng} NG`)
srv.kill()
process.exit(ng ? 1 : 0)
