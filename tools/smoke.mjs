import '../mute-auto.mjs'
// 起動して、タイトル→遊ぶ→少し進めて撮る（目で見る用）。node tools/smoke.mjs [song] [秒] [幅x高さ]
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8893, [song = 'edm', sec = '125', size = '390x844'] = process.argv.slice(2)
const [w, h] = size.split('x').map(Number)
const srv = spawn('node', ['server.mjs'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, PORT }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const pg = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: h > w, hasTouch: true })
const errs = []; pg.on('pageerror', e => errs.push('pageerror ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await pg.goto(`http://localhost:${PORT}/?seed=3&song=${song}`)
await pg.waitForFunction('window.__djlifeReady', null, { timeout: 30000 })
await pg.waitForTimeout(600)
await pg.screenshot({ path: `shots/smoke-title-${size}.png` })
await pg.evaluate(id => window.djlife.dbg.start(id), song)
await pg.waitForTimeout(800)
await pg.evaluate(t => { window.djlife.dbg.skip(+t) }, sec)
await pg.waitForTimeout(4000)
const st = await pg.evaluate(() => window.djlife.dbg.state())
await pg.screenshot({ path: `shots/smoke-play-${song}-${size}.png` })
console.log(JSON.stringify({ errs, st: { ...st, states: undefined }, fps: await pg.evaluate(() => window.djlife.dbg.fps()), layout: await pg.evaluate(() => window.djlife.dbg.layout()) }))
await b.close(); srv.kill()
