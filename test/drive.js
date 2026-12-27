/* drive.js: a trip on a phone-sized screen, pressing the game's own buttons. It starts in each state, sits in the driver's
   seat, meets trains, pulls over, saves a postcard, changes cars, then comes back after a reload.
   usage: npm test   (about eight minutes without a graphics card). Pictures of the trip land in test/out. */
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
    await until(() => RT.models.freight && RT.parked.length > 5 && RT.traffic.cars.length === 4);
    await page.waitForTimeout(3000);
    check('the start screen is up and every model has loaded', true);
    /* without a graphics card the game would settle for its plainest picture. Here it has to show everything */
    await get(() => {
      RT.pace.tick = () => {};
      RT.pace.every = 1;
      RT.pace.use(0);
    });
    const shaders = await get(() => window.shaders);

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
        const wet = () =>
          get(() => {
            let most = 0;
            for (let d = 0; d < RT.LOOP; d += 20) most = Math.max(most, RT.wetAt(d));
            return most;
          });
        const mirror = () => get(() => !!RT.mirror.now && RT.mirror.now.name === 'road');
        check('in daylight the road is dry and mirrors nothing', !(await wet()) && !(await mirror()));
        await get(() => (RTgame.save.hold = 22));
        await until(() => RT.light.night > 0.99 && RT.mirror.now && RT.mirror.now.name === 'road');
        await frames(2);
        check('after dark the wet road mirrors the lights', (await wet()) > 0.5);
        await picture('night');
        await get(() => (RTgame.save.hold = null));
        await until(() => RT.light.night < 0.01);
        /* a slow phone gives up one step after the other */
        const steps = await get(() => RT.pace.steps.length);
        for (let k = steps - 1; k >= 0; k--) {
          await page.evaluate(k => RT.pace.use(k), k);
          await frames(2);
        }
        check(`it also runs with fewer dots and less light, in ${steps} steps`, steps > 5);
      }
      await tap('#bMenu');
      await tap('[data-tab=drive]');
      await tap('[data-title]');
      await mode('title');
    }

    await tap('#go');
    await mode('drive');
    await tap('#bSelf');

    /* Does anything appear from one moment to the next? The same view is drawn twice: once with what the game had picked for it a metre earlier, and once with what it picks now */
    let jump = 0;
    for (const d of [900, 4300, 9900, 14900, 21500, 26300]) {
      await page.evaluate(d => {
        RT.placeCar(d, 1);
        RT.camState.snap = true;
      }, d);
      await until(() => !RT.updatePlants(RT.car.d, 0) && !RT.updateGround(RT.car.d, 0));
      await frames(3);
      const share = await get(() => {
        const cam = RTgame.cam,
          gl = document.getElementById('view').getContext('webgl2'),
          w = gl.drawingBufferWidth,
          h = gl.drawingBufferHeight,
          ahead = cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize(),
          from = cam.position.clone(),
          shadows = RT.stepShade;
        const look = () => {
          cam.updateMatrixWorld();
          RT.fx.render(RT.world.scene, cam);
          const a = new Uint8Array(w * h * 4);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a);
          return a;
        };
        let most = 0;
        for (let m = 0; m < 5; m++) {
          cam.position.copy(from).addScaledVector(ahead, m - 1);
          RT.seen(cam);
          look();
          RT.stepShade = () => {};
          cam.position.addScaledVector(ahead, 1);
          const a = look();
          RT.seen(cam);
          const b = look();
          RT.stepShade = shadows;
          let n = 0;
          for (let i = 0; i < a.length; i += 4)
            if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 12) n++;
          most = Math.max(most, (n * 4) / a.length);
        }
        cam.position.copy(from);
        return most;
      });
      jump = Math.max(jump, share);
    }
    check(`nothing pops up while you drive: ${(jump * 100).toFixed(2)} % of the picture at most`, jump < 0.006);

    /* Does the reflection keep up? The clock is told that sixty pictures a second are drawn. Each of them is compared with the same moment drawn once more after a pause, when nothing can be left over from the last one */
    let late = 0;
    for (const [d, hour, name] of [
      [2620, 8.4, 'lake'],
      [11300, 10, 'river'],
      [22300, 22, 'road']
    ]) {
      await page.evaluate(
        ([d, hour]) => {
          RT.placeCar(d, 24.6);
          RT.camState.snap = true;
          RTgame.save.hold = hour;
        },
        [d, hour]
      );
      await until(name => RT.mirror.now && RT.mirror.now.name === name && RT.mirror.now.k === 1, name);
      await until(() => !RT.updatePlants(RT.car.d, 0) && !RT.updateGround(RT.car.d, 0));
      await until(hour => Math.abs(RT.light.hour - hour) < 0.01, hour);
      await frames(2);
      const share = await get(() => {
        const gl = document.getElementById('view').getContext('webgl2'),
          w = gl.drawingBufferWidth,
          h = gl.drawingBufferHeight,
          shadows = RT.stepShade,
          look = () => {
            RTgame.draw();
            const a = new Uint8Array(w * h * 4);
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a);
            return a;
          };
        let t = performance.now(),
          most = 0;
        performance.now = () => t;
        RT.stepShade = () => {};
        for (let i = 0; i < 5; i++) {
          t += 1000 / 60;
          RT.stepCar(1 / 60);
          RT.stepCam(RTgame.cam, 1 / 60, innerWidth / innerHeight);
          const a = look();
          t += 1000;
          const b = look();
          let n = 0;
          for (let i = 0; i < a.length; i += 4)
            if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 8) n++;
          most = Math.max(most, (n * 4) / a.length);
        }
        RT.stepShade = shadows;
        delete performance.now;
        return most;
      });
      late = Math.max(late, share);
    }
    await get(() => (RTgame.save.hold = null));
    check(`reflections stay where they belong: ${(late * 100).toFixed(2)} % of the picture at most`, late < 0.0003);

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
    check('no shader had to be made ready on the way', (await get(() => window.shaders)) === shaders);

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
