import '../mute-auto.mjs'
// 横丁の紹介ページ用のスクショ（430x932）: 1 サビのフロア 2 結果画面。node tools/shots.mjs <出力フォルダ>
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8895, OUT = process.argv[2] || 'shots'
const srv = spawn('node', ['server.mjs'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, PORT }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const pg = await b.newPage({ viewport: { width: 430, height: 932 } })
const errs = []; pg.on('pageerror', e => errs.push(e.message))
await pg.goto(`http://localhost:${PORT}/?seed=4&start=30&lang=ja`); await pg.waitForFunction('window.__djlifeReady'); await pg.waitForTimeout(2500)
await pg.evaluate(() => window.djlife.dbg.start('edm')); await pg.waitForTimeout(400)
await pg.evaluate(() => { window.djlife.dbg.skip(121); window.djlife.G.heat = 0.42 }); await pg.waitForTimeout(9000)
for (let i = 0; i < 40; i++) { if ((await pg.evaluate(() => window.djlife.crowd.jumpers)) >= 4) break; await pg.waitForTimeout(100) }
await pg.screenshot({ path: OUT + '/dj-life-1.png' })
await pg.evaluate(() => window.djlife.dbg.end()); await pg.waitForTimeout(3500)
await pg.screenshot({ path: OUT + '/dj-life-2.png' })
console.log(JSON.stringify({ errs }))
await b.close(); srv.kill()
