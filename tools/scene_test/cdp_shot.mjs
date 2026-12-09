// Reliable 3D-map captures: drive headless Edge over the DevTools protocol, wait for the map's first frame,
// optionally set a camera view, let it settle, then screenshot.
//   node tools/scene_test/cdp_shot.mjs <out.png> <url> [view-js] [settle-ms]
// view-js runs in the page with K = window.KOA_V (return a value to print it; set K.noSnap = true to leave the camera moving) (want, cur, target, camera, PLACES, WS, select, snap); add ?shot to the url.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [out, url, view = '', settle = '2500'] = process.argv.slice(2);
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', PORT = 9300 + Math.floor(Math.random() * 600);
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-'));
const ed = spawn(EDGE, ['--headless=new', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--window-size=1600,1000', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let tgt; for (let i = 0; i < 60 && !tgt; i++) { await sleep(250); try { tgt = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page'); } catch {} }
const ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const wait = new Map(), logs = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
  if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
  if (m.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)); };
const cmd = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async x => (await cmd('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value;
await cmd('Runtime.enable'); await cmd('Page.enable');
const VW = +(process.env.CDP_W || 1600), VH = +(process.env.CDP_H || 1000), MOB = !!process.env.CDP_MOBILE;   // viewport; CDP_MOBILE=1 emulates a touch phone
await cmd('Emulation.setDeviceMetricsOverride', { width: VW, height: VH, deviceScaleFactor: MOB ? 2 : 1, mobile: MOB });
if (MOB) { await cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await cmd('Emulation.setEmitTouchEventsForMouse', { enabled: true }); }
await cmd('Page.navigate', { url });
let ready = false; for (let i = 0; i < 240 && !ready; i++) { await sleep(500); ready = await ev(`document.readyState === 'complete' && (!document.querySelector('#map-canvas') || (!!document.querySelector('.is-done') && !!window.KOA_V))`); }
if (!ready) logs.push('TIMEOUT waiting for first frame');
if (view) { const r = await ev(`(async () => { const K = window.KOA_V || { snap() {} }; const out = await (async () => { ${view} })(); if (!K.noSnap) K.snap(); return out; })()`); if (r !== undefined) console.log('view →', JSON.stringify(r)); }
await sleep(+settle);
if (process.env.CDP_FULL) {   // CDP_FULL=1: the whole page, top to bottom
  const fullH = await ev('Math.min(document.documentElement.scrollHeight, 16000)');
  await cmd('Emulation.setDeviceMetricsOverride', { width: VW, height: fullH, deviceScaleFactor: MOB ? 2 : 1, mobile: MOB }); await sleep(900);
}
const shot = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: MOB });
const fps = await ev(`new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => (++n, performance.now() - t0 < 2000 ? requestAnimationFrame(f) : r(Math.round(n / 2))); requestAnimationFrame(f); })`);
fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log(`fps≈${fps}`); for (const l of logs.filter(l => !/scene test props/.test(l))) console.log(l.slice(0, 400));
ws.close(); ed.kill(); setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} process.exit(0); }, 500);
