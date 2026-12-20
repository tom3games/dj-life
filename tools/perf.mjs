import '../mute-auto.mjs'
// 客の人数ごとの重さ（390x844）。CPU を 4 倍遅くした chromium で、1コマの時間と fps を測る。node tools/perf.mjs
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8893
const srv = spawn('node', ['server.mjs'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, PORT }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
for (const [n, thr] of [[18, 1], [64, 1], [18, 4], [64, 4]]) {
  const pg = await b.newPage({ viewport: { width: 390, height: 844 } })
  const cdp = await pg.context().newCDPSession(pg)
  await pg.goto(`http://localhost:${PORT}/?seed=3&start=${n}&max=64`); await pg.waitForFunction('window.__djlifeReady'); await pg.waitForTimeout(3000)
  await pg.evaluate(() => window.djlife.dbg.start('edm')); await pg.evaluate(() => window.djlife.dbg.skip(122)); await pg.waitForTimeout(3000)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: thr })
  await pg.evaluate(() => { const c = window.djlife.crowd, u = c.update.bind(c); window.__um = []; c.update = (...a) => { const t = performance.now(); u(...a); window.__um.push(performance.now() - t) } })
  const r = await pg.evaluate(() => new Promise(ok => { const ts = []; let last = performance.now(); const f = t => { ts.push(t - last); last = t; if (ts.length < 180) requestAnimationFrame(f); else ok(ts) }; requestAnimationFrame(f) }))
  r.sort((a, b) => a - b)
  const med = r[r.length >> 1], p95 = r[Math.floor(r.length * 0.95)]
  const info = await pg.evaluate(() => { const u = window.__um.slice().sort((a, b) => a - b); return { n: window.djlife.crowd.count(), crowdMs: +u[u.length >> 1].toFixed(2) } })
  console.log(JSON.stringify({ people: info.n, cpuSlow: thr, fps: +(1000 / med).toFixed(1), p95ms: +p95.toFixed(1), crowdUpdateMs: info.crowdMs }))
  await pg.close()
}
await b.close(); srv.kill()
