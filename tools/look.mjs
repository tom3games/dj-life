import '../mute-auto.mjs'
// 人を近くで見る: node tools/look.mjs <song> <秒> <out> [x y z lx ly lz fov]
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = 8893, [song = 'edm', sec = '125', out = 'look', ...c] = process.argv.slice(2)
const srv = spawn('node', ['server.mjs'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, PORT }, stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const pg = await b.newPage({ viewport: { width: 800, height: 600 } })
const errs = []; pg.on('pageerror', e => errs.push(e.message))
await pg.goto(`http://localhost:${PORT}/?seed=5&song=${song}&start=${process.env.N || 12}`)
await pg.waitForFunction('window.__djlifeReady', null, { timeout: 30000 })
await pg.evaluate(id => window.djlife.dbg.start(id), song)
await pg.waitForTimeout(500)
await pg.evaluate(t => window.djlife.dbg.skip(+t), sec)
await pg.waitForTimeout(+(process.env.WAIT || 3000))
const cc = c.length ? c.map(Number) : [0, 1.6, 1.5, 0, 1.0, -4, 45]
await pg.evaluate(a => window.djlife.dbg.cam(...a), cc)
await pg.waitForTimeout(300)
await pg.screenshot({ path: `shots/${out}.png` })
console.log(JSON.stringify({ errs, st: await pg.evaluate(() => { const s = window.djlife.dbg.state(); delete s.states; return s }) }))
await b.close(); srv.kill()
