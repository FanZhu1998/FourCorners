/* take.js: takes the six pictures that the start screen shows while the road loads, from the real game. pack.py then packs them.
   usage: node tools/stills/take.js && python3 tools/stills/pack.py */
'use strict';
const fs = require('fs');
const path = require('path');
const { open } = require('../../test/page.js');
const OUT = path.join(__dirname, '..', 'out', 'stills');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [width, height, suffix] of [
    [540, 1170, ''],
    [960, 540, '-w']
  ]) {
    const { page, close } = await open({ width, height, dpr: 2 });
    await page.waitForFunction(() => window.RTgame && RTgame.mode === 'title', null, { timeout: 180000, polling: 200 });
    await page.evaluate(() => RT.pace.finest());
    for (const [i, name] of ['co', 'ut', 'az'].entries()) {
      const png = await page.evaluate(async i => {
        START.go(i, true);
        await new Promise(r => setTimeout(r, 50));
        await RTgame.goState(i);
        RTgame.draw();
        return document.getElementById('view').toDataURL('image/png');
      }, i);
      fs.writeFileSync(path.join(OUT, name + suffix + '.png'), Buffer.from(png.split(',')[1], 'base64'));
      console.log(name + suffix);
    }
    await close();
  }
})();
