'use strict';
/* mirror.js: still water and wet road. When either is near, the world is drawn once more as seen from under its surface, and the surface shows that picture:
   sharp in a pool, smeared on damp asphalt. This file also knows where on the trip it has just rained. */
(() => {
  const { T, U, ss, mod, LOOP, roadX, roadY, roadT, roadBank } = RT;

  /* ---------- where it has just rained: from, to (trip metres) and how much ---------- */
  const WET = (RT.WET = [
    [-430, 1660, 0.92] /* the aspen valley, first thing in the morning */,
    [3560, 5100, 0.8] /* climbing towards the pass */,
    [14330, 15650, 0.85] /* an afternoon shower before Bryce */,
    [20180, 21420, 0.95] /* Monument Valley at sunset */,
    [21880, 23100, 1],
    [26120, 27480, 1] /* past the motel and the diner at night */
  ]);
  const RAMP = 190;
  /* and in the car picker someone has hosed down the street, as they do for films: wet asphalt shows off a car */
  const hose = { d: 0, k: 0, t: 0 };
  const seated = () => RT.car.view === 1 && !(RT.camState.vista || RT.camState.title || RT.camState.garage);
  RT.wetAt = d => {
    let w = hose.k * ss(75, 30, Math.abs(d - hose.d));
    for (const [a, b, k] of WET) {
      const x = mod(d - a, LOOP),
        L = b - a;
      if (x < L) w = Math.max(w, k * ss(0, RAMP, x) * ss(L, L - RAMP, x));
    }
    return w;
  };
  /* the shaders are told about one stretch at a time: the one you are on, or the next */
  RT.stepWet = d => {
    let best = null,
      gap = 1e9;
    for (const q of WET) {
      const x = mod(d - q[0], LOOP),
        L = q[1] - q[0],
        g = x < L + 200 ? 0 : LOOP - x;
      if (g < gap) {
        gap = g;
        best = [d - x + (x < L + 200 ? 0 : LOOP), L, q[2]];
      }
    }
    U.uWet.value.set(best[0], best[0] + best[1], RAMP, gap < 2600 ? best[2] : 0);
    const dt = Math.min(0.1, Math.max(0, U.uTime.value - hose.t));
    hose.t = U.uTime.value;
    if (RT.camState && RT.camState.garage) {
      hose.d = d;
      hose.k = Math.min(1, hose.k + dt * 1.4);
    } else hose.k = Math.max(0, hose.k - dt * 0.8);
    if (hose.k > 0 && RT.wetAt(d) <= hose.k) U.uWet.value.set(hose.d - 75, hose.d + 75, 45, hose.k);
    RT.wetHere = RT.wetAt(d);
  };

  /* ---------- the second picture ---------- */
  Object.assign(U, {
    uWet: { value: new T.Vector4(0, 1, 1, 0) },
    tMir: { value: null },
    uMir: { value: new T.Matrix4() },
    uMirK: {
      value: new T.Vector4(0, 0, 0, 0)
    } /* a dot across, a dot down, how many halvings, how much the road shows of it */
  });
  /* how wet the road is at this place: 0 dry to 1 */
  RT.RAIN = `uniform vec4 uWet; float rtWet(float z){ return uWet.w<=0.?0.:uWet.w*rtSs(uWet.x,uWet.x+uWet.z,-z)*rtSs(uWet.y,uWet.y-uWet.z,-z); }`;
  RT.MIRROR = `uniform mediump sampler2D tMir; uniform mat4 uMir; uniform vec4 uMirK;
/* what a wet surface shows at this spot. bump shifts the picture, blur smears it, much more up and down than sideways, as on real asphalt */
vec3 rtMirror(vec3 p,vec2 bump,float blur){ vec4 q=uMir*vec4(p,1.); vec2 u=q.xy/q.w+bump; float l=blur*uMirK.z; vec3 c=textureLod(tMir,u,l).rgb; if(blur>.02){ float s=blur*.055; c=c*.34+textureLod(tMir,u+vec2(0.,s*.5),l+.3).rgb*.24+textureLod(tMir,u-vec2(0.,s*.45),l+.3).rgb*.18+textureLod(tMir,u+vec2(0.,s*1.3),l+.8).rgb*.15+textureLod(tMir,u-vec2(0.,s),l+.8).rgb*.09; } return c; }`;

  /* Everything that can mirror. see(cam, P, N) says how much it matters right now (0 not at all) and puts a point of its surface and which way it faces into P and N.
     show(k) lets the picture through, 0 to 1; own() lists its meshes; lip is how far past the surface things still count, in metres.
     rim(line) hands over the edges of the surface as lines of points: only the part of the picture inside them gets drawn */
  const list = [];
  const M = (RT.mirror = { add: o => list.push(Object.assign({ k: 0 }, o)), rt: null, now: null, list });
  /* small things close to the ground are left out of the second picture: nobody misses them, and it saves half the work */
  RT.unseen = o => {
    o.layers.set(1);
    return o;
  };

  /* the road itself, taken as flat around the car */
  M.add({
    name: 'road',
    lip: -0.25,
    see: (cam, P, N) => {
      if (RT.fx.level < 2) return 0;
      const c = RT.car,
        d = c.d + (seated() ? 15 : 5),
        w = Math.max(RT.wetAt(d - 12), RT.wetAt(d + 40), RT.wetAt(d + 130) * 0.9);
      if (w < 0.02) return 0;
      const th = roadT(d),
        s = (roadY(d + 14) - roadY(d - 10)) / 24,
        b = roadBank(d);
      P.set(roadX(d), roadY(d), -d);
      /* across the road, times along the road */
      N.set(Math.cos(th), -b, Math.sin(th))
        .cross(V.set(Math.sin(th), s, -Math.cos(th)))
        .normalize();
      if (N.y < 0) N.negate();
      return V.subVectors(cam.position, P).dot(N) > 0.3 ? 0.9 : 0;
    },
    show: k => (U.uMirK.value.w = k),
    rim: (line, cam) => {
      const d0 = -cam.position.z,
        w = U.uWet.value,
        /* from the driver's seat of a phone held upright, the bonnet hides the nearest few metres */
        hid = seated() && cam.aspect < 0.8 ? 5 : 0;
      for (const u of [-6.4, 6.4]) {
        const l = [];
        for (const e of STEPS) {
          const d = d0 + e;
          if (d > w.x - 5 && d < w.y + 5 && Math.abs(e) > hid)
            l.push([RT.worldX(d, u), roadY(d) - roadBank(d) * u, -d]);
        }
        line(l);
      }
    }
  });
  const STEPS = [-420, -200, -100, -50, -25, -12, -6, -3, -1, 1, 3, 6, 12, 25, 50, 80, 120, 180, 260, 420];

  const P = new T.Vector3(),
    N = new T.Vector3(),
    BP = new T.Vector3(),
    BN = new T.Vector3(),
    V = new T.Vector3(),
    CP = new T.Vector3(),
    LA = new T.Vector3(),
    TG = new T.Vector3(),
    RM = new T.Matrix4(),
    PL = new T.Plane(),
    CL = new T.Vector4(),
    Q = new T.Vector4(),
    size = new T.Vector2(),
    v = new T.PerspectiveCamera();
  /* the part of the picture that a surface can show, as a box from 0 to 1 */
  const box = { x0: 0, y0: 0, x1: 1, y1: 1 },
    G = new T.Vector4(),
    H = new T.Vector4();
  const inside = (cur, cam) => {
    if (!cur.rim) {
      box.x0 = box.y0 = 0;
      box.x1 = box.y1 = 1;
      return true;
    }
    box.x0 = box.y0 = 9;
    box.x1 = box.y1 = -9;
    const mark = q => {
      box.x0 = Math.min(box.x0, q.x / q.w);
      box.x1 = Math.max(box.x1, q.x / q.w);
      box.y0 = Math.min(box.y0, q.y / q.w);
      box.y1 = Math.max(box.y1, q.y / q.w);
    };
    const E = 0.25;
    cur.rim(l => {
      l.forEach((p, i) => {
        H.set(p[0], p[1], p[2], 1).applyMatrix4(U.uMir.value);
        if (H.w > E) mark(H);
        /* a line that passes the eye is cut off just in front of it */
        if (i && H.w > E !== G.w > E) mark(G.lerp(H, (E - G.w) / (H.w - G.w)));
        G.copy(H);
      });
    }, cam);
    const m = 0.07;
    box.x0 = Math.max(0, box.x0 - m);
    box.y0 = Math.max(0, box.y0 - m);
    box.x1 = Math.min(1, box.x1 + m);
    box.y1 = Math.min(1, box.y1 + m);
    return box.x1 > box.x0 && box.y1 > box.y0;
  };
  let last = 0;
  RT.renderMirror = (R, sc, cam) => {
    let best = null,
      top = 0;
    for (const m of list) {
      const s = m.see(cam, P, N);
      m.s = s;
      if (s > top) {
        top = s;
        best = m;
        BP.copy(P);
        BN.copy(N);
      }
    }
    /* one surface at a time: the old one lets go before the next takes over */
    const t = performance.now(),
      dt = (t - last) / 1000;
    last = t;
    let cur = M.now;
    if (cur !== best) {
      if (cur && dt < 0.4 && cur.s > 0) {
        cur.k = Math.max(0, cur.k - dt * 3);
        if (cur.k <= 0) cur = null;
        else {
          cur.see(cam, BP, BN);
          top = cur.s;
        }
      } else {
        if (cur) cur.k = 0;
        cur = null;
      }
      if (!cur && best) {
        cur = best;
        cur.k = dt < 0.4 && M.now ? 0 : 1;
        cur.see(cam, BP, BN);
      }
    } else if (cur) cur.k = Math.min(1, dt < 0.4 ? cur.k + dt * 2.5 : 1);
    M.now = cur;
    for (const m of list) m.show(m === cur ? m.k * Math.min(1, m.s) : 0);
    if (!cur) return false;

    R.getDrawingBufferSize(size);
    const f = [0.3, 0.36, 0.36, 0.52][RT.fx.level] * Math.min(1, 1500 / Math.max(size.x, size.y)),
      w = Math.max(64, Math.round(size.x * f)),
      h = Math.max(64, Math.round(size.y * f));
    if (!M.rt || M.rt.width !== w || M.rt.height !== h) {
      if (M.rt) M.rt.dispose();
      M.rt = new T.WebGLRenderTarget(w, h, {
        type: RT.fx.hdr ? T.HalfFloatType : T.UnsignedByteType,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
        magFilter: T.LinearFilter,
        stencilBuffer: false
      });
      U.uMirK.value.set(1 / w, 1 / h, Math.log2(Math.max(w, h)) - 3, U.uMirK.value.w);
    }
    U.tMir.value = M.rt.texture;
    CP.setFromMatrixPosition(cam.matrixWorld);
    RM.extractRotation(cam.matrixWorld);
    v.position.subVectors(BP, CP).reflect(BN).negate().add(BP);
    LA.set(0, 0, -1).applyMatrix4(RM).add(CP);
    TG.subVectors(BP, LA).reflect(BN).negate().add(BP);
    v.up.set(0, 1, 0).applyMatrix4(RM).reflect(BN);
    v.lookAt(TG);
    v.near = cam.near;
    v.far = cam.far;
    v.updateMatrixWorld();
    v.projectionMatrix.copy(cam.projectionMatrix);
    U.uMir.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(v.projectionMatrix)
      .multiply(v.matrixWorldInverse);
    if (!inside(cur, cam)) return false;
    {
      const x = Math.floor(box.x0 * w),
        y = Math.floor(box.y0 * h);
      M.rt.scissor.set(x, y, Math.ceil(box.x1 * w) - x, Math.ceil(box.y1 * h) - y);
      M.rt.scissorTest = true;
    }
    M.part = (box.x1 - box.x0) * (box.y1 - box.y0);
    /* leave out whatever lies below the surface */
    PL.setFromNormalAndCoplanarPoint(BN, P.copy(BP).addScaledVector(BN, cur.lip || 0)).applyMatrix4(
      v.matrixWorldInverse
    );
    CL.set(PL.normal.x, PL.normal.y, PL.normal.z, PL.constant);
    const e = v.projectionMatrix.elements;
    Q.set((Math.sign(CL.x) + e[8]) / e[0], (Math.sign(CL.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    CL.multiplyScalar(2 / CL.dot(Q));
    e[2] = CL.x;
    e[6] = CL.y;
    e[10] = CL.z + 1;
    e[14] = CL.w;
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert();

    /* water does not mirror itself, near trees are drawn as their pictures, and nobody sees his own car from the driver's seat */
    const off = [];
    for (const m of list) if (m.own) for (const o of m.own()) if (o && o.visible) off.push(o);
    const me = RT.car.model;
    if (me && me.g.visible && seated()) off.push(me.g);
    for (const o of off) o.visible = false;
    const L = RT.forest.uLod.value,
      l0 = L.x,
      l1 = L.y,
      auto = R.shadowMap.autoUpdate,
      old = R.getRenderTarget();
    L.set(-30, -20);
    R.shadowMap.autoUpdate = false;
    R.setRenderTarget(M.rt);
    R.clear();
    R.render(sc, v);
    R.setRenderTarget(old);
    R.shadowMap.autoUpdate = auto;
    L.set(l0, l1);
    for (const o of off) o.visible = true;
    return true;
  };
})();
