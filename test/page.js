/* page.js: serves this folder and opens the game in a headless browser. drive.js and tools/stills/take.js use it. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.webp': 'image/webp'
};
/* the game gets three.js from a public library host. Here it comes from node_modules, so the test needs no network */
const THREE_JS = path.join(path.dirname(require.resolve('three')), 'three.min.js');

const serve = () =>
  new Promise(ready => {
    const server = http.createServer((req, res) => {
      const name = decodeURIComponent(req.url.split('?')[0]);
      const file = path.join(ROOT, name === '/' ? 'index.html' : name);
      fs.readFile(file, (err, data) => {
        res.writeHead(err ? 404 : 200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => ready(server));
  });

/* opens the start screen. errors collects everything the page complains about */
exports.open = async ({ width = 390, height = 844, dpr = 1 } = {}) => {
  const server = await serve();
  const browser = await chromium.launch({
    /* draws without a graphics card, which works everywhere but is slow */
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  });
  const touch = width < 600;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    hasTouch: touch,
    isMobile: touch,
    acceptDownloads: true
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await page.route('**/three.min.js', r => r.fulfill({ path: THREE_JS, contentType: 'text/javascript' }));
  const url = `http://127.0.0.1:${server.address().port}/`;
  await page.goto(url);
  return {
    page,
    errors,
    close: async () => {
      await browser.close();
      server.close();
    }
  };
};
