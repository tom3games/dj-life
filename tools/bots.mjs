import '../mute-auto.mjs'
// 遊び方ごとの点（4倍速で1曲通す）: 何もしない／効果音を連打＋こすり続ける／区間の頭で効果音
// node tools/bots.mjs [song]
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8893, song = process.argv[2] || 'house'
const srv = spawn('node', ['server.mjs'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, PORT }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch()
const out = {}
for (const bot of ['none', 'spam', 'good']) {
  const pg = await b.newPage({ viewport: { width: 390, height: 844 } })
  await pg.goto(`http://localhost:${PORT}/?seed=11&fast=1`); await pg.waitForFunction('window.__djlifeReady')
  await pg.evaluate(id => { window.djlife.dbg.start(id); window.djlife.dbg.speed(4) }, song)
  await pg.waitForTimeout(800)
  const fx = await pg.evaluate(() => window.djlife.dbg.xy('fx')), pl = await pg.evaluate(() => window.djlife.dbg.xy('platterEdge'))
  const t0 = Date.now(); let nextSec = 1
  while (await pg.evaluate(() => window.djlife.G.mode === 'play' && !window.djlife.G.ended) && Date.now() - t0 < 120000) {
    if (bot === 'spam') {
      await pg.mouse.click(fx.x, fx.y)
      await pg.mouse.move(pl.x, pl.y - 20); await pg.mouse.down(); for (let i = 0; i < 6; i++) await pg.mouse.move(pl.x, pl.y + (i % 2 ? -20 : 20)); await pg.mouse.up()
    } else if (bot === 'good') {
      const s = await pg.evaluate(n => { const G = window.djlife.G, sec = G.song.sections[n]; return sec ? { dt: sec.t - G.t } : null }, nextSec)
      if (s && s.dt < 0.12 && s.dt > -0.1) { await pg.mouse.click(fx.x, fx.y); nextSec++ }
      else if (s && s.dt <= -0.1) nextSec++
    }
    await pg.waitForTimeout(bot === 'good' ? 5 : 120)
  }
  out[bot] = await pg.evaluate(() => { const s = window.djlife.dbg.stats(); return { score: s.score, avg: +s.avg.toFixed(2), maxCrowd: s.maxCrowd, fx: `${s.goodF}/${s.nF}`, scr: `${s.goodS}/${s.nS}` } })
  console.log(bot, JSON.stringify(out[bot]))
  await pg.close()
}
console.log((out.spam.score <= out.none.score * 1.05 ? 'OK ' : 'NG ') + '連打は何もしないより点が上がらない')
console.log((out.good.score > out.spam.score ? 'OK ' : 'NG ') + '区間の頭で押す方が連打より上')
await b.close(); srv.kill()
