'use strict';
/* ui.js: starts the game, reads touches and keys, and runs the signs, menus, photos and saved trip. */
(() => {
  const $ = id => document.getElementById(id),
    q = (s, r = document) => r.querySelector(s),
    on = (e, t, f, o) => e.addEventListener(t, f, o),
    show = (id, v) => $(id).classList.toggle('off', !v);
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const KEY = 'four-corners.v1',
    PAINTS = [
      ['Turquoise', 0x2b9c94],
      ['Sunset', 0xd95a2b],
      ['Red rock', 0xa8321f],
      ['Mustard', 0xd9a032],
      ['Sage', 0x7f8f66],
      ['Midnight', 0x24344f],
      ['Silver', 0xc3c9cd]
    ];
  const save = {
    d: null,
    leg: 0,
    type: 'wagon',
    paint: 0x2b9c94,
    station: 0,
    music: 0.8,
    road: 0.7,
    help: true,
    traffic: true,
    trains: true,
    hold: null,
    view: 0,
    miles: 0,
    cards: {},
    seen: 0
  };
  try {
    Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}'));
  } catch (e) {}
  const store = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(save));
    } catch (e) {}
  };
  let mode = 'load',
    R,
    scene,
    cam,
    last = 0,
    hour = 18.6,
    want = 18.6,
    vistaHour = null,
    W = 1,
    H = 1,
    PR = 1,
    maxPR = 2,
    quiet = 0,
    downloads = null,
    shot = null,
    offered = null,
    sayT = 0,
    paused = false,
    saveT = 0,
    trip = 0,
    since = 0,
    lead = 0,
    going = false;

  /* ---------- small drawings ---------- */
  const shield = l =>
    l.shield === 'us'
      ? `<svg class="shield" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="7" fill="#111"/><path fill="#fff" d="M24 5.500c-3.500 2.600-8.500 2.300-12-.7L5.500 10.500C9 16 3 21 4.300 28.500 5.700 37.500 17 38 24 43.500c7-5.500 18.300-6 19.700-15C45 21 39 16 42.500 10.500L36 4.800c-3.500 3-8.500 3.300-12 .7z"/><text x="24" y="31" text-anchor="middle" font-family="Overpass,Arial,sans-serif" font-weight="800" font-size="17" fill="#111">${l.road}</text></svg>`
      : `<svg class="shield" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="7" fill="#111"/><rect x="4" y="4" width="40" height="40" rx="11" fill="#fff"/><text x="24" y="16" text-anchor="middle" font-family="Overpass,Arial,sans-serif" font-weight="700" font-size="9.500" fill="#111">Utah</text><text x="24" y="37" text-anchor="middle" font-family="Overpass,Arial,sans-serif" font-weight="800" font-size="22" fill="#111">${l.road}</text></svg>`;
  const arrow =
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" stroke-width="3"/></svg>';
  const clock = h => {
    h = ((h % 24) + 24) % 24;
    let m = Math.floor((h * 60) / 5) * 5,
      a = Math.floor(m / 60),
      b = m % 60;
    return `${((a + 11) % 12) + 1}:${String(b).padStart(2, '0')} ${a < 12 ? 'am' : 'pm'}`;
  };
  const say = (a, b) => {
    $('say').innerHTML = esc(a) + (b ? `<small>${esc(b)}</small>` : '');
    $('say').classList.add('on');
    clearTimeout(sayT);
    sayT = setTimeout(() => $('say').classList.remove('on'), 1700);
  };
  const hint = (t, ms = 4200) => {
    $('hint').innerHTML = t;
    $('hint').classList.add('on');
    clearTimeout(hint.t);
    hint.t = setTimeout(() => $('hint').classList.remove('on'), ms);
  };
  const wake = () => {
    quiet = 0;
    $('hud').classList.remove('quiet');
  };

  /* ---------- loading ---------- */
  const touch = matchMedia('(pointer:coarse)').matches,
    clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
  const tick = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  const boot = async back => {
    try {
      const bar = START.progress,
        V = '0.159.0';
      bar(0.05);
      await RTload(
        `https://cdn.jsdelivr.net/npm/three@${V}/build/three.min.js`,
        `https://unpkg.com/three@${V}/build/three.min.js`
      );
      bar(0.12);
      for (const [i, f] of [
        'core',
        'route',
        'rail',
        'mirror',
        'land',
        'stuff',
        'terrain',
        'sky',
        'fx',
        'props',
        'trees',
        'places',
        'models',
        'vehicles',
        'seat',
        'car',
        'trains',
        'air',
        'audio'
      ].entries()) {
        await RTload(`js/${f}.js`);
        bar(0.12 + i * 0.0132);
        await tick();
      }
      if (!RT.SPEC[save.type]) save.type = 'wagon';
      let got = 0;
      const more = () => bar(0.36 + 0.04 * ++got);
      await Promise.all(
        [
          RT.loadModel(save.type),
          save.view === 1 ? RT.loadModel(save.type + '-in').catch(() => {}) : 0,
          RT.loadTrees(),
          RT.loadSky(),
          RT.loadGround(),
          RT.loadStuff(),
          RT.loadLand(),
          RT.loadBowl()
        ].map(p => p && p.then(more))
      );
      RT.readyTufts();
      const F = document.fonts;
      if (F && F.load)
        await Promise.race([
          Promise.all([
            F.load('700 40px "National Park"'),
            F.load('800 40px "National Park"'),
            F.load('700 40px "Overpass"'),
            F.load('800 40px "Overpass"')
          ]).catch(() => {}),
          new Promise(r => setTimeout(r, 2500))
        ]);
      await tick();
      start3D();
      wire();
      RT.onPark = k => openVista(k.stop);
      bar(0.68);
      await tick();
      if (back && back.d) save.d = back.d;
      fillStart();
      for (let n = 0; RT.prepareFeatures(6); n++) {
        bar(0.68 + Math.min(0.12, n * 0.008));
        await tick();
      }
      START.pick = i => goState(i);
      last = performance.now();
      requestAnimationFrame(frame);
      if (back && back.mode === 'drive') begin(back.d, true);
      else if (!START.loaded()) await goState(START.i, 0.8);
      /* the other cars arrive while you look at the start screen */
      pin();
      RT.warm = g => {
        try {
          const p = R.compileAsync(g, cam, scene);
          p.catch(() => {});
        } catch (e) {}
      };
      for (const k of [save.type + '-in', 'wagon', 'sedan', 'camper', 'trailer']) {
        await RT.loadModel(k).catch(() => {});
        if (k === RT.car.type + '-in' && !RT.seatReady()) RT.fitCabin();
      }
      if (RT.models.wagon && RT.models.sedan && RT.models.camper) RT.parkCars();
      RT.loadTrains().catch(() => setTimeout(() => RT.loadTrains().catch(() => {}), 9000));
      try {
        downloads = !window.claude ? browserSave : claude.use ? await claude.use('downloads') : null;
      } catch (e) {
        downloads = null;
      }
    } catch (e) {
      console.error(e);
      START.fail(
        /WebGL/i.test(e && e.message)
          ? 'This browser can’t draw 3D right now. Try closing other tabs, then reload.'
          : 'The road didn’t load. Check your connection.',
        'Try again'
      );
    }
  };
  const start3D = () => {
    const T = THREE;
    R = new T.WebGLRenderer({
      canvas: $('view'),
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false
    });
    R.outputColorSpace = T.LinearSRGBColorSpace;
    R.toneMapping = T.NoToneMapping;
    R.shadowMap.enabled = true;
    R.shadowMap.type = T.PCFShadowMap;
    R.info.autoReset = true;
    scene = new T.Scene();
    cam = new T.PerspectiveCamera(60, 1, 0.3, 12000);
    RT.world.scene = scene;
    RT.fx.start(R);
    RT.bakeLand(R);
    RT.makeSky(scene);
    RT.setShadows(Math.min(R.capabilities.maxTextureSize, 2048));
    RT.makePlaces(scene);
    RT.forest.start(scene);
    RT.car.type = RT.SPEC[save.type] ? save.type : 'wagon';
    RT.car.paint = save.paint;
    RT.makeCar(scene);
    RT.makeAir(scene);
    RT.makeTrains(scene);
    RT.trains.on = save.trains;
    RT.car.help = save.help;
    RT.car.view = save.view;
    RT.traffic.on = save.traffic;
    RT.sound.station = save.station;
    RT.sound.vol = save.music;
    RT.sound.fx = save.road;
    /* as sharp as the phone's own screen, but never more dots than a big phone has, so large screens stay smooth */
    const v = $('view');
    maxPR = Math.max(
      0.8,
      Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(4.2e6 / Math.max(1, v.clientWidth * v.clientHeight)))
    );
    PR = maxPR;
    if (save.fit && save.fit.dpr === window.devicePixelRatio)
      while (given < Math.min(save.fit.n - 1, 5)) give[given++]();
    size();
    new ResizeObserver(size).observe($('view'));
    on($('view'), 'webglcontextlost', e => {
      e.preventDefault();
      gone = true;
      store();
      setTimeout(revive, 4000);
    });
    on($('view'), 'webglcontextrestored', () => {
      RT.bakeLand(R);
      gone = false;
      last = performance.now();
    });
  };
  /* phones can take the picture away while you are in another app. It usually comes back by itself; if not, start again from the saved spot */
  let gone = false;
  const revive = () => {
    if (!gone || document.hidden) return;
    if (performance.now() > 20000) return location.reload();
    trip++;
    START.pick = () => {};
    $('hud').classList.add('off');
    START.open(START.i);
    START.fail('The picture stopped. Try closing other tabs, then reload.', 'Reload');
  };
  const size = () => {
    const c = $('view');
    W = Math.max(1, c.clientWidth);
    H = Math.max(1, c.clientHeight);
    R.setPixelRatio(PR);
    R.setSize(W, H, false);
    RT.sky.starMat.uniforms.uPR.value = PR;
  };
  /* move the car somewhere and build the country around it. It stops halfway if you have already picked another place */
  const arrive = async (d, prog, left = () => false) => {
    RT.placeCar(d, 14);
    RT.clearTraffic();
    const go = async f => {
      while (f()) {
        if (left()) return false;
        prog && prog(clamp01(RT.world.chunks.size / 31));
        await tick();
      }
      return !left();
    };
    RT.clearTrains();
    if (!(await go(() => RT.updateGround(d, 14))) || !(await go(() => RT.updatePlants(d, 14)))) return false;
    RT.updateFeatures(d);
    RT.updateRails(d, true);
    if (!(await go(() => RT.runJobs(14)))) return false;
    RT.car.y = RT.groundAt(d, RT.car.u);
    hour = want = save.hold ?? RT.hourAt(d);
    return true;
  };

  /* ---------- the start screen ---------- */
  /* build one of its three places under the still picture, draw it exactly as the still shows it, then let the still fade: the car pulls away and the picture comes alive */
  const goState = async (i, from = 0) => {
    const n = ++trip,
      s = START.STATES[i].spot,
      c = RT.car,
      S = RT.camState;
    mode = 'moving';
    START.cover(i);
    START.progress(from);
    S.vista = null;
    S.garage = false;
    S.title = s;
    vistaHour = null;
    if (
      !(await arrive(
        s.d,
        v => START.progress(from + (1 - from) * v),
        () => n !== trip
      ))
    )
      return;
    RT.placeCar(s.d, 0);
    c.auto = true;
    c.set = 0;
    since = 0;
    S.tt = 0;
    S.look = S.lookP = 0;
    S.snap = true;
    cam.near = 0.3;
    RT.U.uTime.value = s.t;
    hour = want = s.hour;
    V = V || new THREE.Vector3();
    V.set(c.x + Math.sin(c.phi) * 26, c.y, -c.d - Math.cos(c.phi) * 26);
    RT.U.uFog.value.z = RT.baseY(c.d);
    RT.setHour(hour, V);
    for (let k = 0; k < 60; k++) RT.showCar(0.03, RT.light.night, s.t);
    RT.stepCam(cam, 0, W / H);
    RT.updateLOD(c.d);
    RT.tickFeatures(s.t, 0.016, c);
    RT.tickHawks(s.t, 0.016, c.d, c.x, RT.light.night);
    RT.forest.update(cam, true);
    RT.clearAir();
    if (from) R.compile(scene, cam);
    draw();
    await tick();
    if (n !== trip) return;
    last = performance.now();
    mode = 'title';
    START.reveal(i);
  };
  /* after a while on the start screen the still comes back and the drive starts over from it, so the view stays a good one */
  const again = async () => {
    const n = trip;
    since = -99;
    await START.dim();
    if (mode === 'title' && n === trip) goState(START.i);
  };
  const fillStart = () => {
    const near = save.d !== null ? RT.nextStop(save.d + 45) : null,
      n = Object.keys(save.cards).length;
    START.kept = near ? { i: RT.legAt(save.d), next: near.stop.name } : null;
    $('tCount').textContent = n ? `Postcards ${n}/9` : 'Postcards';
    START.label();
  };
  /* drive on from the very place you are looking at: no cut, the camera swings in behind the car */
  const setOff = () => {
    if (mode !== 'title') return;
    trip++;
    const c = RT.car,
      S = RT.camState;
    RT.sound.start();
    START.close();
    S.title = null;
    vistaHour = null;
    c.set = 24.6;
    setSelf(false, true);
    lead = hour - RT.hourAt(c.d);
    seated(() => {
      setView(c.view);
      drive();
      firstHint();
    }, 2.6);
  };
  START.press = keep => (keep ? begin(save.d) : setOff());
  const firstHint = () => {
    if (save.seen) return;
    setTimeout(
      () =>
        hint(
          touch
            ? 'Drag left and right to steer.<br>Drag the sky to look around.'
            : 'Steer with the arrow keys or by dragging.<br>V is first person, C the other views, R the radio, F drives for you.',
          5600
        ),
      1500
    );
    save.seen = 1;
    store();
  };

  /* ---------- moving between screens ---------- */
  const fade = async f => {
    $('fade').classList.add('on');
    await new Promise(r => setTimeout(r, 300));
    await f();
    await tick();
    await tick();
    $('fade').classList.remove('on');
  };
  const begin = async (d, quick) => {
    if (going) return;
    going = true;
    trip++;
    RT.sound.start();
    mode = 'moving';
    await fade(async () => {
      START.close();
      for (const s of ['menu', 'album']) show(s, false);
      show('garage', false);
      $('card').classList.add('off');
      show('vista', false);
      RT.camState.title = null;
      RT.camState.garage = false;
      RT.camState.vista = null;
      vistaHour = null;
      lead = 0;
      await arrive(d);
      RT.car.set = 24.6;
      RT.car.v = quick ? 20 : 12;
      setSelf(false, true);
      setView(RT.car.view);
    });
    going = false;
    drive();
    firstHint();
  };
  /* change to the car's own camera: outside it swings over, but into the driver's seat it is a short fade, because the way there leads through the bodywork */
  const seated = (f, secs) => {
    if (RT.car.view === 1) {
      mode = 'moving';
      return fade(async () => {
        f();
      });
    }
    RT.glideCam(cam, secs);
    f();
    RT.camState.snap = false;
    RT.camState.mix = 0;
  };
  const drive = () => {
    mode = 'drive';
    $('hud').classList.remove('off');
    wake();
    paused = false;
  };
  const setSelf = (v, silent) => {
    RT.car.auto = v;
    $('bSelf').setAttribute('aria-pressed', v);
    if (v) release();
    if (!silent) say(v ? 'Self-drive on' : 'You’re driving', v ? 'Drag to look around' : '');
    $('pedals').style.visibility = v ? 'hidden' : '';
  };
  let sitting = false;
  let outside = 0;
  const viewSign = () => {
    const v = RT.car.view;
    if (v !== 1) outside = v;
    q('#bEyes span').textContent = v === 1 ? 'Third person' : 'First person';
    $('bEyes').setAttribute('aria-pressed', v === 1);
    $('hud').classList.toggle('inside', v === 1);
  };
  const setView = v => {
    RT.car.view = v;
    save.view = v;
    store();
    viewSign();
    RT.camState.snap = true;
    RT.camState.look = RT.camState.lookP = 0;
    cam.near = v === 1 ? 0.08 : 0.3;
    cam.updateProjectionMatrix();
  };
  const setStation = i => {
    save.station = i;
    RT.sound.start();
    RT.sound.set(i);
    store();
  };

  /* ---------- overlooks ---------- */
  const pullIn = s => {
    offered = null;
    $('pull').classList.remove('on');
    const D = RT.nearest(s.d, RT.car.d + 20);
    RT.car.park = { d: D, stop: s };
    release();
    RT.sound.click();
  };
  const openVista = s => {
    mode = 'vista';
    $('hud').classList.add('off');
    q('#place h2').textContent = s.name;
    q('#place p').textContent = s.note;
    const p = $('place');
    p.classList.remove('quiet');
    clearTimeout(openVista.t);
    openVista.t = setTimeout(() => p.classList.add('quiet'), 8500);
    RT.glideCam(cam);
    RT.camState.look = RT.camState.lookP = 0;
    RT.camState.zoom = 1;
    RT.camState.vista = Object.assign({ D: RT.nearest(s.d, RT.car.d), stop: s }, s.view);
    vistaHour = Math.min(23, Math.max(5.5, ((hour % 24) + 24) % 24));
    $('hour').value = vistaHour;
    $('hourOut').textContent = clock(vistaHour);
    show('vista', true);
    cam.near = 0.3;
  };
  const leaveVista = () => {
    show('vista', false);
    $('card').classList.add('off');
    const c = RT.car;
    seated(() => {
      RT.camState.vista = null;
      vistaHour = null;
      c.park = null;
      c.parked = false;
      c.set = 24.6;
      c.ut = c.u;
      c.merge = true;
      drive();
      setView(c.view);
    });
  };
  const takePhoto = async () => {
    RT.sound.shutter();
    $('flash').classList.remove('on');
    void $('flash').offsetWidth;
    $('flash').classList.add('on');
    const s = RT.camState.vista.stop,
      old = PR;
    R.setPixelRatio(Math.min(3, Math.max(old, 1600 / H)));
    R.setSize(W, H, false);
    draw();
    const src = $('view'),
      tall = H > W * 1.05,
      w = tall ? 1080 : 1350,
      h = tall ? 1350 : 1000,
      c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d'),
      m = 42;
    x.fillStyle = '#f7eedb';
    x.fillRect(0, 0, w, h);
    const pw = w - m * 2,
      ph = h - m * 2,
      k = Math.max(pw / src.width, ph / src.height),
      sw = pw / k,
      sh = ph / k;
    x.drawImage(src, (src.width - sw) / 2, Math.max(0, (src.height - sh) * (tall ? 0.4 : 0.5)), sw, sh, m, m, pw, ph);
    R.setPixelRatio(old);
    R.setSize(W, H, false);
    draw();
    /* name of the place, then a postmark with today's date */
    const g = x.createLinearGradient(0, h - m - 330, 0, h - m);
    g.addColorStop(0, '#0000');
    g.addColorStop(1, '#0009');
    x.fillStyle = g;
    x.fillRect(m, h - m - 330, pw, 330);
    x.fillStyle = '#fff8e6';
    x.textBaseline = 'alphabetic';
    let fs = 112;
    do {
      x.font = `800 ${fs}px "National Park",Overpass,sans-serif`;
      fs -= 4;
    } while (x.measureText(s.name).width > pw - 96 && fs > 50);
    x.fillText(s.name, m + 46, h - m - 104);
    x.font = '700 40px Overpass,Arial,sans-serif';
    x.fillText(
      `${s.road.split(',')[0]}, ${RT.LEGS[s.leg].state}`.replace(/^Arches National Park, /, 'Arches National Park, '),
      m + 48,
      h - m - 46
    );
    const now = new Date(),
      cx = w - m - 150,
      cy = m + 150;
    x.save();
    x.translate(cx, cy);
    x.rotate(-0.16);
    x.globalAlpha = 0.88;
    x.strokeStyle = x.fillStyle = '#fff8e6';
    x.lineWidth = 5;
    x.beginPath();
    x.arc(0, 0, 92, 0, 7);
    x.stroke();
    x.lineWidth = 3;
    x.beginPath();
    x.arc(0, 0, 64, 0, 7);
    x.stroke();
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '800 30px Overpass,Arial,sans-serif';
    x.fillText(now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), 0, -14);
    x.fillText(now.getFullYear(), 0, 20);
    x.font = '700 19px Overpass,Arial,sans-serif';
    const ring = 'FOUR CORNERS · ';
    for (let i = 0; i < 30; i++) {
      x.save();
      x.rotate((i / 30) * Math.PI * 2);
      x.fillText(ring[i % 15], 0, -78);
      x.restore();
    }
    x.restore();
    shot = { stop: s, url: c.toDataURL('image/jpeg', 0.9), name: s.id, fresh: true };
    const t = document.createElement('canvas'),
      tk = 620 / Math.max(w, h);
    t.width = w * tk;
    t.height = h * tk;
    t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
    const firstTime = !save.cards[s.id];
    save.cards[s.id] = { img: t.toDataURL('image/jpeg', 0.8), t: Date.now() };
    store();
    pin();
    const n = Object.keys(save.cards).length;
    await new Promise(r => setTimeout(r, 380));
    openCard(
      n === 9 && firstTime
        ? 'That’s all nine. You’ve seen the whole loop.'
        : firstTime
          ? `${n} of 9 postcards`
          : 'Postcard replaced'
    );
  };
  const pin = () => {
    const c = Object.values(save.cards).sort((a, b) => b.t - a.t)[0];
    RT.pinCard(c ? c.img : 'img/ut.webp');
  };
  const openCard = msg => {
    q('#card img').src = shot.url;
    q('#card img').alt = 'Postcard of ' + shot.stop.name;
    $('cardMsg').textContent = msg || '';
    $('cSave').hidden = !downloads;
    $('cAgain').textContent = shot.fresh ? 'Another shot' : 'Back';
    $('cGo').textContent = shot.fresh ? 'Drive on' : 'Drive there';
    $('card').classList.remove('off');
  };
  /* played inside Claude, a postcard is saved through Claude; anywhere else the browser downloads it */
  const browserSave = {
    save: async ({ filename, data }) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(data);
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
  };
  const savePhoto = async () => {
    const raw = atob(shot.url.split(',')[1]),
      b = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i);
    try {
      await downloads.save({ filename: `four-corners-${shot.name}.jpg`, data: new Blob([b], { type: 'image/jpeg' }) });
      $('cardMsg').textContent = 'Saved';
    } catch (e) {
      const k = e && e.code;
      $('cardMsg').textContent =
        k === 'declined'
          ? 'Not saved'
          : k === 'rate_limited'
            ? 'One moment, then try again'
            : 'Couldn’t save it here. Take a screenshot instead.';
      if (k !== 'declined' && k !== 'rate_limited') $('cSave').hidden = true;
    }
  };

  /* ---------- menus ---------- */
  let tab = 'route';
  const fillMenu = () => {
    document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
    const B = $('menuBody');
    if (tab === 'route') {
      B.innerHTML =
        RT.LEGS.map((l, i) => {
          const S = RT.STOPS.filter(s => s.leg === i);
          return (
            `<div class="leg">${shield(l)}<span>${l.state}</span></div>` +
            S.map((s, k) => {
              const c = save.cards[s.id];
              return `<div class="stop${c ? ' got' : ''}${i === 0 && k === 0 ? ' first' : ''}${i === 2 && k === 2 ? ' last' : ''}"><i class="dot"></i>${c ? `<button class="thumb" data-view="${s.id}" aria-label="See the ${esc(s.name)} postcard" style="background-image:url(${c.img})"></button>` : '<div class="thumb"></div>'}<span><b>${esc(s.name)}</b><small>${esc(s.road)}</small></span><button class="plaque" data-stop="${s.id}">Go</button></div>`;
            }).join('')
          );
        }).join('') +
        `<div class="set" style="border:0"><p>Miles driven: ${(save.miles / 1609.34).toFixed(1)}. The road loops, so Arizona leads back to Colorado.</p></div>`;
    } else if (tab === 'radio') {
      B.innerHTML = `<div class="set"><h3>Station</h3><div class="opts">${RT.STATIONS.map((s, i) => `<button data-st="${i}" aria-pressed="${i === save.station}">${s[0]}<small>${s[1]}</small></button>`).join('')}</div></div><div class="set"><h3>Volume</h3><label class="vol">Music<input type="range" id="vMusic" min="0" max="1" step=".02" value="${save.music}"></label><label class="vol">Road<input type="range" id="vRoad" min="0" max="1" step=".02" value="${save.road}"></label></div>`;
    } else {
      const held = save.hold !== null;
      B.innerHTML = `<div class="set"><h3>Daylight</h3><div class="opts"><button data-light="0" aria-pressed="${!held}">Passes as you drive<small>Morning to night each loop</small></button><button data-light="1" aria-pressed="${held}">Hold one hour<small>Pick your favorite light</small></button></div>${held ? `<label class="sun"><input class="day" id="hold" type="range" min="5.5" max="23" step=".05" value="${save.hold}" aria-label="Hour to hold"><output id="holdOut">${clock(save.hold)}</output></label>` : ''}</div><div class="set"><h3>Steering</h3><div class="opts"><button data-help="1" aria-pressed="${save.help}">Easy<small>The car follows the bends</small></button><button data-help="0" aria-pressed="${!save.help}">Hands on<small>You hold every bend</small></button></div></div><div class="set"><h3>Oncoming cars</h3><div class="opts"><button data-traf="1" aria-pressed="${save.traffic}">Now and then</button><button data-traf="0" aria-pressed="${!save.traffic}">Empty road</button></div></div><div class="set"><h3>Trains</h3><div class="opts"><button data-train="1" aria-pressed="${save.trains}">Now and then</button><button data-train="0" aria-pressed="${!save.trains}">Empty tracks</button></div></div><div class="set" style="border:0"><h3>Car</h3><div class="opts"><button data-garage="1">${RT.SPEC[save.type].name}<small>Change car or color</small></button><button data-title="1">Start screen<small>Pick another state</small></button></div></div>`;
    }
  };
  let menuFrom = 'drive';
  const openMenu = t => {
    if (t) tab = t;
    menuFrom = 'drive';
    fillMenu();
    show('menu', true);
    mode = 'menu';
    paused = true;
    $('hud').classList.add('off');
    q('#menu .scroll').scrollTop = 0;
    RT.sound.click();
  };
  const closeMenu = () => {
    show('menu', false);
    drive();
  };
  let albumFrom = 'title';
  const openAlbum = () => {
    albumFrom = mode;
    $('title').inert = true;
    $('albumBody').innerHTML = RT.STOPS.map(s => {
      const c = save.cards[s.id];
      return `<button data-card="${s.id}" class="${c ? 'got' : ''}"><span class="pic"${c ? ` style="background-image:url(${c.img})"` : ''}></span><b>${esc(s.name)}</b><small>${c ? RT.LEGS[s.leg].state : 'Not taken yet'}</small></button>`;
    }).join('');
    show('album', true);
  };
  let garageFrom = 'title',
    studio = null; /* the car picker waits for the hour that suits the car */
  let wasSelf = false;
  const openGarage = () => {
    garageFrom = mode === 'menu' ? 'drive' : mode;
    wasSelf = RT.car.auto;
    RT.car.auto = true;
    show('menu', false);
    if (garageFrom === 'title') START.close();
    $('hud').classList.add('off');
    mode = 'garage';
    paused = false;
    RT.glideCam(cam);
    studio = RT.bestLight(RT.car.d, RT.car.phi);
    RT.camState.side = studio.side;
    RT.camState.garage = true;
    RT.camState.look = 0.0;
    fillGarage();
    show('garage', true);
  };
  const fillGarage = () => {
    $('cars').innerHTML = Object.entries(RT.SPEC)
      .map(([k, s]) => `<button data-car="${k}" aria-pressed="${k === save.type}">${s.name}</button>`)
      .join('');
    $('paints').innerHTML = PAINTS.map(
      ([n, c]) =>
        `<button data-paint="${c}" aria-label="${n}" aria-pressed="${c === save.paint}" style="background:#${c.toString(16).padStart(6, '0')}"></button>`
    ).join('');
  };
  const closeGarage = async () => {
    studio = null;
    RT.car.auto = wasSelf;
    show('garage', false);
    if (!RT.seatReady()) {
      if (garageFrom === 'drive' && RT.car.view === 1) {
        mode = 'moving';
        await RT.loadModel(RT.car.type + '-in').catch(() => {});
      }
      RT.fitCabin();
    }
    if (garageFrom === 'drive')
      return seated(() => {
        RT.camState.garage = false;
        drive();
        setView(RT.car.view);
      });
    RT.glideCam(cam);
    RT.camState.garage = false;
    RT.camState.look = 0;
    mode = 'title';
    START.open();
  };
  const roofOf = () => 0xf3ead6;
  const dress = async () => {
    await RT.loadModel(save.type);
    RT.dressCar(save.type, save.paint, roofOf(save.type, save.paint), true);
    store();
    RT.loadModel(save.type + '-in').catch(() => {});
  };
  const toTitle = async () => {
    mode = 'moving';
    store();
    await fade(async () => {
      show('menu', false);
      $('hud').classList.add('off');
      paused = false;
      fillStart();
      START.open(RT.legAt(RT.car.d));
    });
  };

  const wire = () => {
    on($('tCards'), 'click', openAlbum);
    on($('aGo'), 'click', () => {
      show('album', false);
      $('title').inert = false;
    });
    on($('tCar'), 'click', () => START.when(openGarage));
    on($('gGo'), 'click', closeGarage);
    on($('albumBody'), 'click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const c = save.cards[b.dataset.card],
        s = RT.STOPS.find(x => x.id === b.dataset.card);
      if (c) {
        shot = { stop: s, url: c.img, name: s.id };
        openCard(s.name);
      } else begin(RT.nearest(s.d, 0) - 430);
    });
    on($('bMenu'), 'click', () => openMenu());
    on($('mGo'), 'click', closeMenu);
    on(q('.tabs'), 'click', e => {
      if (e.target.dataset.tab) {
        tab = e.target.dataset.tab;
        fillMenu();
        q('#menu .scroll').scrollTop = 0;
      }
    });
    on($('bEyes'), 'click', async () => {
      wake();
      if (RT.car.view === 1) return setView(outside);
      const k = RT.car.type + '-in';
      if (!RT.models[k]) {
        if (sitting) return;
        sitting = true;
        say('Getting in');
        try {
          await RT.loadModel(k);
        } catch (e) {
          say('The inside didn’t load', 'Check your connection');
          return;
        } finally {
          sitting = false;
        }
        if (mode !== 'drive' || k !== RT.car.type + '-in') return;
      }
      if (!RT.seatReady()) RT.fitCabin();
      setView(1);
    });
    viewSign();
    /* the camera button steps through the outside views */
    on($('bView'), 'click', () => {
      wake();
      const v = { 0: 2, 1: outside, 2: 3, 3: 0 }[RT.car.view];
      setView(v);
      say(['Behind the car', '', 'From above', 'Film cameras'][v]);
    });
    on($('bRadio'), 'click', () => {
      wake();
      const i = (save.station + 1) % RT.STATIONS.length;
      setStation(i);
      say(...RT.STATIONS[i]);
    });
    on($('bSelf'), 'click', () => {
      wake();
      setSelf(!RT.car.auto);
    });
    on($('pull'), 'click', () => offered && pullIn(offered));
    on($('leave'), 'click', leaveVista);
    on($('shut'), 'click', takePhoto);
    on($('info'), 'click', () => $('place').classList.toggle('quiet'));
    on($('hour'), 'input', e => {
      vistaHour = +e.target.value;
      $('hourOut').textContent = clock(vistaHour);
    });
    on($('cAgain'), 'click', () => $('card').classList.add('off'));
    on($('cSave'), 'click', savePhoto);
    on($('cGo'), 'click', () => {
      if (shot.fresh) leaveVista();
      else {
        $('card').classList.add('off');
        begin(RT.nearest(shot.stop.d, 0) - 430);
      }
    });
    on($('menuBody'), 'click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const D = b.dataset;
      if (D.view) {
        const s = RT.STOPS.find(x => x.id === D.view);
        shot = { stop: s, url: save.cards[s.id].img, name: s.id };
        openCard(s.name);
      } else if (D.stop) {
        const s = RT.STOPS.find(x => x.id === D.stop);
        begin(RT.nearest(s.d, RT.car.d) - 430);
      } else if (D.st) {
        setStation(+D.st);
        fillMenu();
      } else if (D.light !== undefined) {
        save.hold = D.light === '1' ? Math.min(23, Math.max(5.5, ((hour % 24) + 24) % 24)) : null;
        store();
        fillMenu();
      } else if (D.help) {
        save.help = RT.car.help = D.help === '1';
        RT.car.ut = RT.car.u;
        store();
        fillMenu();
      } else if (D.traf) {
        save.traffic = RT.traffic.on = D.traf === '1';
        if (!save.traffic) RT.clearTraffic();
        store();
        fillMenu();
      } else if (D.train) {
        save.trains = RT.trains.on = D.train === '1';
        if (!save.trains) RT.clearTrains();
        store();
        fillMenu();
      } else if (D.garage) openGarage();
      else if (D.title) toTitle();
    });
    on($('menuBody'), 'input', e => {
      const v = +e.target.value;
      if (e.target.id === 'vMusic') {
        save.music = v;
        RT.sound.volume(v);
      } else if (e.target.id === 'vRoad') {
        save.road = v;
        RT.sound.volume(undefined, v);
      } else if (e.target.id === 'hold') {
        save.hold = v;
        $('holdOut').textContent = clock(v);
      }
      store();
    });
    on($('garage'), 'click', e => {
      const D = (e.target.closest('button') || {}).dataset;
      if (!D) return;
      if (D.car) save.type = D.car;
      else if (D.paint) save.paint = +D.paint;
      else return;
      dress();
      fillGarage();
    });
    /* pedals can be held together with steering */
    for (const [id, k] of [
      ['pGas', 'gas'],
      ['pBrake', 'brake']
    ]) {
      const b = $(id),
        up = () => {
          RT.car.in[k] = false;
          b.classList.remove('down');
        };
      on(b, 'pointerdown', e => {
        e.preventDefault();
        try {
          b.setPointerCapture(e.pointerId);
        } catch (_) {}
        RT.car.in[k] = true;
        b.classList.add('down');
        wake();
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(b, t, up);
      on(b, 'contextmenu', e => e.preventDefault());
    }
    steering();
    keys();
    on(document, 'visibilitychange', () => {
      if (document.hidden) {
        RT.sound.pause();
        store();
      } else {
        RT.sound.resume();
        last = performance.now();
        if (gone) setTimeout(revive, 3000);
      }
    });
    on(document, 'gesturestart', e => e.preventDefault());
    on(document, 'dblclick', e => e.preventDefault());
    on(window, 'pagehide', () => {
      store();
      RT.sound.pause();
    });
    on(window, 'pageshow', () => RT.sound.resume());
    on(document, 'pointerdown', () => RT.sound.resume(), true);
    if (!touch) {
      q('#pull span').textContent = 'Press Enter to pull over';
      $('cSave').textContent = 'Save picture';
    }
  };
  const P = new Map();
  let sp = null,
    pinch = 0;
  const release = () => {
    sp = null;
    if (window.RT && RT.car) RT.car.in.steer = 0;
    $('ring').classList.remove('on');
  };
  const steering = () => {
    const c = $('view');
    on(c, 'pointerdown', e => {
      try {
        c.setPointerCapture(e.pointerId);
      } catch (_) {}
      wake();
      const free = mode === 'vista' || mode === 'garage' || RT.car.auto || RT.car.park,
        p = { x: e.clientX, y: e.clientY, x0: e.clientX, look: free || e.clientY < H * 0.4 };
      P.set(e.pointerId, p);
      if (mode === 'drive' && !p.look && !sp) {
        sp = p;
        const r = $('ring');
        r.style.transform = `translate(${p.x}px,${p.y}px)`;
        r.firstElementChild.style.transform = '';
        r.classList.add('on');
      }
      if (P.size === 2) {
        const [a, b] = [...P.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    });
    on(c, 'pointermove', e => {
      const p = P.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x,
        dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      const S = RT.camState;
      if (mode === 'vista' && P.size === 2) {
        const [a, b] = [...P.values()],
          d = Math.hypot(a.x - b.x, a.y - b.y);
        S.zoom = Math.min(4, Math.max(0.8, ((S.zoom || 1) * d) / (pinch || d)));
        pinch = d;
        return;
      }
      if (p === sp) {
        const span = Math.min(110, W * 0.22);
        let o = p.x - p.x0;
        if (Math.abs(o) > span) {
          p.x0 = p.x - Math.sign(o) * span;
          o = Math.sign(o) * span;
        }
        const s = o / span;
        RT.car.in.steer = Math.sign(s) * Math.pow(Math.abs(s), 1.35);
        q('#ring i').style.transform = `translateX(${s * 34}px)`;
      } else if (p.look && (mode === 'drive' || mode === 'vista' || mode === 'garage')) {
        const k = (mode === 'vista' ? 0.0034 / (S.zoom || 1) : 0.005) * (W < 600 ? 1 : 0.7);
        S.look -= dx * k;
        S.lookP += dy * k * 0.8;
        const lim = mode === 'vista' ? 1.2 : 0.5;
        S.lookP = Math.min(lim, Math.max(-lim, S.lookP));
        S.idle = 0;
      }
    });
    const up = e => {
      const p = P.get(e.pointerId);
      P.delete(e.pointerId);
      if (p === sp) release();
    };
    for (const t of ['pointerup', 'pointercancel']) on(c, t, up);
    on(
      c,
      'wheel',
      e => {
        if (mode === 'vista') {
          const S = RT.camState;
          S.zoom = Math.min(4, Math.max(0.8, (S.zoom || 1) * Math.exp(-e.deltaY * 0.0012)));
        }
      },
      { passive: true }
    );
    on(c, 'contextmenu', e => e.preventDefault());
  };
  const held = {};
  const keys = () => {
    on(window, 'keydown', e => {
      if (e.repeat || e.metaKey || e.ctrlKey || (/INPUT/.test(e.target.tagName) && !/^Escape$/.test(e.key))) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      held[k] = 1;
      if (/^Arrow| $/.test(k)) e.preventDefault();
      if (mode === 'drive') {
        if (k === 'v') $('bEyes').click();
        else if (k === 'c') $('bView').click();
        else if (k === 'r') $('bRadio').click();
        else if (k === 'f') $('bSelf').click();
        else if (k === 'h') {
          RT.sound.horn(0.5);
          RT.hail();
        } else if (k === 'Enter' && offered) pullIn(offered);
        else if (k === 'Escape' || k === 'm') openMenu();
      } else if (mode === 'menu' && k === 'Escape') closeMenu();
      else if (mode === 'vista') {
        if (k === ' ' && $('card').classList.contains('off')) takePhoto();
        else if (k === 'Escape') leaveVista();
      }
      setKeys();
    });
    on(window, 'keyup', e => {
      delete held[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      setKeys();
    });
    on(window, 'blur', () => {
      for (const k in held) delete held[k];
      setKeys();
    });
  };
  const setKeys = () => {
    if (!window.RT || !RT.car) return;
    const I = RT.car.in,
      h = held;
    if (!sp) I.steer = (h.ArrowRight || h.d ? 1 : 0) - (h.ArrowLeft || h.a ? 1 : 0);
    I.gas = !!(h.ArrowUp || h.w) || $('pGas').classList.contains('down');
    I.brake = !!(h.ArrowDown || h.s || h[' ']) || $('pBrake').classList.contains('down');
  };

  /* ---------- every frame ---------- */
  let V = null,
    avg = 16,
    cool = 180,
    mph = -1;
  const draw = () => {
    RT.renderMirror(R, scene, cam);
    RT.fx.render(scene, cam);
  };
  const frame = now => {
    requestAnimationFrame(frame);
    if (document.hidden || gone) {
      last = now;
      return;
    }
    const raw = now - last;
    last = now;
    if (paused || mode === 'moving') return;
    const dt = Math.min(0.05, raw / 1000);
    if (dt <= 0) return;
    const c = RT.car;
    V = V || new THREE.Vector3();
    RT.U.uTime.value += dt;
    const n = Math.max(1, Math.ceil(dt / 0.017));
    for (let i = 0; i < n; i++) RT.stepCar(dt / n);
    RT.inTunnel = RT.TUNNELS.some(t => Math.abs((((c.d % RT.LOOP) + RT.LOOP) % RT.LOOP) - t) < 8);
    RT.updateGround(c.d, 2.2) || RT.updatePlants(c.d, 2.2) || RT.runJobs(2.2);
    RT.updateFeatures(c.d);
    RT.updateRails(c.d);
    RT.updateLOD(c.d);
    /* the hour follows the road unless you are holding it */
    if (mode === 'title') {
      since += dt;
      c.set = START.calm ? 0 : 5.5 * clamp01(since / 8);
      if (since > 62 && !START.calm) again();
    }
    lead *= Math.exp((-c.v * dt) / 420);
    want = studio
      ? studio.hour
      : (vistaHour ?? (RT.camState.title ? RT.camState.title.hour : (save.hold ?? RT.hourAt(c.d) + lead)));
    let diff = want - hour;
    if (studio || vistaHour !== null || save.hold !== null) diff = ((((diff + 12) % 24) + 24) % 24) - 12;
    else if (Math.abs(diff) > 12) ((hour += Math.round(diff / 24) * 24), (diff = want - hour));
    hour += Math.abs(diff) < 0.01 ? diff : diff * (1 - Math.exp(-(vistaHour !== null ? 7 : 2.4) * dt));
    V.set(c.x + Math.sin(c.phi) * 26, c.y, -c.d - Math.cos(c.phi) * 26);
    if (RT.camState.vista)
      V.set(
        (cam.position.x + c.x) / 2 - Math.sin(cam.rotation.y) * 18,
        c.y,
        (cam.position.z - c.d) / 2 - Math.cos(cam.rotation.y) * 18
      );
    RT.setHour(hour, V);
    RT.U.uFog.value.z = RT.baseY(c.d);
    const night = RT.light.night,
      t = RT.U.uTime.value;
    RT.showCar(dt, night, t);
    RT.stepCam(cam, dt, W / H);
    RT.forest.update(cam);
    RT.tickFeatures(t, dt, c);
    RT.tickHawks(t, dt, c.d, c.x, night);
    RT.stepTraffic(dt, night);
    RT.stepTrains(dt, c, cam, night);
    RT.stepDust(dt, 0.35 + 0.65 * (1 - night), H * PR);
    RT.stepAir(dt, cam, c, night, PR);
    RT.sound.update(dt, {
      train: RT.trains.heard,
      v: c.v,
      acc: c.acc,
      off: c.off,
      night,
      parked: c.parked,
      inside: c.view === 1 && mode === 'drive',
      tunnel: RT.inTunnel,
      blink: !!c.park && !c.parked,
      kind: RT.biome(c.d).a,
      water: Math.max(
        RT.weight(c.d, 2) * 0.8,
        RT.near(c.d, 2745, 380) * 0.4,
        c.parked && c.park && c.park.stop.id === 'horseshoe' ? 0.4 : 0
      )
    });
    draw();
    if (mode === 'drive') hud(dt, c);
    tune(raw);
    saveT += dt;
    if (mode === 'drive' || mode === 'vista') {
      save.d = c.d % (RT.LOOP * 1000);
      save.miles += c.v * dt;
      c.miles = save.miles;
    }
    if (saveT > 6) {
      saveT = 0;
      store();
    }
  };
  const hud = (dt, c) => {
    const s = Math.round(c.v * 2.23694);
    if (s !== mph) {
      mph = s;
      q('#speed span').textContent = s;
    }
    quiet += dt;
    if (quiet > 5 && !P.size) $('hud').classList.add('quiet');
    if (!c.park) {
      const nx = RT.nextStop(c.d),
        o = nx.dist < 440 && nx.dist > 30 + (c.v * c.v) / 4.8 ? nx.stop : null;
      if (o !== offered) {
        offered = o;
        if (o) q('#pull b').textContent = o.name;
        $('pull').classList.toggle('on', !!o);
      }
    }
  };
  /* keep it smooth on slower phones: give up a little at a time, first the last bit of sharpness, then the finest light in the air and fine shadows, then more sharpness,
   and only then the mirrors on wet road and the light in the air. If a step
   changes nothing, the phone is holding 30 frames by itself (low power mode), so put it back and leave things alone. The next visit starts near where this one ended */
  let trial = null,
    held30 = false,
    given = 0;
  const give = [
    () => PR > 2.6 && setPR(2.5),
    () => PR > 2.2 && setPR(2.1),
    () => RT.fx.level > 2 && setFx(2),
    () => PR > 1.8 && setPR(1.75),
    () =>
      RT.sky.size > 1024 &&
      (() => {
        const o = RT.sky.size;
        RT.setShadows(1024);
        return () => RT.setShadows(o);
      })(),
    () => PR > 1.45 && setPR(1.4),
    () => RT.fx.level > 1 && setFx(1),
    () =>
      RT.detail > 0.6 &&
      (() => {
        RT.detail = 0.6;
        return () => {
          RT.detail = 1;
        };
      })(),
    () => PR > 1.05 && setPR(1),
    () => RT.fx.level > 0 && setFx(0),
    () => PR > 0.8 && setPR(0.8)
  ];
  const setPR = v => {
      const o = PR;
      PR = v;
      size();
      return () => {
        PR = o;
        size();
      };
    },
    setFx = l => {
      const o = RT.fx.level;
      RT.fx.set(l);
      return () => RT.fx.set(o);
    };
  const tune = ms => {
    if (ms > 250) return;
    avg += (ms - avg) * 0.05;
    if (--cool > 0) return;
    cool = 60;
    if (trial) {
      if (avg > trial.avg * 0.94) {
        trial.undo();
        held30 = true;
        save.fit.n = given - 1;
        cool = 240;
      }
      trial = null;
      return;
    }
    if ((held30 && avg < 40) || avg < 21) return;
    let undo = null;
    while (given < give.length && !undo) undo = give[given++]();
    save.fit = { n: given, dpr: window.devicePixelRatio };
    if (undo) {
      trial = { avg, undo };
      cool = 130;
    }
  };

  /* the page can be updated while it is open: come back to the same place on the road */
  const go = data => {
    if (go.done) return;
    go.done = true;
    boot(data || {});
  };
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot)
    hot.snapshot(() => ({
      d: window.RT && RT.car ? RT.car.d : null,
      mode: mode === 'drive' || mode === 'vista' ? 'drive' : 'title'
    }));
  if (hot && hot.ready) {
    hot.ready(go);
    setTimeout(() => go({}), 1200);
  } else go(hot && hot.data);
  window.RTgame = {
    begin,
    goState,
    openVista,
    draw,
    set waited(v) {
      since = v;
    },
    get mode() {
      return mode;
    },
    get state() {
      return { hour, want, PR, avg, W, H };
    },
    save
  };
})();
