import './mute-auto.mjs'
// SNS 用の画像（1200x630）: サビで跳んでいるフロアと手元の機材＋題名。node og.mjs
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8894
const srv = spawn('node', ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const pg = await b.newPage({ viewport: { width: 1200, height: 630 } })
await pg.goto(`http://localhost:${PORT}/?seed=4&start=30&max=48&lang=ja`); await pg.waitForFunction('window.__djlifeReady')
await pg.waitForTimeout(2500)
await pg.evaluate(() => { window.djlife.dbg.start('edm') }); await pg.waitForTimeout(500)
await pg.evaluate(() => { window.djlife.dbg.skip(121); window.djlife.G.heat = 0.42 })
await pg.waitForTimeout(9000)
for (let i = 0; i < 40; i++) { if ((await pg.evaluate(() => window.djlife.crowd.jumpers)) >= 5) break; await pg.waitForTimeout(100) }
await pg.evaluate(() => {
  document.getElementById('hud').hidden = true
  const d = document.createElement('div')
  d.style.cssText = 'position:fixed;left:44px;top:36px;z-index:50;font-family:system-ui,-apple-system,"Hiragino Sans",sans-serif;color:#f3f1ec;text-shadow:0 4px 24px rgba(0,0,0,.8)'
  d.innerHTML = '<div style="font-weight:900;font-size:120px;letter-spacing:-.04em;line-height:.88">DJ<br><span style="color:#ff3d6e">LIFE</span></div><div style="margin-top:18px;font-size:30px;font-weight:800">知らない曲で、フロアを満員に。</div>'
  document.body.appendChild(d)
})
await pg.screenshot({ path: 'og.png' })
console.log(await pg.evaluate(() => JSON.stringify({ j: window.djlife.crowd.jumpers, n: window.djlife.crowd.count() })))
await b.close(); srv.kill()
