'use strict';
/* start.js: the start screen. Three landscapes side by side, one for each state: swipe, tap a name or use the arrow keys. It works before anything else has
   loaded, on still pictures taken from the game. Once a place has been built for real, the live picture shows through and the scene starts to move. */
(() => {
  const $ = id => document.getElementById(id),
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
    calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const STATES = [
    {
      name: 'Colorado',
      pic: 'co',
      shield: 'us',
      road: '550',
      line: 'Gold aspens and high passes',
      spot: {
        d: 1017,
        back: 17,
        u: 0.6,
        up: 3.4,
        yaw: 8,
        pitch: 5,
        fov: 54,
        hour: 8.2,
        t: 10,
        wide: { yaw: -8, pitch: 3, fov: 42 }
      }
    },
    {
      name: 'Utah',
      pic: 'ut',
      shield: 'ut',
      road: '128',
      line: 'Red walls along the Colorado River',
      spot: {
        d: 9449,
        back: 19,
        u: -0.5,
        up: 3.4,
        yaw: 0.5,
        pitch: 0.5,
        fov: 58,
        hour: 15.4,
        t: 10,
        wide: { yaw: -7, pitch: 4, fov: 46 }
      }
    },
    {
      name: 'Arizona',
      pic: 'az',
      shield: 'us',
      road: '163',
      line: 'Monument Valley at sunset',
      spot: {
        d: 20957,
        back: 17,
        u: -0.6,
        up: 3,
        yaw: 10,
        pitch: 4.5,
        fov: 56,
        hour: 18.45,
        t: 900,
        wide: { yaw: -3, pitch: 3.5, fov: 42 }
      }
    }
  ];
  /* the stills are this wide for their height. A screen of another shape crops them, and the live camera crops the same way */
  const TALL = 1080 / 2340,
    WIDE = 1920 / 1080;
  const shield = (s, road) =>
    s === 'us'
      ? `<svg class="shield" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="7" fill="#111"/><path fill="#fff" d="M24 5.500c-3.500 2.600-8.500 2.300-12-.7L5.500 10.500C9 16 3 21 4.300 28.500 5.700 37.500 17 38 24 43.500c7-5.500 18.300-6 19.700-15C45 21 39 16 42.500 10.500L36 4.800c-3.500 3-8.500 3.300-12 .7z"/><text x="24" y="31" text-anchor="middle" font-family="Overpass,Arial,sans-serif" font-weight="800" font-size="17" fill="#111">${road}</text></svg>`
      : `<svg class="shield" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="7" fill="#111"/><rect x="4" y="4" width="40" height="40" rx="11" fill="#fff"/><text x="24" y="16" text-anchor="middle" font-family="Overpass,Arial,sans-serif" font-weight="700" font-size="9.500" fill="#111">Utah</text><text x="24" y="37" text-anchor="middle" font-family="Overpass,Arial,sans-serif" font-weight="800" font-size="22" fill="#111">${road}</text></svg>`;

  const view = $('view'),
    root = $('title'),
    scenes = [...document.querySelectorAll('.scene')],
    names = [...document.querySelectorAll('.name')],
    tabs = [...document.querySelectorAll('.states button')],
    goB = $('go');
  /* i: the state in view. built: the state the game has built for real, or -1 while it is still working. live: the state whose still has been taken away */
  const S = (window.START = {
    i: 0,
    STATES,
    shield,
    TALL,
    WIDE,
    live: -1,
    built: -1,
    up: 0,
    on: true,
    calm,
    pick: () => {},
    press: () => {},
    kept: null
  });
  let pos = 0,
    vel = 0,
    to = 0,
    raf = 0,
    hold = null,
    lastT = 0,
    waiting = null,
    fading = 0;

  /* ---------- the pictures ---------- */
  const src = (i, tall) => `img/${STATES[i].pic}${tall ? '' : '-w'}.webp`;
  let shape = null;
  const load = i => {
    const e = scenes[i],
      u = src(i, shape);
    if (e.dataset.u === u) return Promise.resolve();
    return new Promise(ok => {
      const im = new Image();
      im.onload = () => {
        (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => {
          e.dataset.u = u;
          e.style.backgroundImage = `url(${u})`;
          e.classList.add('got');
          ok();
        });
      };
      im.onerror = ok;
      im.src = u;
    });
  };
  /* screens differ in shape, so line the picture up with the buttons: the car should stand just above them. up: how far the picture's bottom edge is above the screen's */
  const aim = () => {
    const w = innerWidth,
      h = innerHeight,
      t = w / h < 0.95,
      full = Math.max(h, w / (t ? TALL : WIDE));
    S.up = t ? clamp(root.querySelector('.foot').offsetHeight + 24 - full * 0.243, h - full, 62) : 0;
    document.documentElement.style.setProperty('--up', S.up + 'px');
    return t;
  };
  const reshape = () => {
    const t = aim();
    if (t === shape) return;
    shape = t;
    load(S.i).then(() => {
      for (let k = 0; k < 3; k++) if (k !== S.i) load(k);
    });
  };

  /* the live picture stands in for the still of the place it shows */
  const lay = () => {
    const p = clamp(pos, 0, 2),
      a = Math.min(1, Math.floor(p)),
      f = p - a;
    for (let i = 0; i < 3; i++) {
      const under = i === a,
        over = i === a + 1,
        e = i === S.live ? view : scenes[i],
        seen = (under && f < 0.999) || (over && f > 0.001);
      if (i !== S.live) scenes[i].style.display = seen ? '' : 'none';
      let tr = '',
        cl = '',
        z = '';
      if (calm) {
        if (over) {
          e.style.opacity = f < 0.001 ? '' : f;
          z = 2;
        }
      } else if (under && f > 0.001) tr = `translate3d(${-f * 13}%,0,0)`;
      else if (over && f > 0.001 && f < 0.999) {
        tr = `translate3d(${(1 - f) * 15}%,0,0)`;
        cl = `inset(0 0 0 ${(1 - f) * 100 - (1 - f) * 15}%)`;
        z = 2;
      } else if (over) z = 2;
      if ((i !== S.live && seen) || i === S.live) {
        e.style.transform = tr;
        e.style.clipPath = cl;
        e.style.zIndex = z;
      }
    }
    if (S.live >= 0) view.style.visibility = Math.abs(p - S.live) < 0.999 ? '' : 'hidden';
    names.forEach((n, i) => {
      const d = i - pos,
        k = Math.abs(d);
      n.style.transform = calm ? '' : `translate3d(${d * 78}vw,0,0)`;
      n.style.opacity = clamp(1 - k * 1.7, 0, 1);
      n.style.visibility = k < 0.6 ? '' : 'hidden';
    });
  };
  const tick = t => {
    raf = 0;
    const dt = Math.min(0.04, (t - (lastT || t)) / 1000);
    lastT = t;
    if (!hold) {
      const n = Math.max(1, Math.round(dt / 0.008));
      for (let k = 0; k < n; k++) {
        vel += (((to - pos) * 150 - vel * 23) * dt) / n;
        pos += (vel * dt) / n;
      }
      if (Math.abs(to - pos) < 0.0006 && Math.abs(vel) < 0.01) {
        pos = to;
        vel = 0;
      }
    }
    lay();
    if (hold || pos !== to) raf = requestAnimationFrame(tick);
    else {
      lastT = 0;
      if (S.on && S.built !== S.i && S.asked !== S.i) S.pick(S.i);
    }
  };
  const run = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };
  const ready = () => S.built === S.i;
  const label = () => {
    const s = STATES[S.i],
      k = S.kept && S.kept.i === S.i ? S.kept : null,
      r = ready();
    goB.classList.toggle('ready', r);
    goB.querySelector('b').textContent = k ? 'Keep driving' : 'Drive ' + s.name;
    goB.querySelector('small').textContent =
      waiting && waiting.drive
        ? 'Starting as soon as the road is ready'
        : !r
          ? 'Getting the road ready'
          : k && k.next
            ? 'Next overlook: ' + k.next
            : '';
    $('fresh').hidden = !S.kept;
    $('fresh').style.visibility = k ? '' : 'hidden';
    tabs.forEach((b, i) => {
      b.setAttribute('aria-selected', i === S.i);
      b.tabIndex = i === S.i ? 0 : -1;
    });
    names.forEach((n, i) => n.setAttribute('aria-hidden', i !== S.i));
  };
  S.go = (i, jump) => {
    i = clamp(i, 0, 2);
    const was = S.i;
    land();
    S.i = to = i;
    if (i !== was) waiting = null;
    if (jump) {
      pos = i;
      vel = 0;
    }
    load(i);
    label();
    jump ? lay() : run();
    if (jump) S.pick(i);
  };
  S.label = () => {
    label();
    aim();
  };
  /* anything pressed before the place is ready happens as soon as it is */
  S.when = (f, drive, anywhere) => {
    if (ready() || (anywhere && S.free)) f();
    else {
      waiting = { f, drive, anywhere };
      label();
    }
  };
  /* the game can travel now. If "Keep driving" was already pressed there is no need to build the start screen's place first */
  S.loaded = () => {
    S.free = true;
    if (!waiting || !waiting.anywhere) return false;
    const f = waiting.f;
    waiting = null;
    f();
    return true;
  };

  /* ---------- touch, mouse and keys ---------- */
  root.addEventListener('pointerdown', e => {
    if (!S.on || e.target.closest('button') || hold) return;
    land();
    hold = { id: e.pointerId, x: e.clientX, x0: e.clientX, p: pos, v: 0, t: performance.now() };
    try {
      root.setPointerCapture(e.pointerId);
    } catch (_) {}
    run();
  });
  root.addEventListener('pointermove', e => {
    if (!hold || e.pointerId !== hold.id) return;
    const w = Math.max(320, Math.min(innerWidth, 900)),
      n = performance.now(),
      d = (e.clientX - hold.x) / w;
    hold.v = hold.v * 0.6 + (-d / Math.max(0.004, (n - hold.t) / 1000)) * 0.4;
    hold.x = e.clientX;
    hold.t = n;
    let p = hold.p - (e.clientX - hold.x0) / w;
    if (p < 0) p *= 0.25;
    if (p > 2) p = 2 + (p - 2) * 0.25;
    pos = p;
  });
  const drop = e => {
    if (!hold || e.pointerId !== hold.id) return;
    const v = performance.now() - hold.t > 90 ? 0 : hold.v,
      moved = Math.abs(e.clientX - hold.x0);
    hold = null;
    vel = clamp(v, -6, 6);
    const i = clamp(Math.round(pos + clamp(v * 0.22, -0.5, 0.5)), Math.max(0, S.i - 1), Math.min(2, S.i + 1));
    if (moved < 6) {
      run();
      return;
    }
    S.go(i);
  };
  for (const k of ['pointerup', 'pointercancel']) root.addEventListener(k, drop);
  root.addEventListener(
    'wheel',
    e => {
      if (!S.on || Math.abs(e.deltaX) < 24 || performance.now() - (S.w || 0) < 520) return;
      S.w = performance.now();
      S.go(S.i + Math.sign(e.deltaX));
    },
    { passive: true }
  );
  tabs.forEach((b, i) => b.addEventListener('click', () => S.go(i)));
  addEventListener('keydown', e => {
    if (!S.on || e.metaKey || e.ctrlKey || root.inert) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      S.go(S.i + (e.key === 'ArrowLeft' ? -1 : 1));
    } else if (e.key === 'Enter' && !(document.activeElement && document.activeElement.closest('button'))) goB.click();
  });
  goB.addEventListener('click', () => {
    const k = !!(S.kept && S.kept.i === S.i);
    S.when(() => S.press(k), true, k);
  });
  $('fresh').addEventListener('click', () => S.when(() => S.press(false), true));

  /* ---------- what the game tells the start screen ---------- */
  S.progress = v => goB.style.setProperty('--p', clamp(v, 0.02, 1));
  const plain = () => {
    view.style.transform = view.style.clipPath = view.style.zIndex = view.style.opacity = view.style.visibility = '';
  };
  /* finish taking a still away at once */
  const land = () => {
    if (!fading) return;
    clearTimeout(fading);
    fading = 0;
    if (S.live < 0 && S.built >= 0 && scenes[S.built].classList.contains('clear')) {
      S.live = S.built;
      scenes[S.live].style.display = 'none';
      lay();
    }
  };
  /* the game is about to move somewhere else: put the still back over the live picture */
  S.cover = i => {
    clearTimeout(fading);
    fading = 0;
    const o = S.live;
    S.asked = i;
    S.built = S.live = -1;
    plain();
    for (const e of scenes) e.classList.remove('clear');
    if (o >= 0) scenes[o].style.display = '';
    label();
    lay();
  };
  /* the live picture now shows state i: let the still fade away */
  S.reveal = i => {
    S.asked = -1;
    S.built = i;
    const e = scenes[i];
    e.classList.add('clear');
    fading = setTimeout(land, calm ? 60 : 1150);
    label();
    if (waiting && ready()) {
      const f = waiting.f;
      waiting = null;
      f();
    }
  };
  /* bring the still back slowly over the same place */
  S.dim = () =>
    new Promise(ok => {
      land();
      const e = scenes[S.live];
      if (!e) return ok();
      S.live = -1;
      plain();
      e.style.display = '';
      void e.offsetWidth;
      e.classList.remove('clear');
      setTimeout(ok, 1200);
    });
  S.open = i => {
    S.on = true;
    root.inert = false;
    root.classList.remove('off');
    if (i !== undefined) {
      S.cover(i);
      S.go(i, true);
    } else {
      label();
      lay();
    }
  };
  S.close = () => {
    land();
    S.on = false;
    root.inert = true;
    root.classList.add('off');
    plain();
    for (const e of scenes) e.style.display = 'none';
  };
  S.fail = (msg, again) => {
    S.built = S.i;
    S.kept = null;
    label();
    goB.querySelector('b').textContent = again;
    goB.querySelector('small').textContent = '';
    $('oops').textContent = msg;
    $('oops').hidden = false;
    S.press = () => location.reload();
  };

  try {
    const D = JSON.parse(localStorage.getItem('four-corners.v1') || '{}'),
      d = D.d;
    if (typeof d === 'number') {
      const m = ((d % 28000) + 28000) % 28000;
      S.i = m < 8700 ? 0 : m < 17300 ? 1 : 2;
      S.kept = { i: S.i, next: '' };
    }
    const n = Object.keys(D.cards || {}).length;
    if (n) $('tCount').textContent = `Postcards ${n}/9`;
  } catch (e) {}
  names.forEach((n, i) => {
    const s = STATES[i];
    n.innerHTML = `<h1>${s.name}</h1><p>${shield(s.shield, s.road)}<span>${s.line}</span></p>`;
  });
  to = pos = S.i;
  label();
  reshape();
  addEventListener('resize', reshape);
  lay();
})();
