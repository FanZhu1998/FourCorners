/* drive.js: a trip on a phone-sized screen, pressing the game's own buttons. It starts in each state, sits in the driver's
   seat, meets trains, pulls over, saves a postcard, changes cars, then comes back after a reload.
   usage: npm test   (about six minutes without a graphics card). Pictures of the trip land in test/out. */
'use strict';
const fs = require('fs');
const path = require('path');
const { open } = require('./page.js');
const OUT = path.join(__dirname, 'out');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { page, errors, close } = await open();
  let failed = 0;
  const check = (what, ok) => {
    if (!ok) failed++;
    console.log(ok ? 'ok      ' : 'FAILED  ', what);
  };
  const tap = where =>
    page.evaluate(q => {
      const e = document.querySelector(q);
      if (!e) throw new Error('There is no ' + q);
      e.click();
    }, where);
  const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 180000, polling: 150 });
  const mode = m => until(m => window.RTgame && RTgame.mode === m, m);
  const get = fn => page.evaluate(fn);
  const picture = name => page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 85 });
  /* let the game draw for a moment, or drive some seconds without drawing */
  const frames = async n => {
    const t = await get(() => RT.U.uTime.value);
    await until(([t, n]) => RT.U.uTime.value > t + n * 0.045, [t, n]);
  };
  const drive = seconds =>
    page.evaluate(s => {
      for (let i = 0; i < s * 60; i++) RT.stepCar(1 / 60);
    }, seconds);

  try {
    await mode('title');
    await until(() => RT.models.freight);
    check('the start screen is up and every model has loaded', true);

    for (const [i, state] of ['Colorado', 'Utah', 'Arizona'].entries()) {
      await page.evaluate(i => document.querySelectorAll('.states button')[i].click(), i);
      await until(i => RTgame.mode === 'title' && START.built === i, i);
      await tap('#go');
      await mode('drive');
      await tap('#bSelf');
      await drive(8);
      await frames(3);
      const v = await get(() => RT.car.v);
      check(`${state}: the car drives itself, ${Math.round(v * 2.237)} mph after 8 seconds`, v > 5);
      await picture('start-' + state.toLowerCase());
      if (i === 0) {
        check('the wet road mirrors the valley', await get(() => RT.mirror.now && RT.mirror.now.name === 'road'));
        /* a slow phone gives up one step of light after the other */
        for (const level of [2, 1, 0, 3]) {
          await page.evaluate(l => RT.fx.set(l), level);
          await frames(2);
        }
        check('it also runs with less light', await get(() => RT.fx.level === 3 || !RT.fx.hdr));
      }
      await tap('#bMenu');
      await tap('[data-tab=drive]');
      await tap('[data-title]');
      await mode('title');
    }

    await tap('#go');
    await mode('drive');
    await tap('#bEyes');
    await until(() => RT.car.view === 1 && RT.seatReady());
    await frames(8);
    check("the button moves you into the driver's seat", await get(() => RT.car.view === 1));
    await picture('first-person');

    for (const [i, line] of ['Colorado', 'Utah', 'Arizona', 'the desert at night'].entries()) {
      await page.evaluate(i => {
        RT.placeCar((RT.LINES[i].d0 + RT.LINES[i].d1) / 2, 24);
        RT.camState.snap = true;
        RT.clearTrains();
      }, i);
      await frames(3);
      for (const way of [1, -1]) {
        await page.evaluate(
          ([i, way]) => {
            RT.clearTrains();
            RT.sendTrain(way, 90, RT.LINES[i].kinds[0]);
          },
          [i, way]
        );
        await frames(6);
        const t = await get(() => RT.trains.list.map(t => [t.kind, t.dir])[0]);
        check(
          `${line}: a ${t && t[0]} train ${way > 0 ? 'goes along with you' : 'comes towards you'}`,
          t && t[1] === way
        );
      }
      await picture('train-' + (i + 1));
    }

    await tap('#bMenu');
    await tap('[data-tab=drive]');
    await tap('[data-train="0"]');
    check('"Empty tracks" sends the trains away', await get(() => !RT.trains.on && !RT.trains.list.length));
    await tap('[data-train="1"]');

    await tap('[data-tab=route]');
    await tap('[data-stop=mittens]');
    await mode('drive');
    await frames(3);
    await tap('#pull');
    for (let i = 0; i < 12 && (await get(() => RTgame.mode)) === 'drive'; i++) {
      await drive(4);
      await frames(1);
    }
    await mode('vista');
    await frames(4);
    check('the car pulls over at Monument Valley', true);
    await tap('#shut');
    await until(() => !document.getElementById('card').classList.contains('off'));
    await page.waitForTimeout(800);
    const [file] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), tap('#cSave')]);
    const saved = path.join(OUT, file.suggestedFilename());
    await file.saveAs(saved);
    const size = fs.statSync(saved).size;
    check(`the postcard is saved: ${path.basename(saved)}, ${Math.round(size / 1024)} KB`, size > 20000);
    await tap('#cGo');
    await mode('drive');

    await tap('#bMenu');
    await tap('[data-tab=drive]');
    await tap('[data-garage]');
    await tap('[data-car=camper]');
    await until(() => RT.car.type === 'camper');
    await tap('#gGo');
    await mode('drive');
    check('the car changes to the camper', await get(() => RT.car.type === 'camper'));

    await page.waitForTimeout(1500);
    await page.reload();
    await mode('title');
    const kept = await get(() => document.getElementById('tCount').textContent + ', ' + RT.car.type);
    check(`after a reload it remembers: ${kept}`, /1/.test(kept) && /camper/.test(kept));
  } catch (e) {
    check(e.message.split('\n')[0], false);
    await picture('failed').catch(() => {});
  }
  check('nothing went wrong on the page' + (errors.length ? ': ' + errors.join(' | ') : ''), !errors.length);
  await close();
  console.log(failed ? `${failed} failed` : 'All good');
  process.exit(failed ? 1 : 0);
})();
