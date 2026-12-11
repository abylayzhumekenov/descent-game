// Optional browser play-screen smoke test using Chrome DevTools Protocol.
// Skips cleanly when Chrome is not installed.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};
const chrome = [
  process.env.CHROME_BIN,
  'google-chrome',
  'google-chrome-stable',
  'chromium',
  'chromium-browser',
  '/usr/bin/google-chrome',
].find((bin) => bin && (existsSync(bin) || spawnSync('which', [bin]).status === 0));

if (!chrome) {
  console.log('  skip  browser play test (Chrome not found)\n');
  process.exit(0);
}

const server = http.createServer(async (req, res) => {
  let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (pathname === '/') pathname = '/index.html';
  const file = normalize(join(root, pathname));
  if (!file.startsWith(root)) {
    res.writeHead(403);
    res.end();
    return;
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const userDir = `/tmp/descent-chrome-${process.pid}`;
const child = spawn(
  chrome,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDir}`,
    `http://127.0.0.1:${port}/`,
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);

let wsUrl = null;
child.stderr.on('data', (d) => {
  const match = d.toString().match(/DevTools listening on (ws:\/\/[^\s]+)/);
  if (match) wsUrl = match[1];
});

let send = null;
try {
  for (let i = 0; i < 100 && !wsUrl; i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(wsUrl, 'Chrome did not expose a DevTools URL');

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let seq = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (!msg.id || !pending.has(msg.id)) return;
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  };
  send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  const targets = await send('Target.getTargets');
  const page = targets.targetInfos.find((t) => t.type === 'page');
  assert.ok(page, 'no page target');
  const attached = await send('Target.attachToTarget', { targetId: page.targetId, flatten: true });
  const session = attached.sessionId;
  const evaluate = async (expression) => {
    const out = await send('Runtime.evaluate', { expression, returnByValue: true }, session);
    return out.result?.value;
  };

  await new Promise((r) => setTimeout(r, 1200));
  const mapText = await evaluate('document.body.innerText');
  assert.ok(mapText.includes('First Probe'), 'map select did not render');
  assert.ok(mapText.includes('Anisotropic Bowl'), 'adaptive map missing from select');

  await evaluate("document.querySelector('.level-card:not(.locked)').click()");
  await new Promise((r) => setTimeout(r, 1000));
  const playText = await evaluate('document.body.innerText');
  assert.ok(playText.includes('First Probe'), 'play screen missing level title');
  assert.ok(playText.includes('EVALUATIONS'), 'play screen missing budget');
  assert.ok(playText.includes('Essentials'), 'campaign palette missing Essentials');
  const hasLibraryToggle = await evaluate("!!document.querySelector('.pal-tier-toggle')");
  assert.equal(hasLibraryToggle, false, 'campaign palette should not show the Workshop Library');
  const loopHidden = await evaluate("document.querySelector('.loop-btn')?.classList.contains('hidden')");
  assert.equal(loopHidden, true, 'campaign should not offer loop authoring');

  // Unlock the campaign, then open a Workshop and verify the Workshop Library.
  const progress = Object.fromEntries(
    ['l1', 'l1b', 'l2a', 'l2b', 'l2t', 'l2s', 'l2r', 'l2l', 'l2p', 'l2x', 'l3', 'l3c', 'l4', 'l5', 'v1', 'a1', 'a2', 'l6', 'l6b', 'l7', 'l8', 'l9', 'l10'].map((id) => [
      id,
      { cleared: true, stars: 3, best: 1 },
    ]),
  );
  progress.recipes = { momentum: true };
  await evaluate(
    `localStorage.setItem('descent.progress.v1', ${JSON.stringify(JSON.stringify(progress))}); location.reload();`,
  );
  await new Promise((r) => setTimeout(r, 1500));

  // Discovered recipes are Workshop-only.
  await evaluate(
    "[...document.querySelectorAll('.level-card')].find((c) => c.textContent.includes('Curved Valley'))?.click()",
  );
  await new Promise((r) => setTimeout(r, 1000));
  const campaignRecipes = await evaluate(
    "[...document.querySelectorAll('.pal-name')].some((n) => n.textContent.includes('Momentum'))",
  );
  const campaignLibrary = await evaluate("!!document.querySelector('.pal-tier-toggle')");
  assert.equal(campaignRecipes, false, 'campaign must not expose discovered recipes');
  assert.equal(campaignLibrary, false, 'campaign palette should not show the Workshop Library');

  // Now open a Workshop and verify the Workshop Library.
  await evaluate('location.reload()');
  await new Promise((r) => setTimeout(r, 1500));
  await evaluate(
    "[...document.querySelectorAll('.level-card')].find((c) => c.textContent.includes('Born Rough'))?.click()",
  );
  await new Promise((r) => setTimeout(r, 1000));
  const sandboxText = await evaluate('document.body.innerText');
  assert.ok(sandboxText.includes('Born Rough'), 'workshop level did not open');
  assert.ok(sandboxText.includes('WORKSHOP'), 'workshop level is not labelled');
  const sandboxTier = await evaluate("document.querySelector('.pal-tier')?.textContent");
  assert.equal(sandboxTier, 'Essentials', 'sandbox palette missing Essentials');
  const sandboxLibrary = await evaluate("!!document.querySelector('.pal-tier-toggle')");
  assert.equal(sandboxLibrary, true, 'sandbox palette should show the Library');
  const workshopRecipe = await evaluate(
    "[...document.querySelectorAll('.pal-name')].some((n) => n.textContent.includes('Momentum'))",
  );
  assert.equal(workshopRecipe, true, 'discovered Momentum should be in the Workshop Library');
  const loopVisible = await evaluate("!!document.querySelector('.loop-btn:not(.hidden)')");
  assert.equal(loopVisible, true, 'sandbox should offer loop authoring');

  console.log('  ok  headless Chrome opens a campaign level and renders the palette');
  console.log('  ok  campaign palette hides discovered recipes');
  console.log('  ok  headless Chrome opens a Workshop and renders the Workshop Library\n');
} finally {
  if (send) {
    try {
      await send('Browser.close');
    } catch {
      /* browser may already be closing */
    }
  }
  child.kill('SIGKILL');
  server.close();
}
