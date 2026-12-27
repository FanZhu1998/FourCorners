/* pace.js: plays make-believe phones, from strong to hopeless, against js/pace.js and looks where each of them ends up.
   Nothing is drawn: a phone here is only the time that its page and its graphics chip need for a picture.
   usage: node test/pace.js   (two seconds) */
'use strict';
const fs = require('fs');
const path = require('path');
const code = fs.readFileSync(path.join(__dirname, '../js/pace.js'), 'utf8');
let failed = 0;

/* chip: how strong it is, 1 for a good phone of 2021, more is slower; page: ms of the page's own work; hz: turns of the screen, may change with time;
   load: how much there is to draw as time goes by; asleep: how much slower everything is at first; saved: what an earlier visit left */
const play = async (
  name,
  { dpr = 3, w = 390, h = 844, hz = () => 60, chip = 1, page = 4, load = () => 1, asleep = 1, saved, secs = 180 },
  want
) => {
  let t = 0,
    seed = 7,
    ready = 0,
    turns = [];
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    sorry = {};
  for (const k of ['performance', 'window', 'document', 'requestAnimationFrame', 'setTimeout', 'RT'])
    sorry[k] = global[k];
  global.performance = { now: () => t };
  global.window = { devicePixelRatio: dpr };
  global.document = { hidden: false };
  global.requestAnimationFrame = f => turns.push(f);
  global.setTimeout = () => 0;
  global.RT = {
    T: { Group: class {} },
    clamp: (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
    fx: { level: 3, top: 3, set: l => (global.RT.fx.level = l) },
    setShadows() {}
  };
  (0, eval)(code);
  const P = global.RT.pace,
    turn = () => 1000 / hz(t / 1000),
    cost = () => {
      const s = P.steps[P.at],
        area = (w * h) / 330e3;
      return (
        chip * load(t / 1000) * (1 + [0.1, 0.3, 0.8, 1.2][s.fx] + 2 * s.dots * s.dots * area * (0.9 + 0.1 * s.lawn))
      );
    };
  const gl = {
    readPixels() {
      t = Math.max(t, ready);
    }
  };
  P.start({ getContext: () => gl }, w, h, { saved });
  const idle = P.listen();
  for (let i = 0; i < 12; i++) {
    t += turn();
    turns.splice(0).forEach(f => f(t));
  }
  await idle;
  P.gauge(() => (t += (page + cost()) * asleep));

  /* The screen turns. The page draws when it is asked, unless it is busy or two pictures are waiting for the chip already */
  let at = Math.ceil(t / turn()) * turn(),
    free = 0,
    last = at,
    pictures = 0,
    late = 0,
    changes = 0,
    step = P.at,
    waiting = [];
  const end = t + secs * 1000,
    calm = t + secs * 500; /* the first half may be used to find the right step */
  while (at < end) {
    t = at += turn();
    waiting = waiting.filter(x => x > t);
    if (waiting.length > 1 || free > t || !P.turn()) continue;
    const ms = t - last;
    last = t;
    t += page * (0.85 + 0.3 * random());
    ready = Math.max(t, ready) + cost() * (0.96 + 0.08 * random());
    waiting.push(ready);
    if (at > calm) {
      pictures++;
      if (ms > P.rest * 1.5) late++;
      if (P.at !== step) changes++;
    }
    step = P.at;
    P.tick(ms);
    free = t;
  }
  const s = P.steps[P.at],
    got = { fps: (pictures * 1000) / (end - calm), late: late / pictures, dots: s.dots, fx: s.fx, changes },
    ok = want(got);
  if (!ok) failed++;
  console.log(
    `${ok ? 'ok      ' : 'FAILED  '} ${name}: ${got.fps.toFixed(0)} pictures a second, ${(got.late * 100).toFixed(1)} % late, ${s.dots.toFixed(2)} dots, level ${s.fx}`
  );
  Object.assign(global, sorry);
};

(async () => {
  const even = fps => g => g.fps > fps - 1.5 && g.late < 0.02 && g.changes < 4;
  await play('a strong phone gets the best picture', { chip: 0.5 }, g => even(60)(g) && g.dots > 2 && g.fx === 3);
  await play('a good phone', {}, g => even(60)(g) && g.dots > 1.8);
  await play('a middling phone', { chip: 1.6 }, g => even(60)(g) && g.dots > 1.3);
  await play('a weak phone', { chip: 3.2 }, g => even(60)(g) && g.dots > 1);
  await play('a very weak phone draws thirty even pictures instead', { chip: 6, page: 9 }, even(30));
  await play('a hopeless phone at least gets the plainest', { chip: 18, page: 30 }, g => g.dots < 0.7 && g.fx === 0);
  await play('a phone that saves power', { hz: () => 30 }, g => even(30)(g) && g.dots > 2);
  await play('one that starts to after a minute', { hz: s => (s > 60 ? 30 : 60) }, g => even(30)(g) && g.dots > 1.8);
  await play('a page held at thirty until the first tap', { hz: s => (s < 4 ? 30 : 60) }, even(60));
  await play('a phone that gets warm', { load: s => 1 + 0.9 * Math.min(1, s / 120) }, even(60));
  await play('a screen with 120 turns a second', { hz: () => 120 }, even(60));
  await play('a screen with 90 turns', { hz: () => 90 }, even(90));
  await play('forests and deserts by turns', { secs: 600, load: s => 1 + 0.45 * Math.sin(s / 40) }, even(60));
  await play('a phone that has just woken up', { asleep: 3 }, g => even(60)(g) && g.dots > 1.8);
  await play(
    'the same phone on the next visit',
    { asleep: 3, saved: { at: 0, dpr: 3 } },
    g => even(60)(g) && g.dots > 1.8
  );
  await play('a tablet', { dpr: 2, w: 820, h: 1180, chip: 0.5 }, g => even(60)(g) && g.dots > 1.6);
  await play('a laptop', { dpr: 2, w: 1440, h: 900, chip: 0.3 }, g => even(60)(g) && g.dots > 1.5);
  console.log(failed ? `${failed} failed` : 'All good');
  process.exit(failed ? 1 : 0);
})();
