'use strict';
/* mirror.js: still water and wet road. When either is near, the world is drawn once more as seen from under its surface, and the surface shows that picture:
   sharp in a pool, smeared on damp asphalt. This file also knows where the road is wet: only after dark, never in the sun. */
(() => {
  const { T, U, ss, mod, LOOP, roadX, roadY, roadT, roadBank } = RT;

  /* ---------- where it rains once the sun is down: from, to (trip metres) and how much. By day every road is dry ---------- */
  const WET = [
    [-430, 1660, 0.92] /* the aspen valley */,
    [3560, 5100, 0.8] /* climbing towards the pass */,
    [14330, 15650, 0.85] /* before Bryce */,
    [20180, 21420, 0.95] /* Monument Valley */,
    [21880, 23100, 1],
    [26120, 27480, 1] /* past the motel and the diner */
  ];
  const RAMP = 190;
  const seated = () => RT.car.view === 1 && !(RT.camState.vista || RT.camState.title || RT.camState.garage);
  let dark = 0;
  RT.wetAt = d => {
    let w = 0;
    if (dark > 0)
      for (const [a, b, k] of WET) {
        const x = mod(d - a, LOOP),
          L = b - a;
        if (x < L) w = Math.max(w, k * ss(0, RAMP, x) * ss(L, L - RAMP, x));
      }
    return w * dark;
  };
  /* The shaders know the two stretches closest to you, before or behind, so that the road never turns wet or dry in sight */
  const far = [0, 0];
  RT.stepWet = d => {
    dark = ss(0.35, 0.85, RT.light.night);
    const V = U.uWet.value;
    far[0] = far[1] = 2600;
    V[0].w = V[1].w = 0;
    for (const [a, b, k] of WET) {
      const from = a + LOOP * Math.round((d - (a + b) / 2) / LOOP),
        to = from + b - a,
        g = Math.max(0, from - d, (d - to) * 2) /* what comes counts more than what is over */,
        i = far.findIndex(f => g < f);
      if (i < 0) continue;
      if (i === 0) {
        far[1] = far[0];
        V[1].copy(V[0]);
      }
      far[i] = g;
      V[i].set(from, to, RAMP, k * dark);
    }
    RT.wetHere = RT.wetAt(d);
  };

  /* ---------- the second picture ---------- */
  Object.assign(U, {
    uWet: {
      value: [new T.Vector4(0, 1, 1, 0), new T.Vector4(0, 1, 1, 0)]
    } /* from, to, how long it takes to get wet, how wet */,
    tMir: { value: null },
    uMir: { value: new T.Matrix4() } /* from a place, seen from the eye, to where it is in the second picture */,
    uMirK: {
      value: new T.Vector4(1, 1, 0, 0)
    } /* how much of the second picture the whole view would take, across and down; how many halvings finer it is than 500 dots; how much the road shows of it */
  });
  /* how wet the road is at this place: 0 dry to 1 */
  RT.RAIN = `uniform vec4 uWet[2]; float rtWetIn(vec4 w,float z){ return w.w<=0.?0.:w.w*rtSs(w.x,w.x+w.z,-z)*rtSs(w.y,w.y-w.z,-z); } float rtWet(float z){ return max(rtWetIn(uWet[0],z),rtWetIn(uWet[1],z)); }`;
  RT.MIRROR = `uniform mediump sampler2D tMir; uniform mat4 uMir; uniform vec4 uMirK;
/* what a wet surface shows at this spot, p metres from the eye. bump shifts the picture, blur smears it, much more up and down than sideways, as on real asphalt */
vec3 rtMirror(vec3 p,vec2 bump,float blur){ vec4 q=uMir*vec4(p,1.); vec2 u=q.xy/q.w+bump*uMirK.xy; float l=max(0.,blur*6.+min(1.,blur*8.)*uMirK.z); vec3 c=textureLod(tMir,u,l).rgb; if(blur>.02){ float s=blur*.055*uMirK.y; c=c*.34+textureLod(tMir,u+vec2(0.,s*.5),l+.3).rgb*.24+textureLod(tMir,u-vec2(0.,s*.45),l+.3).rgb*.18+textureLod(tMir,u+vec2(0.,s*1.3),l+.8).rgb*.15+textureLod(tMir,u-vec2(0.,s),l+.8).rgb*.09; } return min(c,vec3(9.)); }`;

  /* Everything that can mirror. see(cam, P, N) says how much it matters right now (0 not at all) and puts a point of its surface and which way it faces into P and N.
     show(k) lets the picture through, 0 to 1; own() lists its meshes; lip is how far past the surface things still count, in metres.
     rim(point) goes once around the edge of the surface: only the part of the view inside gets drawn, and soft more on every side, for ripples and blur.
     fine: dots for each dot of the world picture; from: the lowest level of effects (fx.js) that has it */
  const list = [];
  const M = (RT.mirror = {
    add: o =>
      list.push(
        Object.assign(
          { k: 0, s: 0, step: 0, P: new T.Vector3(), N: new T.Vector3(), lip: 0, fine: 0.72, soft: 0.05, from: 0 },
          o
        )
      ),
    rt: null,
    now: null,
    list
  });
  /* small things close to the ground are left out of the second picture: nobody misses them, and it saves half the work */
  RT.unseen = o => {
    o.layers.set(1);
    return o;
  };

  /* Once around a strip beside or along the road: up its left side and down its right. steps: metres ahead of the camera; left, right: metres right of the middle */
  const along = (M.along = (steps, cam, f, left, right) => {
    for (const e of steps) f(e - cam.position.z, left);
    for (let i = steps.length - 1; i >= 0; i--) f(steps[i] - cam.position.z, right);
  });
  const STEPS = [-420, -200, -100, -50, -25, -12, -6, -3, -1, 1, 3, 6, 12, 25, 50, 80, 120, 180, 260, 420],
    HOOD = 6; /* metres ahead of the driver that the bonnet hides */

  /* the road itself, taken as flat around the car */
  M.add({
    name: 'road',
    lip: -0.25,
    fine: 0.4 /* wet asphalt is never a clear mirror */,
    soft: 0.11,
    from: 2,
    see: (cam, P, N) => {
      const c = RT.car,
        d = c.d + (seated() ? 15 : 5),
        w = Math.max(RT.wetAt(d - 12), RT.wetAt(d + 40), RT.wetAt(d + 130), RT.wetAt(d + 260));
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
      /* a camera that is almost down on the road sees nothing of it any more */
      return 0.9 * ss(0.15, 0.5, V.subVectors(cam.position, P).dot(N));
    },
    show: k => (U.uMirK.value.w = k),
    rim: (point, cam) => {
      const wet = d => U.uWet.value.some(w => w.w > 0 && d > w.x - 5 && d < w.y + 5),
        S = RT.camState,
        /* a phone held upright shows nothing nearer than that from the driver's seat, as long as you look ahead */
        from = seated() && cam.aspect < 0.8 && Math.abs(S.look || 0) + Math.abs(S.lookP || 0) < 0.05 ? HOOD : -1e9;
      along(
        STEPS,
        cam,
        (d, u) => {
          if (d + cam.position.z >= from && wet(d)) point(RT.worldX(d, u), roadY(d) - roadBank(d) * u, -d);
        },
        -6.4,
        6.4
      );
    }
  });
  const V = new T.Vector3(),
    CP = new T.Vector3(),
    LA = new T.Vector3(),
    TG = new T.Vector3(),
    RM = new T.Matrix4(),
    MV = new T.Matrix4(),
    PL = new T.Plane(),
    CL = new T.Vector4(),
    Q = new T.Vector4(),
    size = new T.Vector2(),
    haze = new T.Color(),
    keep = new T.Color(),
    v = new T.PerspectiveCamera() /* looks at the world from under the surface */,
    at = new T.Vector3(1e9, 0, 0); /* where the camera was last */
  /* The part of the view that a surface can show, as a box from 0 to 1: its outline is cut off at the edges of the view, one after the other */
  const box = { x0: 0, y0: 0, x1: 1, y1: 1 },
    all = new T.Matrix4(); /* from a place in the world to where it is in the view from below */
  let shape = new Float64Array(3 * 256),
    next = new Float64Array(3 * 256),
    n = 0;
  const point = (x, y, z) => {
    const e = all.elements;
    for (let i = 0; i < 4; i++) if (i !== 2) shape[n++] = e[i] * x + e[i + 4] * y + e[i + 8] * z + e[i + 12];
  };
  /* keeps the side where a x + b y + c w + d is above zero */
  const cut = (a, b, c, d) => {
    let m = 0;
    for (let i = 0, j = n - 3; i < n; j = i, i += 3) {
      const s = a * shape[j] + b * shape[j + 1] + c * shape[j + 2] + d,
        t = a * shape[i] + b * shape[i + 1] + c * shape[i + 2] + d;
      if (s > 0 !== t > 0)
        for (let k = 0; k < 3; k++) next[m++] = shape[j + k] + ((shape[i + k] - shape[j + k]) * s) / (s - t);
      if (t > 0) for (let k = 0; k < 3; k++) next[m++] = shape[i + k];
    }
    n = m;
    [shape, next] = [next, shape];
  };
  const inside = (cur, cam) => {
    const m = cur.soft,
      o = m / 2; /* a little of what lies outside the view is needed too */
    box.x0 = box.y0 = -o;
    box.x1 = box.y1 = 1 + o;
    if (!cur.rim) return true;
    n = 0;
    cur.rim(point, cam);
    cut(0, 0, 1, -0.25); /* what lies ahead */
    cut(1, 0, o, 0);
    cut(-1, 0, 1 + o, 0);
    cut(0, 1, o, 0);
    cut(0, -1, 1 + o, 0);
    if (!n) return false;
    let x0 = 9,
      x1 = -9,
      y0 = 9,
      y1 = -9;
    for (let i = 0; i < n; i += 3) {
      const x = shape[i] / shape[i + 2],
        y = shape[i + 1] / shape[i + 2];
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    box.x0 = Math.max(-o, x0 - m);
    box.x1 = Math.min(1 + o, x1 + m);
    box.y0 = Math.max(-o, y0 - m);
    box.y1 = Math.min(1 + o, y1 + m);
    return true;
  };

  let last = 0;
  /* Once in every frame, just before the world itself. (Every second frame is not enough: the reflection then jumps back and forth between two places.)
     still: a picture for keeps, so whatever is about to fade in is there at once */
  RT.renderMirror = (R, sc, cam, still) => {
    const t = performance.now(),
      dt = (t - last) / 1000,
      jump = still || dt > 0.4 || at.distanceToSquared(cam.position) > 900;
    last = t;
    at.copy(cam.position);
    let best = null,
      top = 0;
    for (const m of list) {
      m.s = m.see(cam, m.P, m.N);
      if (m.s > top && RT.fx.level >= m.from) {
        top = m.s;
        best = m;
      }
    }
    /* one surface at a time: the old one lets go before the next takes over, and none of them comes or goes from one frame to the next */
    let cur = M.now;
    if (cur && cur !== best && (jump || !cur.s || (cur.k -= dt * 3) <= 0)) {
      cur.k = 0;
      cur = null;
    }
    if (!cur) cur = best;
    if (cur && cur === best) cur.k = jump ? 1 : Math.min(1, cur.k + dt * 2.5);
    M.now = cur;
    for (const m of list) m.show(m === cur ? m.k * Math.min(1, m.s) : 0);
    if (!cur) return false;

    /* the camera under the surface */
    const { P, N } = cur;
    CP.setFromMatrixPosition(cam.matrixWorld);
    RM.extractRotation(cam.matrixWorld);
    v.position.subVectors(P, CP).reflect(N).negate().add(P);
    LA.set(0, 0, -1).applyMatrix4(RM).add(CP);
    TG.subVectors(P, LA).reflect(N).negate().add(P);
    v.up.set(0, 1, 0).applyMatrix4(RM).reflect(N);
    v.lookAt(TG);
    v.near = cam.near;
    v.far = cam.far;
    v.updateMatrixWorld();
    v.projectionMatrix.copy(cam.projectionMatrix);
    all
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(v.projectionMatrix)
      .multiply(v.matrixWorldInverse);
    if (!inside(cur, cam)) return false;

    /* the picture to draw into: big enough for any part of the view, but not for all of it at its finest */
    R.getDrawingBufferSize(size).multiplyScalar(RT.fx.k);
    const short = Math.min(size.x, size.y),
      q = [0.7, 0.8, 0.9, 1][RT.fx.level] * Math.min(1, 1600 / Math.max(size.x, size.y)),
      w = Math.ceil(Math.max(size.x * q * 0.64, Math.min(size.x, 200))),
      h = Math.ceil(Math.max(size.y * q * 0.42, Math.min(size.y, 200)));
    if (!M.rt || M.rt.width !== w || M.rt.height !== h) {
      if (M.rt) M.rt.dispose();
      M.rt = new T.WebGLRenderTarget(w, h, {
        type: RT.fx.hdr ? T.HalfFloatType : T.UnsignedByteType,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
        magFilter: T.LinearFilter,
        stencilBuffer: false,
        samples: RT.fx.smooth(4) /* several looks at each dot, or the edges of leaves and cliffs flicker */
      });
    }
    /* The smaller the part of the view that is needed, the finer it can be, down to steps of a sixth. Within a step every dot keeps its place in the view, so that what stands still does not shimmer */
    const full = Math.max(cur.fine * q, Math.min(1, 180 / short)) /* or a lake falls apart into squares */,
      fit = Math.min((w - 2) / (box.x1 - box.x0) / size.x, (h - 2) / (box.y1 - box.y0) / size.y),
      over = Math.max(0, 4 * Math.log2(full / fit));
    if (over > cur.step || over < cur.step - 1.2) cur.step = Math.ceil(over);
    const fine = full * 2 ** (-cur.step / 4),
      W = size.x * fine /* dots across the whole view, and down */,
      Y = size.y * fine,
      x = Math.floor(box.x0 * W),
      y = Math.floor(box.y0 * Y),
      a = Math.min(w, Math.ceil(box.x1 * W) - x),
      b = Math.min(h, Math.ceil(box.y1 * Y) - y),
      e = v.projectionMatrix.elements;
    M.rt.viewport.set(0, 0, a, b);
    M.part = (a * b) / (w * h);
    for (let i = 0; i < 16; i += 4) {
      e[i] = (e[i] * W + (W - 2 * x - a) * e[i + 3]) / a;
      e[i + 1] = (e[i + 1] * Y + (Y - 2 * y - b) * e[i + 3]) / b;
    }
    U.uMir.value
      .set(W / w, 0, 0, -x / w, 0, Y / h, 0, -y / h, 0, 0, 1, 0, 0, 0, 0, 1)
      .multiply(all)
      .multiply(MV.makeTranslation(CP.x, CP.y, CP.z));
    U.uMirK.value.set(W / w, Y / h, Math.log2(Math.max(W, Y) / 500), U.uMirK.value.w);
    /* leave out whatever lies below the surface */
    PL.setFromNormalAndCoplanarPoint(N, V.copy(P).addScaledVector(N, cur.lip)).applyMatrix4(v.matrixWorldInverse);
    CL.set(PL.normal.x, PL.normal.y, PL.normal.z, PL.constant);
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
    const tree = RT.forest.uK,
      old = R.getRenderTarget(),
      auto = R.autoClear,
      alpha = R.getClearAlpha(),
      f = U.uHor.value,
      g = U.uMid.value;
    R.getClearColor(keep);
    tree.value = 0;
    U.tMir.value = null;
    R.setRenderTarget(M.rt);
    /* nothing from the last frame stays: what a blurred look finds beside the part that is drawn is plain haze */
    R.setClearColor(haze.setRGB((f.x + g.x) / 2, (f.y + g.y) / 2, (f.z + g.z) / 2), 1);
    R.clear();
    R.autoClear = false;
    R.render(sc, v);
    RT.fx.settle(M.rt);
    R.autoClear = auto;
    R.setRenderTarget(old);
    R.setClearColor(keep, alpha);
    U.tMir.value = M.rt.texture;
    tree.value = 1;
    for (const o of off) o.visible = true;
    return true;
  };
})();
