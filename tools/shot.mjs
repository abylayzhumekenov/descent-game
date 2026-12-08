// Dev-only headless screenshot + console capture via the Chrome DevTools
// Protocol. No dependencies. Usage:
//   node tools/shot.mjs <url> <out.png> [width] [height] [script]
// Requires Chrome started with --remote-debugging-port=9222.

const url = process.argv[2] || 'http://127.0.0.1:8123/';
const out = process.argv[3] || '/tmp/optim.png';
const width = Number(process.argv[4] || 1440);
const height = Number(process.argv[5] || 1000);
const script = process.argv[6] || '';

import { writeFileSync } from 'node:fs';

const targets = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = targets.find((t) => t.type === 'page');
if (!page) throw new Error('no page target');

const ws = new WebSocket(page.webSocketDebuggerUrl);
let seq = 0;
const pending = new Map();
const logs = [];

ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id) {
    const cb = pending.get(msg.id);
    if (cb) {
      pending.delete(msg.id);
      cb(msg);
    }
    return;
  }
  if (msg.method === 'Runtime.consoleAPICalled') {
    logs.push(`console.${msg.params.type}: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    logs.push(`EXCEPTION: ${msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text}`);
  }
  if (msg.method === 'Log.entryAdded') {
    logs.push(`log.${msg.params.entry.level}: ${msg.params.entry.text}`);
  }
});

const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });

await new Promise((res) => ws.addEventListener('open', res, { once: true }));
await send('Runtime.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.enable');
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width,
  height,
  deviceScaleFactor: 1,
  mobile: false,
});
await send('Page.navigate', { url });
await new Promise((r) => setTimeout(r, 1400));
if (script) {
  const r = await send('Runtime.evaluate', { expression: script, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) logs.push(`EVAL ERROR: ${r.result.exceptionDetails.text}`);
  if (r.result?.result?.value !== undefined) console.log('eval:', JSON.stringify(r.result.result.value));
  await new Promise((r2) => setTimeout(r2, 900));
}
const shot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log(`wrote ${out}`);
if (logs.length) {
  console.log('--- console ---');
  for (const l of logs) console.log(l);
} else {
  console.log('console clean');
}
ws.close();
process.exit(0);
