'use strict';
/* car.js: how the car drives, the cameras, the odd car coming the other way, and dust. */
(() => {
  const {
    T,
    clamp,
    lerp,
    ss,
    damp,
    mod,
    n1,
    lin,
    rng,
    TAU,
    DEG,
    U,
    Build,
    roadX,
    roadY,
    roadT,
    roadC,
    roadBank,
    groundAt,
    SPEC,
    cu,
    halo,
    glowTex,
    blobMat
  } = RT;

  /* ---------- state ---------- */
  const car = (RT.car = {
    d: 0,
    x: 0,
    u: 1.9,
    phi: 0,
    v: 0,
    set: 24.6,
    steer: 0,
    in: { steer: 0, gas: false, brake: false },
    ut: 1.9,
    auto: false,
    help: true,
    parked: false,
    park: null,
    roll: 0,
    pitch: 0,
    y: 0,
    lat: 0,
    acc: 0,
    off: 0,
    wheelA: 0,
    odo: 0,
    type: 'wagon',
    paint: 0x2b9c94,
    roof: 0xf3ead6,
    view: 0,
    lights: 0,
    brake: 0,
    blink: 0,
    bump: 0
  });
  let model = null,
    shadow = null,
    cabin = { g: new T.Group(), tick() {} },
    scene = null;
  /* the inside of the car comes in a file of its own, and is built when it is first needed. Until then the driver looks out over the bonnet alone */
  const EMPTY = { g: new T.Group(), tick() {} },
    bin = g => {
      g.removeFromParent();
      g.traverse(o => o.geometry && o.geometry.dispose());
    };
  RT.fitCabin = () => {
    const n = car.type + '-in';
    if (cabin.g.parent) bin(cabin.g);
    cabin = EMPTY;
    if (!RT.models[n]) {
      RT.loadModel(n)
        .then(() => {
          if (cabin === EMPTY && car.type + '-in' === n) RT.fitCabin();
        })
        .catch(() => {});
      return;
    }
    cabin = RT.makeCabin(car.type, car.paint, car.roof);
    cabin.g.visible = false;
    model.body.add(cabin.g);
    RT.warm && RT.warm(cabin.g);
  };
  RT.dressCar = (type, paint, roof, later) => {
    car.type = type;
    car.paint = paint;
    car.roof = roof;
    if (model) {
      scene.remove(model.g);
      RT.uncast(shadow);
      bin(model.g);
    }
    cabin = EMPTY;
    car.model = model = RT.buildCar(type, paint, roof, cu);
    const me = model;
    shadow = RT.casts(me.far, { geo: me.dark, tile: 0, on: () => me.g.visible });
    scene.add(model.g);
    if (!later) RT.fitCabin();
  };
  RT.seatReady = () => cabin !== EMPTY;
  RT.placeCar = (d, v = 0) => {
    car.d = d;
    car.u = car.ut = 1.9;
    car.phi = roadT(d);
    car.x = roadX(d) + car.u / Math.cos(car.phi);
    car.v = v;
    car.steer = 0;
    car.parked = false;
    car.park = null;
    car.roll = car.pitch = 0;
    car.y = groundAt(d, car.u);
    cam.snap = true;
  };
  const curveAhead = (d, v) => {
    let k = 0;
    for (let i = 0; i < 6; i++) k = Math.max(k, Math.abs(roadC(d + 6 + i * (5 + v * 0.55))) * (1 - i * 0.05));
    return k;
  };
  RT.stepCar = dt => {
    const c = car,
      I = c.in;
    const th = roadT(c.d),
      hands = c.auto || !!c.park;
    /* speed: gas and brake move the cruise setting; let go and it holds */
    const comfy = Math.sqrt((hands || c.help ? 5.2 : 9) / Math.max(curveAhead(c.d, c.v), 1e-4));
    let want = Math.min(c.set, hands || (c.help && !I.gas) ? comfy : 99),
      a = 0;
    c.brake = 0;
    if (c.park) {
      const s = c.park.d - c.d;
      if (s < 0.25 && c.v < 0.5) {
        c.v = 0;
        if (!c.parked) {
          c.parked = true;
          RT.onPark && RT.onPark(c.park);
        }
      } else want = Math.min(want, Math.sqrt(Math.max(0, 2 * 2.3 * (s - 0.1))) + 0.12);
    }
    if (c.parked) {
      a = 0;
      c.v = 0;
    } else if (I.brake && !hands) {
      a = -7.5;
      c.set = Math.max(0, Math.min(c.set, c.v));
      c.brake = 1;
    } else if (I.gas && !hands) {
      a = lerp(5.2, 1.1, clamp(c.v / 40));
      c.set = Math.max(c.v, 3);
    } else {
      a = clamp((want - c.v) * 1.1, -4.6, 3.0);
      if (c.park) {
        const s = c.park.d - c.d,
          need = (c.v * c.v) / (2 * Math.max(s - 0.15, 0.06));
        if (need > 1.8 || s < 0.3) a = -Math.min(need, 7);
      }
      if (a < -1.4) c.brake = 1;
    }
    c.off = ss(4.5, 5.6, Math.abs(c.u));
    if (c.off > 0 && c.v > 13 && !c.park) a -= 5 * c.off;
    c.v = clamp(c.v + a * dt, 0, 42);
    if (I.brake && c.v < 0.15) {
      c.v = 0;
      c.set = 0;
    }
    c.acc = damp(c.acc, a, 5, dt);
    /* steering: with help on you choose where in the road to be and the car follows the bends */
    c.steer = damp(c.steer, hands ? 0 : I.steer, 9, dt);
    const v = c.v,
      edge = RT.edgeAt(c.d);
    if (c.merge && !c.park) {
      c.ut = damp(c.ut, 1.85, 0.8, dt);
      if (Math.abs(c.u - 1.85) < 0.35) c.merge = false;
    } else if (hands) c.ut = c.park ? lerp(1.9, 9.2, ss(74, 26, c.park.d - c.d)) : damp(c.ut, 1.85, 0.8, dt);
    else {
      c.ut = clamp(c.ut + c.steer * (1.8 + v * 0.135) * dt, -edge, edge);
      if (Math.abs(c.steer) < 0.04 && v > 2 && c.help)
        c.ut = damp(c.ut, c.ut > -0.35 ? 1.85 : -1.85, Math.abs(c.ut) < 4.4 ? 0.22 : 0.5, dt);
    }
    const Ld = 5 + v * 0.62,
      da = c.d + Ld * Math.cos(th),
      ta = roadT(da),
      tx = roadX(da) + (c.ut + c.steer * v * 0.05) / Math.cos(ta),
      al = Math.atan2(tx - c.x, da - c.d) - c.phi,
      kF = (2 * Math.sin(al)) / Ld;
    let kM = c.steer * Math.min(1 / 11, 6.2 / (v * v + 20));
    const lim = Math.abs(c.u) > edge - 0.6 && Math.sign(kM - 1e-9) === Math.sign(c.u) ? 1 : 0;
    if (lim) kM = kF;
    kM += clamp((th - c.phi) * 0.01, -0.004, 0.004) * (1 - Math.abs(c.steer));
    const k = hands || c.help ? kF : Math.abs(c.u) > edge ? kF : kM;
    c.phi += v * k * dt;
    c.phi = clamp(c.phi, th - 0.75, th + 0.75);
    c.x += Math.sin(c.phi) * v * dt;
    const dd = Math.cos(c.phi) * v * dt;
    c.d += dd;
    c.odo += v * dt;
    c.u = (c.x - roadX(c.d)) * Math.cos(roadT(c.d));
    if (!c.help && !hands) c.ut = c.u;
    c.k = damp(c.k || 0, k, 10, dt);
    c.lat = v * v * c.k;
    /* sit on the ground */
    const L = car.model.S,
      zf = -L.ax[0],
      zr = L.ax[1],
      cs = Math.cos(c.phi - roadT(c.d)),
      sn = Math.sin(c.phi - roadT(c.d)),
      ct = Math.cos(roadT(c.d));
    const hAt = (f, s) => groundAt(c.d + f * cs * ct, c.u + f * sn + s * cs);
    const fl = hAt(zf, -0.8),
      fr = hAt(zf, 0.8),
      bl = hAt(-zr, -0.8),
      br = hAt(-zr, 0.8);
    const rough = c.off * Math.min(1, v / 14);
    c.bump =
      rough * (n1(c.odo * 0.9) * 0.045 + n1(c.odo * 2.3) * 0.02) + 0.004 * n1(c.odo * 0.35) * Math.min(1, v / 20);
    const y = (fl + fr + bl + br) / 4 + c.bump,
      p = Math.atan2((fl + fr - bl - br) / 2, zf + zr),
      r = Math.atan2((fr + br - fl - bl) / 2, 1.6);
    c.y = Math.abs(y - c.y) > 1.5 ? y : damp(c.y, y, 22, dt);
    c.gp = damp(c.gp || 0, p, 14, dt);
    c.gr = damp(c.gr || 0, r, 14, dt);
    c.pitch = damp(c.pitch, clamp(c.acc * 0.0085, -0.05, 0.035) + rough * n1(c.odo * 1.1 + 7) * 0.02, 6, dt);
    c.roll = damp(c.roll, clamp(-c.lat * 0.0085, -0.07, 0.07) + rough * n1(c.odo * 0.8 + 3) * 0.025, 6, dt);
    c.wheelA -= (v * dt) / L.wheel;
  };
  /* how far off the centre line you can wander: less beside drops, water and rock */
  RT.edgeAt = d => {
    const m = mod(d, RT.LOOP);
    let e = 8.2;
    if (m > 4600 && m < 9100) e = 5.6;
    else if (m > 9100 && m < 13000) e = 7.2;
    for (const t of RT.TUNNELS) if (Math.abs(m - t) < 40) e = 4.6;
    return e;
  };

  const Q = new T.Quaternion(),
    E = new T.Euler(),
    Vf = new T.Vector3();
  RT.showCar = (dt, night, t) => {
    const c = car,
      m = model;
    {
      const b = RT.biome(c.d),
        q = RT.dustC;
      RT.dustNow = RT.mixc(q[b.a], q[b.b], b.t);
    }
    m.g.position.set(c.x, c.y, -c.d);
    E.set(c.gp || 0, -c.phi, -(c.gr || 0), 'YXZ');
    m.g.quaternion.setFromEuler(E);
    m.body.rotation.set(c.pitch, 0, c.roll);
    m.body.position.y = -Math.abs(c.roll) * 0.12;
    const st = clamp((c.k || 0) * 2.75 * 1.4, -0.5, 0.5);
    m.wheels.forEach((w, i) => {
      w.rotation.y = i < 2 ? -st : 0;
      w.children[0].rotation.x = c.wheelA;
    });
    c.lights = damp(c.lights, !c.parked && (night > 0.1 || RT.inTunnel) ? 1 : 0, 3, dt);
    cu.uTail.value = c.lights;
    cu.uBrake.value = damp(cu.uBrake.value, c.brake, 14, dt);
    cu.uLamp.value = c.lights;
    for (const h of m.tails) {
      h.material.opacity = (c.lights * 0.3 + cu.uBrake.value * 0.55) * (0.35 + 0.65 * night);
      h.visible = h.material.opacity > 0.02 && !cabin.g.visible;
    }
    for (const h of m.heads) {
      h.visible = c.lights > 0.05 && RT.camFront;
      h.material.opacity = c.lights * 0.8;
    }
    m.blob.material.opacity = 0.72 * (1 - 0.3 * night);
    const f = Vf.set(Math.sin(c.phi), Math.sin(c.gp || 0) - 0.055, -Math.cos(c.phi)).normalize();
    U.uHeadI.value = c.lights * lerp(1.1, 6, night);
    U.uHeadP.value.set(c.x + f.x * 2.2, c.y + 0.85, -c.d + f.z * 2.2);
    U.uHeadD.value.copy(f);
    if (cabin.g.visible) cabin.tick(c, dt, t, m.body);
  };

  /* ---------- cameras ---------- */
  const VIEWS = (RT.VIEWS = ['Behind', 'Driver', 'High', 'Film']);
  const cam = (RT.camState = {
    yaw: 0,
    pitch: 0,
    look: 0,
    lookP: 0,
    idle: 9,
    h: 0,
    snap: true,
    p: new T.Vector3(),
    film: 0,
    shot: 0,
    seed: 1,
    mix: 1,
    from: new T.Vector3(),
    fromCar: new T.Vector3(),
    fromQ: new T.Quaternion(),
    vista: null,
    fov: 60,
    sh: 0,
    fromS: 0,
    glide: 1.5,
    tt: 0
  });
  const A = new T.Vector3(),
    Bv = new T.Vector3(),
    Qa = new T.Quaternion(),
    Cm = new T.Matrix4(),
    UP = new T.Vector3(0, 1, 0);
  const rnd = rng(11);
  const SHOTS = [
    (c, t, s) => ({ off: [2.6 * s, 0.75, 4.2 - t * 0.16], at: [-0.2 * s, 0.9, -5], fov: 58 }),
    (c, t, s) => ({ off: [9 * s, 3 + t * 0.12, -9 + t * 1.1], at: [0, 0.9, 0], fov: 46 }),
    (c, t, s) => ({ off: [-5 * s + t * 0.7 * s, 13 + t * 0.5, 20], at: [0, 1, -26], fov: 60 }),
    (c, t, s) => ({ off: [1.5 * s, 0.5, -4.9], at: [-0.3 * s, 1.0, 12], fov: 58, front: 1 }),
    (c, t, s) => ({ off: [-34 * s, 9 + t * 0.3, -26 + t * 2.2], at: [0, 1, -4], fov: 34 }),
    (c, t, s) => ({ off: [0, 2.4 + t * 0.06, 7.6], at: [0, 1.4, -10], fov: 60 })
  ];
  RT.stepCam = (camera, dt, aspect) => {
    const c = car,
      tall = aspect < 0.8,
      th = roadT(c.d + 14 + c.v * 0.5);
    cam.idle += dt;
    if (cam.idle > 2.2 && !cam.vista) {
      cam.look = damp(cam.look, 0, 1.6, dt);
      cam.lookP = damp(cam.lookP, 0, 1.6, dt);
    }
    cam.h = cam.snap ? c.phi : damp(cam.h, lerp(c.phi, th, 0.38), 4.2, dt);
    let fov = 60,
      sh = 0;
    const view = cam.vista || cam.title || cam.garage ? -1 : c.view;
    cam.t = (cam.t || 0) + dt;
    cabin.g.visible = view === 1;
    model.blob.visible = view !== 1;
    cu.uIn.value = view === 1 ? 1 : 0;
    RT.camFront = false;
    const ph = cam.h + cam.look;
    if (cam.vista) {
      const v0 = cam.vista,
        v = tall && v0.tall ? Object.assign({}, v0, v0.tall) : v0,
        D = v.D,
        x = RT.worldX(D, v.u),
        y = Math.max(RT.plainH(D, v.u) + v.up, v.flat ? roadY(D) + v.up : -1e9);
      A.set(x, y, -D);
      const yw = roadT(D) + v.yaw * DEG + cam.look,
        p = clamp(v.pitch * DEG + cam.lookP, -1.3, 1.1);
      Qa.setFromEuler(E.set(p, -yw, 0, 'YXZ'));
      fov = v.fov / (v0.zoom || cam.zoom || 1);
      if (tall) fov = Math.min(fov * 1.1, 92);
      RT.camFront = true;
    } else if (cam.garage) {
      const a = cam.h + (cam.side || 1) * (0.62 + Math.sin(cam.t * 0.16) * 0.4) + cam.look * 1.8,
        D = tall ? 11.6 : 8.6;
      A.set(c.x + Math.sin(a) * D, c.y + 1.55 + cam.lookP * 2, -c.d - Math.cos(a) * D);
      const gy = groundNear(A) + 0.5;
      if (A.y < gy) A.y = gy;
      Bv.set(c.x, c.y + (tall ? -0.55 : -0.1), -c.d);
      Cm.lookAt(A, Bv, UP);
      Qa.setFromRotationMatrix(Cm);
      if (aspect > 1.4) Qa.premultiply(Q.setFromAxisAngle(UP, -0.17));
      fov = tall ? 54 : 40;
      RT.camFront = true;
    }
    /* the start screen: the same lens and the same crop as its still picture, drifting along the road behind the car */
    else if (cam.title) {
      const s = cam.title,
        wide = aspect >= 0.95,
        v = wide ? Object.assign({}, s, s.wide) : s,
        a0 = wide ? START.WIDE : START.TALL,
        D = c.d - v.back;
      cam.tt = (cam.tt || 0) + dt;
      A.set(RT.worldX(D, v.u), Math.max(RT.plainH(D, v.u), groundAt(D, v.u)) + v.up, -D);
      const sw = START.calm ? 0 : 1,
        q = cam.tt;
      Qa.setFromEuler(
        E.set(
          v.pitch * DEG + sw * Math.sin(q * 0.13) * 0.004,
          -(roadT(D + 8) + v.yaw * DEG + sw * Math.sin(q * 0.1) * 0.014),
          0,
          'YXZ'
        )
      );
      fov = v.fov;
      sh = START.up / innerHeight;
      if (aspect > a0) {
        fov = (2 * Math.atan((Math.tan((fov * DEG) / 2) * a0) / aspect)) / DEG;
        sh += (aspect / a0 - 1) / 2;
      }
      RT.camFront = false;
    }
    /* the driver's own eyes. The lens is shifted rather than tipped, so pillars and doors stay upright while the dashboard comes into the picture */
    else if (view === 1) {
      cam.look = clamp(cam.look, -1.95, 1.95);
      const s = SPEC[c.type].seat,
        e = s.eye,
        w = ss(0.62, 1.25, aspect),
        T0 = s.tall[0] + 0.075 * ss(0.56, 0.47, aspect),
        t = lerp(T0, s.wide[0], w),
        b = lerp(T0 - clamp((2 * s.tall[1]) / Math.min(aspect, 0.62), 1.34, 1.76), s.wide[1], w);
      model.g.updateMatrixWorld(true);
      /* the head gives a little: back when the car pulls away, forward when it slows, outwards in a bend */
      A.set(
        e[0] - clamp(c.lat * 0.004, -0.03, 0.03),
        e[1] + c.bump * 0.25,
        e[2] + clamp(c.acc * 0.006, -0.035, 0.018)
      ).applyMatrix4(model.body.matrixWorld);
      Qa.setFromEuler(
        E.set(
          (c.gp || 0) * 0.6 + c.pitch * 0.3 + cam.lookP,
          -(lerp(c.phi, cam.h, 0.5) + cam.look),
          -(c.gr || 0) * 0.5 + c.roll * 0.3,
          'YXZ'
        )
      );
      fov = (2 * Math.atan((t - b) / 2)) / DEG;
      sh = -(t + b) / 2 / (t - b);
    } else if (view === 3) {
      cam.film += dt;
      if (cam.film > 11 || cam.snap) {
        cam.film = 0;
        cam.shot = cam.snap ? 5 : (cam.shot + 1 + Math.floor(rnd() * 4)) % SHOTS.length;
        cam.seed = rnd() < 0.5 ? -1 : 1;
      }
      const s = SHOTS[cam.shot](c, cam.film, cam.seed),
        cs = Math.cos(cam.h),
        sn = Math.sin(cam.h),
        k = tall ? 1.15 : 1;
      const w = (o, V) => V.set(c.x + (o[0] * cs - o[2] * sn) * k, c.y + o[1], -c.d + (o[0] * sn + o[2] * cs) * k);
      w(s.off, A);
      const gy = groundNear(A) + 0.55;
      if (A.y < gy) A.y = gy;
      w(s.at, Bv);
      Bv.y += 0.2;
      Cm.lookAt(A, Bv, UP);
      Qa.setFromRotationMatrix(Cm);
      if (cam.look || cam.lookP) {
        Qa.premultiply(Q.setFromAxisAngle(UP, -cam.look));
      }
      fov = s.fov * (tall ? 1.22 : 1);
      RT.camFront = !!s.front || cam.shot === 1 || cam.shot === 4;
    } else {
      /* the camera rides high behind the car, so the road is clear ahead of the roof; it ducks for tunnels */
      const hi = view === 2,
        B = c.type === 'camper' ? 0.7 : c.type === 'sedan' ? -0.5 : 0;
      let D = (hi ? 27 : tall ? 11.4 : 10.2) + c.v * 0.03,
        H = (hi ? 17 : tall ? 6.3 : 5.5) + B,
        pt = hi ? -0.4 : tall ? -0.185 : -0.2;
      const m = mod(c.d - D * 0.5, RT.LOOP);
      let tn = 0;
      for (const q of RT.TUNNELS) tn = Math.max(tn, ss(46, 20, Math.abs(m - q)));
      if (tn) {
        D = lerp(D, 9.4, tn);
        H = lerp(H, 3.6 + B * 0.5, tn);
        pt = lerp(pt, -0.05, tn);
      }
      pt += cam.lookP;
      const cp = Math.cos(cam.lookP * 0.8),
        up = Math.sin(-cam.lookP * 0.8);
      A.set(c.x - Math.sin(ph) * D * cp, c.y + H + D * up + (c.gp || 0) * -D * 0.55, -c.d + Math.cos(ph) * D * cp);
      const gy = groundNear(A) + 1.6;
      if (A.y < gy) A.y = gy;
      Qa.setFromEuler(E.set(pt + (c.gp || 0) * 0.6, -ph, c.roll * -0.18 - (c.gr || 0) * 0.12, 'YXZ'));
      fov = (tall ? 64 : 52) + c.v * 0.12;
    }
    if (cam.snap) {
      cam.mix = 1;
      cam.snap = false;
    }
    if (cam.mix < 1) {
      cam.mix = Math.min(1, cam.mix + dt / cam.glide);
      const k = ss(0, 1, cam.mix);
      Bv.set(c.x, c.y, -c.d).sub(cam.fromCar).add(cam.from);
      A.lerpVectors(Bv, A, k);
      /* the glide travels along with the car */ Qa.slerpQuaternions(cam.fromQ, Qa.clone(), k);
      fov = lerp(cam.fromF, fov, k);
      sh = lerp(cam.fromS, sh, k);
    }
    if (c.off > 0 && !cam.vista) A.y += c.bump * 0.5;
    camera.position.copy(A);
    camera.quaternion.copy(Qa);
    if (Math.abs(camera.fov - fov) > 0.02 || cam.asp !== aspect || Math.abs(cam.sh - sh) > 1e-4) {
      camera.fov = fov;
      camera.aspect = cam.asp = aspect;
      cam.sh = sh;
      if (sh) camera.setViewOffset(aspect, 1, 0, sh, aspect, 1);
      else if (camera.view) camera.clearViewOffset();
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  };
  RT.glideCam = (camera, secs = 1.5) => {
    cam.glide = secs;
    cam.fromS = cam.sh;
    cam.fromCar.set(car.x, car.y, -car.d);
    cam.from.copy(camera.position);
    cam.fromQ.copy(camera.quaternion);
    cam.fromF = camera.fov;
    cam.mix = 0;
  };
  const groundNear = v => {
    const d = -v.z,
      u = (v.x - roadX(d)) * Math.cos(roadT(d));
    return groundAt(d, u);
  };

  /* ---------- now and then somebody comes the other way ---------- */
  const others = [];
  const PAINTS = [
    [0xb8402c, 0xb8402c],
    [0xe6dfcf, 0xe6dfcf],
    [0x3a5f7d, 0xf0e7d3],
    [0x6d7f5a, 0xf0e7d3],
    [0xc9ced2, 0xc9ced2],
    [0xd59a35, 0xf5eeda],
    [0x24303f, 0x24303f]
  ];
  const ou = { uTail: { value: 0 }, uBrake: { value: 0 }, uLamp: { value: 0 } };
  const truck = () => {
    const o = RT.buildCar('wagon', 0xa8321f, 0xf0e7d3, ou);
    o.tow = RT.makeTrailer(ou);
    o.g.add(o.tow.g);
    o.long = 8.2;
    return o;
  };
  RT.traffic = { on: true, wait: 9, cars: others };
  /* one more car for the road, up to four. They are built ahead of time, one by one, so that nothing has to stop for them later */
  const hire = () => {
    const i = others.length,
      k = ['sedan', 'camper', 'wagon', 'sedan'][i];
    if (!k || !RT.models[k + '-lite'] || !RT.models['trailer-lite']) return null;
    const p = PAINTS[Math.floor(rnd() * PAINTS.length)],
      o = i === 2 ? truck() : RT.buildCar(k, p[0], p[1], ou);
    o.g.visible = false;
    others.push(o);
    scene.add(o.g);
    RT.warm && RT.warm(o.g);
    const on = () => o.on,
      t = RT.casts(o.far, { geo: o.dark, tile: 1, on });
    if (o.tow) {
      t.userData.long = o.long;
      RT.casts(o.tow.far, { geo: o.tow.dark, tile: 1, on }).userData.tow = t;
    }
    return o;
  };
  RT.hireCars = function* () {
    while (hire()) yield;
  };
  RT.stepTraffic = (dt, night) => {
    const Tn = RT.traffic,
      c = car;
    ou.uLamp.value = ss(0.05, 0.25, night);
    ou.uTail.value = ou.uLamp.value;
    Tn.wait -= dt * clamp(c.v / 15, 0.2, 1.3);
    if (Tn.on && Tn.wait < 0 && !c.parked) {
      const o = others.find(q => !q.on) || hire();
      if (o) {
        o.on = true;
        o.d = c.d + 1500;
        o.v = 21 + 5 * rnd();
        o.u = -1.85;
        o.passed = false;
        o.g.visible = true;
      }
      Tn.wait = 13 + 26 * rnd();
    }
    const lamp = RT.fx.lamps[1];
    let near = 420;
    lamp.p.w = 0;
    for (const o of others) {
      if (!o.on) continue;
      o.d -= o.v * Math.cos(roadT(o.d)) * dt;
      const gap = o.d - c.d,
        tight = gap > 0 && gap < 90 && c.u < 0.7;
      o.u = damp(o.u, tight ? -5.6 : -1.85, 1.6, dt);
      if (tight && !o.beep && gap < 70) {
        o.beep = true;
        RT.sound && RT.sound.horn(0.35, 1.12);
      }
      if (gap < 0) o.beep = false;
      const th = roadT(o.d),
        x = roadX(o.d) + o.u / Math.cos(th),
        g = ((roadY(o.d + 3) - roadY(o.d - 3)) / 6) * Math.cos(th);
      o.g.position.set(x, roadY(o.d) - roadBank(o.d) * o.u, -o.d);
      o.g.rotation.set(Math.atan(-g), Math.PI - th, 0, 'YXZ');
      if (gap > -8 && gap < near && ou.uLamp.value > 0.02) {
        /* the nearest pair of headlights shows in the air */
        near = gap;
        lamp.p.set(x - Math.sin(th) * 2.3, o.g.position.y + 0.75, -o.d + Math.cos(th) * 2.3, ou.uLamp.value * 3);
        lamp.d.set(-Math.sin(th), -0.035, Math.cos(th), 0.93);
      }
      for (const w of o.wheels) w.children[0].rotation.x -= (o.v * dt) / 0.36;
      for (const h of o.heads) {
        h.visible = ou.uLamp.value > 0.02;
        h.material.opacity = ou.uLamp.value * 0.7;
        h.scale.setScalar(1.2 + clamp(gap / 260) * 3);
      }
      for (const h of o.tails) h.visible = false;
      if (!o.passed && gap < 9) {
        o.passed = true;
        RT.sound && RT.sound.whoosh(clamp((o.v + c.v) / 50), o.long ? 1.6 : 1);
      }
      if (gap < -160 || gap > 2600) {
        o.on = false;
        o.g.visible = false;
      }
    }
  };
  RT.clearTraffic = () => {
    for (const o of others) {
      o.on = false;
      o.g.visible = false;
    }
    RT.traffic.wait = 6;
  };

  /* ---------- dust behind the wheels on gravel ---------- */
  const DN = 60,
    dust = { i: 0, p: null, a: [] };
  const makeDust = () => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(DN * 3), 3));
    g.setAttribute('aL', new T.BufferAttribute(new Float32Array(DN * 2), 2));
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uC: { value: new T.Vector3(0.7, 0.6, 0.5) },
        uA: { value: 0.5 },
        uPR: { value: 1 },
        uH: { value: 800 }
      },
      vertexShader:
        'attribute vec2 aL; varying float vA; uniform float uH; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; vA=aL.x; gl_PointSize=min(aL.y*uH/max(-m.z,.5),220.); }',
      fragmentShader:
        'varying float vA; uniform vec3 uC; uniform float uA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uC,vA*(1.-smoothstep(.1,1.,r))*uA); }'
    });
    dust.p = RT.unseen(new T.Points(g, m));
    dust.p.frustumCulled = false;
    dust.p.renderOrder = 3;
    for (let i = 0; i < DN; i++) dust.a.push({ l: 0 });
    scene.add(dust.p);
  };
  RT.stepDust = (dt, light, h) => {
    const c = car;
    /* on wet road the tyres throw up a little spray instead */
    const spray = c.off < 0.1 && !c.parked ? (RT.wetHere || 0) * clamp((c.v - 7) / 17) : 0;
    dust.t = (dust.t || 0) + dt * (c.off * Math.min(1, c.v / 10) * 42 + spray * 34);
    const b = RT.biome(c.d),
      kd = b.t > 0.5 ? b.b : b.a,
      col = [
        [0.62, 0.54, 0.42],
        [0.6, 0.56, 0.52],
        [0.74, 0.45, 0.3],
        [0.76, 0.52, 0.38],
        [0.8, 0.6, 0.44],
        [0.76, 0.42, 0.26],
        [0.74, 0.6, 0.44]
      ][kd];
    if (spray > 0) {
      const m = U.uMid.value,
        z = U.uHor.value;
      dust.p.material.uniforms.uC.value.set((m.x + z.x) * 0.45, (m.y + z.y) * 0.45, (m.z + z.z) * 0.45);
      dust.p.material.uniforms.uA.value = 0.17;
    } else {
      dust.p.material.uniforms.uC.value.set(col[0] * light, col[1] * light, col[2] * light);
      dust.p.material.uniforms.uA.value = 0.5;
    }
    dust.p.material.uniforms.uH.value = h;
    while (dust.t > 1) {
      dust.t--;
      const q = dust.a[(dust.i = (dust.i + 1) % DN)],
        s = rnd() < 0.5 ? -0.8 : 0.8;
      q.l = q.L = (1.1 + rnd() * 0.8) * (spray > 0 ? 0.5 : 1);
      q.x = c.x + Math.cos(c.phi) * s - Math.sin(c.phi) * 1.4;
      q.y = c.y + 0.15;
      q.z = -c.d + Math.sin(c.phi) * s + Math.cos(c.phi) * 1.4;
      q.vx = (rnd() - 0.5) * 1.4 + Math.sin(c.phi) * c.v * 0.25;
      q.vz = (rnd() - 0.5) * 1.4 - Math.cos(c.phi) * c.v * 0.25;
      q.s = 0.5 + rnd() * 0.5;
    }
    const P2 = dust.p.geometry.attributes.position,
      L2 = dust.p.geometry.attributes.aL;
    let any = false;
    dust.a.forEach((q, i) => {
      if (q.l > 0) {
        any = true;
        q.l -= dt;
        q.x += q.vx * dt;
        q.z += q.vz * dt;
        q.y += 0.5 * dt;
        q.vx *= 1 - 1.6 * dt;
        q.vz *= 1 - 1.6 * dt;
        P2.setXYZ(i, q.x, q.y, q.z);
        const t = q.l / q.L;
        L2.setXY(i, Math.max(0, t * (1 - t) * 3), q.s * (1 + (1 - t) * 2.4));
      } else L2.setXY(i, 0, 0);
    });
    dust.p.visible = any;
    P2.needsUpdate = L2.needsUpdate = true;
  };

  RT.makeCar = sc => {
    scene = sc;
    RT.dressCar(car.type, car.paint, car.roof, !RT.models[car.type + '-in']);
    makeDust();
  };
  RT.SPEC = SPEC;
  RT.halo = halo;
  RT.glowTex = glowTex;
})();
