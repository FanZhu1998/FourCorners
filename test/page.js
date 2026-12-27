/* page.js: serves this folder and opens the game in a headless browser. drive.js and tools/stills use it. */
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
/* the game gets three.js and its two typefaces from public hosts. Here they come from node_modules, so no network is needed */
const MODULES = path.join(path.dirname(require.resolve('three')), '..', '..');
const fontFiles = name => name.toLowerCase().replace(' ', '-');
const useOwnCopies = async page => {
  await page.route('**/three.min.js', r =>
    r.fulfill({ path: path.join(MODULES, 'three/build/three.min.js'), contentType: 'text/javascript' })
  );
  await page.route(/fonts\.googleapis\.com/, r => {
    const [name, weights] = new URL(r.request().url()).searchParams.get('family').split(':wght@');
    const face = w =>
      `@font-face{font-family:"${name}";font-weight:${w};src:url(https://fonts.gstatic.com/${fontFiles(name)}/${w}) format("woff2")}`;
    return r.fulfill({ contentType: 'text/css', body: weights.split(';').map(face).join('\n') });
  });
  await page.route(/fonts\.gstatic\.com/, r => {
    const [, name, weight] = new URL(r.request().url()).pathname.split('/');
    return r.fulfill({
      path: path.join(MODULES, '@fontsource', name, 'files', `${name}-latin-${weight}-normal.woff2`),
      contentType: 'font/woff2',
      headers: { 'access-control-allow-origin': '*' }
    });
  });
};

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
  /* counts the shaders that are handed to the graphics chip */
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype,
      link = gl.linkProgram;
    window.shaders = 0;
    gl.linkProgram = function (p) {
      window.shaders++;
      return link.call(this, p);
    };
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await useOwnCopies(page);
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
