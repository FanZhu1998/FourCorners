/* share.js: takes the picture that a message or a post shows when someone shares the link. It is the Arizona start scene with a train
   passing and the game's name in the sky. pack.py then packs it.
   usage: node tools/stills/share.js && python3 tools/stills/pack.py */
'use strict';
const fs = require('fs');
const path = require('path');
const { open } = require('../../test/page.js');
const OUT = path.join(__dirname, '..', 'out', 'stills');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { page, close } = await open({ width: 1200, height: 630, dpr: 2 });
  await page.waitForFunction(() => window.RTgame && RTgame.mode === 'title' && RT.models.liner, null, {
    timeout: 180000,
    polling: 200
  });

  /* the scene: the start screen's own view of Monument Valley, with a train that has just passed the car */
  await page.evaluate(async () => {
    RT.pace.finest();
    START.go(2, true);
    await new Promise(r => setTimeout(r, 50));
    await RTgame.goState(2);
    const step = RT.stepTrains;
    const camera = await new Promise(found => {
      RT.stepTrains = (dt, car, cam) => found(cam);
    });
    const car = { d: RT.car.d, v: 0, parked: false };
    const run = seconds => {
      for (let t = 0; t < seconds; t += 0.03) {
        RT.trains.plan = 'posed'; // keeps the timetable from sending trains of its own
        step(0.03, car, camera, RT.light.night);
      }
    };
    run(0.03);
    RT.clearTrains();
    const train = RT.sendTrain(1, 66, 'liner');
    train.s -= train.v * 1.5;
    run(1.5);
    RTgame.draw();
    const still = new Image();
    still.src = document.getElementById('view').toDataURL('image/png');
    await still.decode();
    still.id = 'still';
    document.body.append(still);
  });

  /* the lettering is the start screen's own, only larger */
  await page.evaluate(async () => {
    const mark = document.querySelector('.mark').cloneNode(true);
    mark.id = 'big';
    document.body.append(mark);
    const style = document.createElement('style');
    style.textContent = `
      body > :not(#still):not(#big) { display: none !important; }
      #still { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 90; }
      #big {
        position: fixed; inset: 0 0 auto; z-index: 91; justify-content: center; gap: 26px; padding: 46px 0 150px;
        font-size: 124px; letter-spacing: -0.022em; color: #fffaf0; text-shadow: 0 3px 5px #2a123a55, 0 8px 60px #2a123a99;
        background: linear-gradient(#3a256080, #3a256000);
      }
      #big svg { width: 104px; height: 104px; filter: drop-shadow(0 4px 22px #2a123a88); }`;
    document.head.append(style);
    await document.fonts.ready;
  });
  await page.screenshot({ path: path.join(OUT, 'share.png') });
  console.log('share');
  await close();
})();
