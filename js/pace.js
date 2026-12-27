'use strict';
/* pace.js: keeps the picture moving evenly. Phones differ a lot in how much they can draw, and every one of them slows down when it gets warm. So the game watches how long its frames really take
   and settles on as many dots and effects as fit between two turns of the screen. The world is drawn at that size, then blown up and sharpened (fx.js).
   Also here: everything the graphics chip has to unpack or translate gets its first turn before you see the first moving picture, instead of in the middle of the drive. */
(() => {
  const { T, clamp } = RT;
  const now = () => performance.now();
  const P = (RT.pace = {
    rest: 1000 / 60 /* ms from one picture to the next when nothing is late */,
    every: 1 /* on a fast screen only every second turn gets a new picture: sixty a second look smooth, and the phone stays cool */,
    steps: [],
    at: 0,
    dots: 1 /* dots across each point of the page, in the world picture */,
    room: 2.2 /* ms of each frame for building the country ahead */
  });

  /* ---------- the steps ---------- */
  /* From the best picture to the plainest. Dots go first, as far as nobody misses them, and the effects last, because a picture without mist and light in the air looks like another place.
     dots as above, 2.2 at most: finer than that nobody can tell on a phone, but it gets hot; fx is the level in fx.js; lawn how far the grass reaches; shade the size of the shadow picture */
  const make = (area, dpr) => {
    const L = [];
    let dots = Math.min(dpr, 2.2, Math.sqrt(4.2e6 / area)),
      fx = 3,
      lawn = 1,
      shade = 1536;
    const add = () => L.push({ dots, fx, lawn, shade }),
      /* k: the same for screens with few dots of their own */
      thin = (to, k) => {
        to = Math.min(to, dpr * k);
        while (dots > to * 1.04) {
          dots = Math.max(dots * 0.87, to);
          add();
        }
      };
    add();
    thin(1.9, 1);
    fx = 2;
    add();
    thin(1.44, 0.92);
    lawn = 0.8;
    shade = 1024;
    add();
    thin(1.25, 0.84);
    lawn = 0.65;
    add();
    thin(1.09, 0.78);
    P.floor = L.length - 1; /* below this, thirty even pictures a second are nicer than sixty plain ones */
    thin(0.95, 0.74);
    fx = 1;
    add();
    thin(0.8, 0.7);
    fx = 0;
    thin(0.65, 0.65);
    return L;
  };
  /* roughly how much work a step is, compared to others */
  const work = s =>
    0.22 + [0.02, 0.06, 0.16, 0.24][s.fx] + 0.4 * s.dots * s.dots * (area / 330e3) * (0.9 + 0.1 * s.lawn);

  let R,
    before = null /* where the last visit on this screen ended */,
    area = 1,
    dpr = 1,
    apply = () => {},
    keep = () => {};
  /* size: called whenever the number of dots changes; saved: where the last visit ended; store: called with something to keep for the next one */
  P.start = (r, w, h, { size, saved, store } = {}) => {
    R = r;
    area = Math.max(1, w * h);
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    apply = size || apply;
    keep = store || keep;
    P.steps = make(area, dpr);
    let i = P.steps.findIndex(s => s.dots * s.dots * area <= 2e6);
    if (saved && saved.dpr === dpr) {
      before = saved;
      i = clamp(Math.round(saved.at) || 0, 0, P.steps.length - 1);
    }
    P.use(i < 0 ? 0 : i);
    put();
  };
  /* the window has another size now */
  P.fits = (w, h) => {
    const a = Math.max(1, w * h);
    if (!R || Math.abs(a / area - 1) < 0.15) return;
    area = a;
    P.steps = make(area, dpr);
    P.use(P.at);
    put(true);
  };
  /* takes another step, from the next picture on */
  P.use = i => {
    P.at = clamp(i, 0, P.steps.length - 1);
    seen.length = 0;
    late = 0.02;
    wait = 5;
    due = true;
  };
  /* That happens just before the picture is drawn. Right after it would be too early: a canvas that changes its size goes blank */
  let due = false;
  const put = still => {
    const s = P.steps[P.at];
    due = false;
    if (RT.fx.level !== Math.min(s.fx, RT.fx.top)) RT.fx.set(s.fx);
    RT.detail = s.lawn;
    RT.setShadows(s.shade);
    P.dots = s.dots;
    /* the screen itself never gets more than about twice as many dots as were drawn */
    P.screen = Math.min(dpr, s.dots * 1.4);
    RT.fx.k = P.dots / P.screen;
    if (!still) apply();
  };

  /* ---------- how long frames take ---------- */
  /* the best step that takes no more than share of the work of the one in use */
  const within = share => {
    const most = work(P.steps[P.at]) * share;
    for (let i = 0; i < P.steps.length; i++) if (work(P.steps[i]) <= most) return i;
    return P.steps.length - 1;
  };
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length,
    up = (a, b) => a - b;
  /* Before the first moving picture. How often does this screen want a new one while nothing is drawn? A phone that saves power asks for thirty a second instead of sixty */
  P.listen = async (n = 9) => {
    const L = [];
    let last = 0;
    await new Promise(ok => {
      const turn = t => {
        if (last) L.push(t - last);
        last = t;
        L.length < n ? requestAnimationFrame(turn) : ok();
      };
      requestAnimationFrame(turn);
      setTimeout(ok, 700);
    });
    if (L.length < 5 || document.hidden) return;
    turns(mean(L.sort(up).slice(1, -2)));
  };
  const turns = ms => {
    ms = clamp(ms, 4, 40);
    P.every = Math.max(1, Math.floor(16.7 / ms + 0.25));
    P.rest = ms * P.every;
  };
  /* waits until the picture is really finished, by asking for the colour of one of its dots */
  const px = new Uint8Array(4),
    finished = () => {
      const gl = R.getContext();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return now();
    };
  /* And how long does one picture take? */
  P.gauge = draw => {
    const L = [],
      t0 = now();
    while (L.length < 9 && (L.length < 2 || now() - t0 < 240)) {
      const t = now();
      draw();
      L.push(finished() - t);
    }
    /* the first ones wake the chip up */
    const ms = mean(L.sort(up).slice(0, Math.ceil(L.length / 2))),
      find = () => within((0.82 * P.rest) / ms);
    if (before) {
      /* the last visit knew this phone better than one look can */
      if (before.half && P.rest < 20) half();
      P.use(clamp(find(), P.at - 3, P.at + 3));
    } else {
      if (find() > P.floor && P.rest < 20) half();
      P.use(find());
    }
    put();
    return ms;
  };

  /* only every second turn from now on; and back */
  let halved = false,
    retry = 0; /* when it may try sixty again */
  const half = () => {
    halved = true;
    P.every *= 2;
    P.rest *= 2;
  };
  const whole = () => {
    halved = false;
    P.every /= 2;
    P.rest /= 2;
  };

  let seen = [] /* the last frames, in ms */,
    count = 0,
    wait = 0 /* frames that do not count, just after a change */,
    test = null /* the last change, until it has proved itself */,
    calm = 0 /* ms of smooth driving */,
    away = false,
    late = 0 /* the share of frames that came too late, over the last hundred or so */,
    best = 0 /* no finer step than this one for now */,
    until = 0,
    falls = 0,
    skip = 0,
    began = 0 /* when the work on this picture began */,
    ask = false /* to look how long this picture takes */,
    look = 0; /* when it may do so again */
  /* on a fast screen: is this turn one of those that get a picture? idle: none will be drawn anyway */
  P.turn = idle => {
    began = now();
    if ((skip = (skip + 1) % P.every)) return false;
    if (due && !idle) put();
    return true;
  };
  /* the time the world moves on by. Screens show pictures at even beats, so small errors of the clock are left out, or the road would tremble */
  P.beat = ms => {
    const n = Math.round(ms / P.rest);
    return n > 0 && n < 4 && Math.abs(ms - n * P.rest) < 3 ? n * P.rest : ms;
  };
  const settled = () => keep({ at: P.at, dpr, half: halved });
  /* after every picture, with the time since the one before */
  P.tick = ms => {
    P.room = clamp(ms * 0.14, 1.6, 6);
    /* one very long gap: you were in another app. Two in a row: it really is that slow */
    const gap = ms > 250;
    if (gap && !away) {
      away = true;
      wait = Math.max(wait, 2);
      return;
    }
    away = gap;
    ms = Math.min(ms, 250);
    if (ask) {
      /* This costs one frame a little extra, and saves trying out what cannot work. Some room is left for busier places, and so that the phone stays cool */
      ask = false;
      calm = 0;
      wait = 2;
      const page = now() - began,
        t = finished(),
        chip = t - began - page,
        fits = (i, rest, share = 0.8) => {
          const c = (chip * work(P.steps[i])) / work(P.steps[P.at]);
          return c < share * rest && page + c < 1.1 * rest;
        },
        plain = Math.min(P.floor, Math.max(P.at, within(0.55)));
      if (halved && t > retry && fits(plain, P.rest / 2, 0.88)) {
        /* sixty a second after all, at half the work: the first look at a phone that has just woken up is often too gloomy */
        test = { from: P.at, full: true };
        whole();
        P.use(plain);
      } else if (P.at > 0 && (P.at > best || t > until) && fits(P.at - 1, P.rest)) {
        test = { from: P.at };
        P.use(P.at - 1);
      } else look = t + 45e3;
      return;
    }
    if (wait-- > 0) return;
    seen.push(ms);
    if (seen.length > 40) seen.shift();
    const slow = ms > P.rest * 1.5;
    calm = slow ? Math.max(0, calm - 900) : calm + ms;
    late += (slow - late) * 0.012;
    if (seen.length < 24 || ++count % 6) return;
    const w = seen.slice(-24).sort(up),
      m = mean(w.slice(0, 22)) /* a hiccup or two are not the fault of the picture */,
      even = w[20] - w[3] < 3,
      t = now();
    /* the screen turns faster than it seemed */
    if (w[18] < P.rest * 0.8) return void (turns(m / P.every), (seen.length = 0));
    /* a finer step has to prove that it fits; and one that was fine may turn out just a little too much */
    if (m < P.rest * (test && !test.down ? 1.05 : 1.13) && late < 0.07) {
      if (test && (test.down || seen.length >= 40)) {
        test = null;
        settled();
      }
      /* smooth for a while, and a finer step may be tried again: then see how much time there is to spare */
      const finer = P.at > 0 && (P.at > best || t > until);
      if (!test && calm > 5000 && t > look && (finer || (halved && t > retry))) ask = true;
      return;
    }
    calm = 0;
    if (test && !test.down) {
      /* that was too much */
      const { from, full } = test;
      test = null;
      if (full) {
        half();
        retry = t + 300e3;
      } else {
        best = from;
        until = t + 90e3 * 2 ** Math.min(4, falls++);
      }
      return P.use(from);
    }
    if (test && even && m < 45 * P.every && m > test.m * 0.94) {
      /* less work and not a bit faster: it is the phone that holds back, to save power. Then the better picture costs nothing */
      const back = test.from;
      test = null;
      halved = false;
      turns(m / P.every);
      P.use(back);
      return settled();
    }
    if (P.at >= P.floor && P.rest < 20 && m > P.rest * 1.26) {
      /* too much for sixty even at a plain picture: thirty a second then, all of them on time */
      half();
      test = null;
      return P.use(Math.max(within((0.8 * P.rest) / m), 1));
    }
    if (P.at === P.steps.length - 1) {
      /* not even thirty: then every turn counts */
      if (halved) {
        halved = false;
        P.every /= 2;
      }
      return;
    }
    best = Math.max(best, P.at + 1);
    until = t + 90e3;
    test = { from: P.at, down: true, m };
    P.use(clamp(within((0.92 * P.rest) / m), P.at + 1, P.at + 4));
    settled();
  };

  /* the best picture there is, however long it takes: for the ones that are kept (tools/stills) */
  P.finest = () => {
    P.steps = [{ dots: dpr, fx: 3, lawn: 1, shade: 1536 }];
    P.floor = 0;
    P.every = 1;
    P.tick = P.gauge = () => {};
    P.use(0);
    put();
  };

  /* ---------- ready before it is needed ---------- */
  /* Translating a shader for the chip, or unpacking a picture, takes longer than a whole frame, and it happens when something is drawn for the first time. So one of each kind is drawn once, a single dot, while nobody looks */
  const had = new Set(),
    stage = new T.Group();
  const kin = (o, m) =>
    [
      m.uuid,
      o.isInstancedMesh ? 'many' : o.type,
      !!o.instanceColor,
      Object.keys(o.geometry ? o.geometry.attributes : {}).sort()
    ].join();
  /* one stand-in for every kind of thing under root that has not had its turn */
  const queue = root => {
    const L = [];
    root.traverse(o => {
      const m = o.material;
      if (!m || Array.isArray(m) || (o.isSprite && !m.map)) return;
      const k = kin(o, m);
      if (had.has(k) || (o.isInstancedMesh && !o.instanceMatrix.count)) return;
      had.add(k);
      const g = o.geometry,
        q = o.isInstancedMesh ? new T.InstancedMesh(g, m, 0) : o.isSprite ? new T.Sprite(m) : new o.constructor(g, m);
      if (o.isInstancedMesh) {
        q.instanceMatrix = o.instanceMatrix;
        q.instanceColor = o.instanceColor;
        q.count = 1;
      }
      q.frustumCulled = false;
      L.push(q);
    });
    return L;
  };
  /* draws the stand-ins in the light of world, into the picture to */
  const once = (L, world, cam, to) => {
    if (!L.length) return;
    const hid = world.children.filter(o => o.visible && !o.isLight),
      some = [],
      auto = R.autoClear,
      old = R.getRenderTarget(),
      cut = to && [to.scissorTest, to.scissor.clone()];
    for (const o of hid) o.visible = false;
    for (const q of L) {
      stage.add(q);
      const g = q.geometry;
      if (g && g.isInstancedBufferGeometry && !(g.instanceCount > 0 && g.instanceCount < 9)) {
        some.push([g, g.instanceCount]);
        g.instanceCount = 1;
      }
    }
    world.add(stage);
    stage.updateMatrixWorld(true);
    if (to) {
      to.scissorTest = true;
      to.scissor.set(0, 0, 1, 1);
    }
    R.autoClear = false;
    R.setRenderTarget(to || null);
    R.render(world, cam);
    R.autoClear = auto;
    R.setRenderTarget(old);
    if (to) {
      to.scissorTest = cut[0];
      to.scissor.copy(cut[1]);
    }
    for (const [g, n] of some) g.instanceCount = n;
    stage.removeFromParent();
    stage.clear();
    for (const o of hid) o.visible = true;
  };
  const translated = L =>
    L.every(q => {
      const p = R.properties.get(q.material).currentProgram;
      return !p || p.isReady();
    });
  const pause = ms => new Promise(ok => setTimeout(ok, ms));
  /* The chip translates several shaders at a time while the page goes on, so all of them are handed over first. bar: called with 0 to 1 as it goes along */
  let first = true;
  P.ready = async (root, world, cam, bar = () => {}) => {
    const L = queue(root).concat(queue(RT.samples));
    if (!L.length) return;
    for (const q of L) stage.add(q);
    R.compile(stage, cam, world);
    stage.clear();
    const t0 = now();
    for (let i = 0; !translated(L) && now() - t0 < 9000; i++) {
      bar(1 - Math.exp((t0 - now()) / 1500));
      await pause(16);
    }
    /* a few at a time, so that the page stays awake */
    for (let i = 0; i < L.length; i += 6) {
      once(L.slice(i, i + 6), world, cam, RT.fx.ready(first));
      first = false;
      await pause(0);
    }
    bar(1);
  };
  /* the same for things that throw shadows: they are drawn into a picture of their own */
  P.readyShade = cam => {
    const { still, moving } = RT.shadows;
    for (const s of [still, ...moving]) once(queue(s), s, cam, RT.shadows.sheet());
  };
})();
