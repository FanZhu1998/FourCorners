'use strict';
/* places.js: the landmarks. Buttes, arches, tunnels, the gorge, the lake and river, signs, buildings, animals and balloons.
   Each is anchored to a trip distance and comes back on every loop. */
(() => {
  const {
    T,
    clamp,
    lerp,
    ss,
    mod,
    n2,
    n1,
    lin,
    mixc,
    rng,
    TAU,
    DEG,
    U,
    ATMOS,
    Build,
    M4,
    LOOP,
    STOPS,
    TUNNELS,
    LEGS,
    biome,
    roadX,
    roadY,
    roadT,
    roadBank,
    worldX,
    nearest,
    plainH,
    col,
    geo,
    ball,
    cyl,
    box,
    pipe,
    shade,
    grid,
    butte,
    arch,
    K,
    BEND_D,
    BEND_CUT,
    BEND_R
  } = RT;
  const { built, rockI } = RT.mats;
  const F = [],
    group = new T.Group();
  let scene = null;
  const m = d => mod(d, LOOP);
  /* add(trip metres, metres right, how far off it shows, builder, options). Over the last fifth of that distance it rises out of the ground, too slowly and too far off to notice */
  const add = (d, u, range, make, o = {}) => F.push({ d, u, range, make, o, k: null, obj: null });
  const place = (f, D) => {
    const o = f.obj,
      th = f.o.world ? 0 : roadT(D);
    if (f.o.at) {
      f.o.at(o, D);
      return;
    }
    const x = worldX(D, f.u),
      y = f.o.road ? roadY(D) : f.o.y !== undefined ? RT.baseY(D) + f.o.y : plainH(D, f.u);
    o.position.set(x, y + (f.o.up || 0), -D);
    o.rotation.y = -th + (f.o.rot || 0);
    o.updateMatrix();
    o.updateMatrixWorld(true);
  };
  const prep = f => {
    f.obj = f.make();
    f.obj.traverse(q => {
      q.updateMatrix();
      q.matrixAutoUpdate = !!f.o.live;
      if (q.isMesh && f.o.cast !== false && !q.userData.flat) {
        q.receiveShadow = true;
        RT.casts(q);
      }
    });
    f.obj.visible = false;
    group.add(f.obj);
    f.tall = new T.Box3().setFromObject(f.obj).getSize(new T.Vector3()).y + 1;
    f.up = 1;
  };
  /* everything is modelled while loading, so nothing has to be made on the road */
  RT.prepareFeatures = ms => {
    const end = performance.now() + ms;
    for (const f of F)
      if (!f.obj) {
        prep(f);
        if (performance.now() > end) return 1;
      }
    return 0;
  };
  RT.updateFeatures = here => {
    for (const f of F) {
      const D = nearest(f.d, here),
        a = D - here,
        on = a < f.range && a > -(f.o.back ?? Math.min(f.range, 420));
      if (on && !f.obj) prep(f);
      if (f.obj) {
        const R = Math.min(f.range, f.o.seen || 1e9);
        f.obj.visible = on && a < R;
        if (on && f.k !== D) {
          f.k = D;
          place(f, D);
          f.up = 1;
        }
        if (f.obj.visible && f.tall > 1.5) {
          const up = ss(R, 0.8 * R, a);
          if (up !== f.up) {
            f.obj.position.y += (up - f.up) * f.tall;
            f.up = up;
            f.obj.updateMatrix();
            f.obj.updateMatrixWorld(true);
          }
        }
        f.on = on;
        f.D = D;
      }
    }
  };
  /* before every picture (seen.js) */
  RT.seenPlaces = () => {
    for (const f of F) if (f.on && f.obj.visible && f.o.look) f.o.look(f.obj);
  };
  RT.tickFeatures = (t, dt, car) => {
    for (const f of F) if (f.on && f.o.tick) f.o.tick(f.obj, t, dt, f.D, car);
  };
  const rock = g => new T.Mesh(g, RT.ground),
    solid = g => new T.Mesh(g, built);

  /* ---------- water ---------- */
  /* walls: colour and height of rock standing beside the water, so it shows in the water even while mirror.js is busy with another surface */
  const water = (deep, amp, flow, wall, shore, low = 0.06) =>
    new T.ShaderMaterial({
      defines: shore ? { SHORE: 1 } : {},
      uniforms: Object.assign(
        {
          uDeep: { value: new T.Vector3(...RT.srgb(deep)) },
          uAmp: { value: amp },
          uFlow: { value: new T.Vector2(...flow) },
          uMix: { value: 0 },
          uLow: { value: low } /* how much it mirrors when you look straight down on it */,
          uSunL: { value: new T.Vector3() },
          uWall: { value: new T.Vector4(...(wall || [0, 0, 0, 0])) }
        },
        U
      ),
      vertexShader:
        'varying vec3 vFogW; attribute float aS; varying float vS; void main(){ vS=aS; vec4 mv=viewMatrix*modelMatrix*vec4(position,1.); vFogW=mv.xyz*mat3(viewMatrix); gl_Position=projectionMatrix*mv; }',
      fragmentShader:
        ATMOS +
        RT.MIRROR +
        `varying vec3 vFogW; varying float vS; uniform vec3 uDeep,uSunL; uniform float uAmp,uMix,uLow; uniform vec4 uWall; uniform vec2 uFlow;
  void main(){ vec3 wp=vFogW+cameraPosition,V=normalize(vFogW); float d=length(vFogW);
    vec3 a=texture2D(uNoise,wp.xz*.041+uFlow*uTime*.011).rgb-.5,b=texture2D(uNoise,wp.xz*.17-uFlow.yx*uTime*.017).rgb-.5,c=texture2D(uNoise,wp.xz*.53+uFlow*uTime*.05).rgb-.5;
    float fine=rtSs(220.,20.,d); vec2 n=(a.rg+b.gb*.8+c.rb*.5*fine)*uAmp; vec3 N=normalize(vec3(n.x,1.,n.y)); vec3 R=reflect(V,N); R.y=abs(R.y)+.01; R=normalize(R); vec3 sk=rtSky(R);
    if(uWall.w>0.&&uMix<.999){ float sd=abs(R.x)/max(length(R.xz),.001), ht=uWall.w*(.42+.58*sd), wl=(1.-smoothstep(ht-.24,ht+.16,R.y+(texture2D(uNoise,wp.xz*vec2(.62,.10)+vec2(0.,uTime*.09)).g-.5)*.55*rtSs(420.,20.,d)))*(.26+.34*sd); float st=texture2D(uNoise,vec2(R.y*1.9+a.r*.2,.37)).r; vec3 lit=mix(vec3(.34,.30,.44),vec3(1.12,.98,.84),clamp(.30+.70*max(uSun.y,0.)+.35*max(-uSun.x*sign(R.x),0.),0.,1.))*(1.-.80*uNight); sk=mix(sk,uWall.rgb*lit*(.66+.60*st),wl*.94); }
    if(uMix>.001) sk=mix(sk,rtMirror(wp,n*.10*vec2(.5,1.),clamp(uAmp*2.4-.13,0.,.2)),uMix);
    float nv=clamp(dot(-V,N),0.,1.),f=mix(uLow,1.,pow(1.-nv,2.8)); vec3 ov=uMid*.55+uHor*.45;
    #ifdef SHORE /* full of silt and algae, this river keeps its green under any sky */
      ov=mix(vec3(dot(ov,vec3(.3,.6,.1))),ov,.3);
    #endif
    vec3 dp=uDeep*ov*1.15*(1.-.55*uNight)*(.80+.40*texture2D(uNoise,wp.xz*vec2(.0045,.0062)+uFlow*uTime*.0008).r);
    #ifdef SHORE /* pale and sandy at the edges, deep green in the channel */
      float sh=smoothstep(.52,1.06,vS+a.r*.16+b.g*.05); dp=mix(dp*vec3(.62,.86,1.02),vec3(.50,.60,.36)*(uMid*.45+uHor*.55)*(1.-.6*uNight),sh*sh); dp*=.86+.30*texture2D(uNoise,wp.xz*.012+uFlow*uTime*.002).g;
    #endif
    vec3 q=mix(dp,sk,f*.95);
    /* every ripple that happens to lean the right way throws the whole sun at you */
    vec3 gn=normalize(vec3(n.x*1.6+c.g*.16*fine,1.,n.y*1.6+c.r*.16*fine)); float gt=rtFacets(gn,-V,uSun,mix(.10,.22,rtSs(40.,900.,d)))*max(dot(gn,uSun),0.)*(.02+.98*pow(1.-clamp(dot(-V,normalize(uSun-V)),0.,1.),5.)); q=sqrt(q*q+uSunL*min(gt,40.));
    /* small bright ripples running with the current */
    { float rp=texture2D(uNoise,wp.xz*vec2(.9,.22)+uFlow.yx*uTime*vec2(.02,.045)).b*texture2D(uNoise,wp.xz*vec2(.37,.09)-uFlow.yx*uTime*vec2(.01,.03)+.4).g; q+=sk*smoothstep(.36,.52,rp)*.30*rtSs(320.,30.,d)*(uAmp*9.); }
    gl_FragColor=vec4(rtFog(q,vFogW),1.); }`
    });
  const lakeMat = water(0x27545c, 0.055, [0.5, 0.3]),
    riverMat = water(0x3d7a78, 0.085, [0, 2.2], [0.74, 0.4, 0.24, 0.5]),
    gorgeMat = water(0x0e7c67, 0.06, [0.4, 1], [0.8, 0.42, 0.26, 0.85], true, 0.075),
    waters = [lakeMat, riverMat, gorgeMat];
  /* sunlight for the glitter */
  RT.tickWater = () => {
    const s = RT.sky.sun,
      k = s.intensity * (U.uSun.value.y > -0.03 ? 1 - U.uNight.value : 0);
    for (const w of waters) w.uniforms.uSunL.value.set(s.color.r * k, s.color.g * k, s.color.b * k);
  };
  let lake = null,
    bend = null;
  const rivers = [];
  {
    const L = RT.LAKE;
    add(
      L.d,
      0,
      900,
      () => {
        const g = new T.CircleGeometry(1, 40);
        g.rotateX(-Math.PI / 2);
        const o = new T.Mesh(g, lakeMat);
        o.name = 'lake';
        lake = o;
        return o;
      },
      {
        cast: false,
        back: 700,
        at: (o, D) => {
          const y = RT.lakeY(D);
          const x = (roadX(D - 150) + roadX(D) + roadX(D + 150)) / 3;
          o.position.set(x + L.u, y, -D);
          o.scale.set(L.ru * 1.42, 1, L.rd * 1.36);
          o.updateMatrix();
          o.updateMatrixWorld(true);
        }
      }
    );
  }
  RT.mirror.add({
    name: 'lake',
    own: () => [lake],
    see: (cam, P, N) => {
      if (!lake || !lake.visible || cam.position.y < lake.position.y + 0.2) return 0;
      const far = Math.hypot(cam.position.x - lake.position.x, cam.position.z - lake.position.z);
      P.copy(lake.position);
      N.set(0, 1, 0);
      return ss(900, 620, far);
    },
    show: k => (lakeMat.uniforms.uMix.value = k),
    rim: line => {
      const l = [];
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * TAU;
        l.push([
          lake.position.x + Math.cos(a) * lake.scale.x,
          lake.position.y,
          lake.position.z + Math.sin(a) * lake.scale.z
        ]);
      }
      line(l);
    }
  });
  /* the river runs downhill beside the road, so its mirror leans with it */
  RT.mirror.add({
    name: 'river',
    own: () => rivers,
    see: (cam, P, N) => {
      const d = RT.car.d,
        q = m(d);
      if (RT.fx.level < 2 || q < 8380 || q > 13160) return 0;
      const e = d + 45,
        s = (roadY(e + 60) - roadY(e - 60)) / 120,
        th = roadT(e);
      P.set(roadX(e), roadY(e) - 5, -e);
      N.set(-Math.sin(th) * s, 1, Math.cos(th) * s).normalize();
      return cam.position.y > P.y + 1 ? 0.7 * ss(8380, 8480, q) * ss(13160, 13060, q) : 0;
    },
    show: k => (riverMat.uniforms.uMix.value = k > 0 ? Math.min(1, k / 0.7) : 0),
    rim: (line, cam) => {
      for (const u of [-14, -88]) {
        const l = [];
        for (const e of [-900, -400, -200, -100, -50, -25, -10, 0, 10, 25, 50, 100, 200, 400, 700, 1100, 1600]) {
          const d = -cam.position.z + e;
          l.push([worldX(d, u), roadY(d) - 5, -d]);
        }
        line(l);
      }
    }
  });
  RT.mirror.add({
    name: 'gorge',
    own: () => [bend],
    see: (cam, P, N) => {
      const v = RT.camState.vista;
      if (RT.fx.level < 2 || !bend || !bend.parent || !v || v.stop.id !== 'horseshoe') return 0;
      P.setFromMatrixPosition(bend.matrixWorld);
      N.set(0, 1, 0);
      return 0.95;
    },
    show: k => (gorgeMat.uniforms.uMix.value = k)
  });

  /* a river ribbon that follows the left side of the canyon road, in lengths */
  const ribbon = (at, n, w, mat) => {
    const p = [],
      ix = [];
    for (let i = 0; i <= n; i++) {
      const [a, b] = at(i / n);
      p.push(...a, ...b);
      if (i < n) {
        const q = i * 2;
        ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    return new T.Mesh(g, mat);
  };
  for (let q = 0; q < 18; q++) {
    const d0 = 8500 + q * 256;
    add(
      d0,
      0,
      2600,
      () => {
        const g = new T.PlaneGeometry(1, 1, 1, 32),
          o = new T.Mesh(g, riverMat);
        o.name = 'river';
        rivers.push(o);
        return o;
      },
      {
        cast: false,
        back: 500,
        at: (o, D) => {
          const p = o.geometry.attributes.position,
            x0 = roadX(D);
          for (let i = 0; i <= 32; i++) {
            const d = D + i * 8,
              b0 = Math.max(15.5, 18.5 + 5 * n1(d / 230)),
              w = 60 + 12 * n1(d / 340 + 5),
              sec = 1 / Math.cos(roadT(d)),
              y = roadY(d) - 5.0;
            p.setXYZ(i * 2, roadX(d) - x0 - RT.lat(b0 + w + 2, sec, 0), y, -(d - D));
            p.setXYZ(i * 2 + 1, roadX(d) - x0 - RT.lat(b0 - 2.4, sec, 0), y, -(d - D));
          }
          p.needsUpdate = true;
          const ix = o.geometry.index.array;
          for (let i = 0; i < 32; i++) {
            const a = i * 2;
            ix.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6);
          }
          o.geometry.index.needsUpdate = true;
          o.geometry.computeBoundingSphere();
          o.position.set(x0, 0, -D);
          o.updateMatrix();
          o.updateMatrixWorld(true);
        }
      }
    );
  }

  /* ---------- red rock country ---------- */
  const tower = (seed, w, l, h, talus, skirt) => rock(butte(w, l, h, { seed, talus, skirt, seg: 40 }));
  add(
    11060,
    640,
    5200,
    () => {
      const g = new T.Group();
      g.add(tower(3, 46, 24, 262, 0.56, 5.6));
      const b = tower(8, 26, 14, 232, 0.58, 6);
      b.position.set(-250, -14, -120);
      b.rotation.y = 0.5;
      const c = tower(5, 78, 20, 210, 0.6, 3);
      c.position.set(215, -18, -330);
      c.rotation.y = -0.3;
      g.add(b, c);
      return g;
    },
    { up: -10, back: 900 }
  );
  add(
    11600,
    330,
    3600,
    () => {
      const g = new T.Group();
      [
        [0, 0, 13, 9, 118, 1],
        [34, -30, 9, 8, 142, 2],
        [58, -72, 12, 8, 104, 4],
        [92, -96, 8, 7, 88, 6]
      ].forEach(q => {
        const t = tower(q[5] + 20, q[2], q[3], q[4], 0.26, 2.2);
        t.position.set(q[0], 0, q[1]);
        g.add(t);
      });
      return g;
    },
    { up: -6, back: 700 }
  );
  /* balanced rock beside the road */
  add(
    9760,
    27,
    2200,
    () => {
      const b = new Build(),
        r = (x, y) => mixc(lin(0xa84f2c), lin(0xd07b48), 0.5 + 0.5 * n1(y * 0.5));
      b.add(new T.CylinderGeometry(1.5, 4.6, 9, 11, 5).translate(0, 4, 0), r, { k: [1, 0, 0] });
      const o = new T.Group();
      o.add(rock(b.done(true)));
      const t = ball(4.4, 2, 0.5, 4, 0.82);
      t.translate(0.5, 11.6, 0);
      const b2 = new Build().add(t, r, { k: [1, 0, 0] });
      o.add(rock(b2.done(true)));
      return o;
    },
    { up: -0.6, back: 260 }
  );
  /* the arch at the overlook, seen against snowy mountains */
  add(
    12528,
    79,
    3400,
    () => {
      const g = new T.Group(),
        a = rock(arch(15.5, 17, 5.2, 5.6, { seed: 4, foot: 0.75, top: 2.4 }));
      g.add(a);
      const b = new Build();
      const base = new T.SphereGeometry(1, 26, 10, 0, TAU, 0, Math.PI / 2);
      base.scale(46, 9, 34);
      base.translate(0, -8.4, 0);
      b.add(base, (x, y, z) => mixc(lin(0xd2814e), lin(0xe4ab7c), 0.5 + 0.5 * n2(x / 9, z / 9)), { k: [0.7, 0, 0] });
      g.add(rock(b.done(true)));
      return g;
    },
    { up: 7, rot: -0.62, back: 420 }
  );
  /* the bowl of hoodoos at Bryce */
  add(
    RT.BOWL.d,
    0,
    5200,
    () => {
      const g = new T.Group();
      g.name = 'bowl';
      return g;
    },
    {
      back: 1500,
      seen: 1720,
      cast: false,
      at: (o, D) => {
        for (const q of o.children) q.geometry.dispose();
        o.clear();
        const B = RT.BOWL;
        if (!B.ready) return;
        o.position.set(roadX(D), 0, -D);
        o.updateMatrix();
        o.updateMatrixWorld(true);
        o.userData.tiles = [];
        B.parts.forEach((p, k) => RT.addJob(tiles(o, D, p, k)));
      },
      look: o => {
        const { tiles, rim } = o.userData;
        for (const q of tiles) {
          q.m.visible = RT.inView(q.x0, q.x1, q.z0, q.z1) && !(rim && behindRim(q, rim));
          if (!q.m.visible) continue;
          const l = RT.version(RT.BOWL_AT[q.k], RT.fromView(q.x0, q.x1, q.z0, q.z1));
          if (l !== q.l) q.m.geometry.setIndex(q.ix[(q.l = l)]);
        }
      }
    }
  );
  for (const shore of [false, true]) RT.sample(water(0, 0, [0, 0], null, shore));
  /* the bowl is cut into eight by five tiles, so that each can be drawn as finely as its distance asks for */
  const TA = 8,
    TB = 5,
    tileIx = [];
  const tiles = function* (o, D, p, k) {
    const B = RT.BOWL,
      W = p.NA + 1,
      n = W * (p.NB + 1),
      P = new Float32Array(n * 3),
      L = new Float32Array(n * 2),
      x0 = roadX(D),
      y0 = RT.baseY(D),
      [a0, a1, u0, u1] = p.box,
      skip = new Uint8Array(n); /* where the finer sheet lies on top */
    for (let i = 0; i < W; i++) {
      const a = p.along(i),
        d = D + a,
        rim = RT.rimOf(d),
        rx = roadX(d),
        sec = 1 / Math.cos(roadT(d)),
        sx = RT.smoothX(d) - rx;
      for (let j = 0, v = i; j <= p.NB; j++, v += W) {
        const u = p.across(rim, j);
        P[v * 3] = rx + RT.lat(u, sec, sx) - x0;
        P[v * 3 + 1] = p.H[v] + y0 - (j < 2 ? 0.35 : 0) - (k && (j > p.NB - 2 || i < 2 || i > p.NA - 2) ? 0.5 : 0);
        P[v * 3 + 2] = -a;
        L[v * 2] = (a - a0) / (a1 - a0);
        L[v * 2 + 1] = (u - u0) / (u1 - u0);
        if (!k && B.fine(a, u, rim, 2)) skip[v] = 1;
      }
      if (i % 8 === 7) yield;
    }
    /* soft shading, worked out once for the whole sheet */
    const N = new Float32Array(n * 3);
    for (let j = 0; j <= p.NB; j++) {
      for (let i = 0; i < W; i++) {
        const v = j * W + i,
          l = v - (i ? 1 : 0),
          r = v + (i < W - 1 ? 1 : 0),
          u = v - (j ? W : 0),
          w = v + (j < p.NB ? W : 0),
          ax = P[r * 3] - P[l * 3],
          ay = P[r * 3 + 1] - P[l * 3 + 1],
          az = P[r * 3 + 2] - P[l * 3 + 2],
          bx = P[w * 3] - P[u * 3],
          by = P[w * 3 + 1] - P[u * 3 + 1],
          bz = P[w * 3 + 2] - P[u * 3 + 2];
        let x = by * az - bz * ay,
          y = bz * ax - bx * az,
          z = bx * ay - by * ax;
        if (y < 0) {
          x = -x;
          y = -y;
          z = -z;
        }
        const q = Math.hypot(x, y, z) || 1;
        N[v * 3] = x / q;
        N[v * 3 + 1] = y / q;
        N[v * 3 + 2] = z / q;
      }
      if (j % 10 === 9) yield;
    }
    /* the edge of the bowl as a line on the map, with its height: it hides what lies below it */
    if (!k)
      o.userData.rim = Array.from({ length: W }, (_, i) => [
        P[i * 3] + x0,
        Math.min(P[i * 3 + 1], P[(W + i) * 3 + 1], P[(2 * W + i) * 3 + 1]),
        P[i * 3 + 2] - D
      ]);
    const cols = p.NA / TA,
      rows = p.NB / TB,
      w = cols + 1,
      V = RT.BOWL_AT[k],
      id = (r, c) => r * w + c;
    tileIx[k] =
      tileIx[k] || V.skip.map(q => new T.BufferAttribute(new Uint16Array(RT.plain(rows, cols, q, false, id)), 1));
    for (let tj = 0; tj < TB; tj++)
      for (let ti = 0; ti < TA; ti++) {
        const m = w * (rows + 1),
          at = { position: [P, 3], normal: [N, 3], aL: [L, 2] },
          g = new T.BufferGeometry(),
          q = { k, l: 0, ix: tileIx[k], x0: 1e9, x1: -1e9, top: -1e9 },
          out = new Uint8Array(m),
          M = new Float32Array(m * 2);
        for (const e in at) {
          const [S, z] = at[e],
            A = new Float32Array(m * z);
          for (let r = 0; r <= rows; r++) {
            const v = ((tj * rows + r) * W + ti * cols) * z;
            A.set(S.subarray(v, v + w * z), r * w * z);
          }
          g.setAttribute(e, new T.BufferAttribute(A, z));
        }
        let hid = 0;
        for (let r = 0; r <= rows; r++)
          for (let c = 0; c <= cols; c++) hid += out[id(r, c)] = skip[(tj * rows + r) * W + ti * cols + c];
        if (hid === m) continue;
        if (hid)
          q.ix = V.skip.map(s => {
            const a = RT.plain(rows, cols, s, false, id),
              b = [];
            for (let i = 0; i < a.length; i += 3)
              if (!(out[a[i]] && out[a[i + 1]] && out[a[i + 2]])) b.push(a[i], a[i + 1], a[i + 2]);
            return new T.BufferAttribute(new Uint16Array(b), 1);
          });
        const A = g.attributes.position.array;
        for (let v = 0; v < A.length; v += 3) {
          q.x0 = Math.min(q.x0, A[v] + x0);
          q.x1 = Math.max(q.x1, A[v] + x0);
          q.top = Math.max(q.top, A[v + 1]);
        }
        q.z1 = A[2] - D;
        q.z0 = A[A.length - 1] - D;
        /* its corners and its middle, to look for over the rim */
        q.at = [0, cols, rows * w, rows * w + cols, (rows >> 1) * w + (cols >> 1)].map(v => [
          A[v * 3] + x0,
          A[v * 3 + 2] - D
        ]);
        yield* RT.slide(
          rows,
          cols,
          V,
          (r, c) => A[id(r, c) * 3 + 1],
          (r, c) => c,
          (r, c, l, y) => (M[id(r, c) * 2 + l] = y)
        );
        g.setAttribute('aM', new T.BufferAttribute(M, 2));
        g.setAttribute('aK', new T.BufferAttribute(new Uint8Array(m * 3), 3));
        g.setIndex(q.ix[0]);
        q.m = new T.Mesh(g, RT.bowlMat[k]);
        /* it carries its own shade; shadows of the pines on the rim would only streak it */
        q.m.receiveShadow = q.m.matrixAutoUpdate = q.m.frustumCulled = q.m.visible = false;
        o.add(q.m);
        q.m.updateMatrixWorld(true);
        o.userData.tiles.push(q);
        yield;
      }
  };
  /* from the road the ground in front of the rim hides most of the bowl. True if no corner of the tile can be seen past it */
  const behindRim = (q, rim) => {
    const { x, y, z } = RT.wedge,
      last = rim.length - 1,
      edge = z => {
        /* the line runs towards smaller z */
        let i = 0,
          j = last;
        while (j - i > 1) {
          const m = (i + j) >> 1;
          if (rim[m][2] > z) i = m;
          else j = m;
        }
        const t = clamp((rim[i][2] - z) / (rim[i][2] - rim[j][2] || 1));
        return [lerp(rim[i][0], rim[j][0], t), lerp(rim[i][1], rim[j][1], t)];
      };
    if (x > edge(z)[0] - 1.5) return false;
    for (const [tx, tz] of q.at) {
      let a = 0,
        b = 1;
      for (let i = 0; i < 9; i++) {
        const t = (a + b) / 2;
        if (lerp(x, tx, t) < edge(lerp(z, tz, t))[0]) a = t;
        else b = t;
      }
      if (lerp(y, q.top + 1, b) > edge(lerp(z, tz, b))[1] - 0.4) return false;
    }
    return true;
  };
  /* two short tunnels through red fins, as on Byway 12 */
  const fin = (iw, ih, ow, oh, T2, s) => {
    const A = 44,
      L1 = 7,
      L2 = 5,
      B = L1 * 2 + L2 * 2,
      se = (w, h, a, e) => {
        const c = Math.cos(a),
          n = Math.sin(a);
        return [w * Math.sign(c) * Math.pow(Math.abs(c), 2 / e), h * Math.pow(Math.max(0, n), 2 / e)];
      },
      C1 = lin(0xc4622f),
      C2 = lin(0xe79a68);
    return grid(
      A,
      B,
      (i, j) => {
        const a = (Math.PI * i) / A,
          I = se(iw, ih, a, 2.6),
          O = se(ow, oh * (1 + 0.24 * n1(i * 0.23 + s) + 0.1 * n1(i * 0.9 + s)), a, 3.4);
        let t, z;
        if (j <= L1) {
          t = 1 - j / L1;
          z = T2 / 2;
        } else if (j <= L1 + L2) {
          t = 0;
          z = T2 / 2 - (T2 * (j - L1)) / L2;
        } else if (j <= L1 * 2 + L2) {
          t = (j - L1 - L2) / L1;
          z = -T2 / 2;
        } else {
          t = 1;
          z = -T2 / 2 + (T2 * (j - L1 * 2 - L2)) / L2;
        }
        const x = lerp(I[0], O[0], t),
          y = lerp(I[1], O[1], t),
          e = Math.sin(Math.PI * clamp(t, 0.02, 0.98));
        if (Math.abs(z) > T2 * 0.49) z += Math.sign(z) * (n2(x / 9 + s, y / 6) * 2.2 * (0.25 + e) - 1.6 * t * t);
        else if (t === 0) return [x * (1 + 0.05 * n2(z / 4, i * 0.4)), y * (1 + 0.05 * n2(z / 4, i * 0.4)) - 0.5, z];
        return [x + n2(y / 5, z / 5 + s) * 1.3 * t, y - 0.5, z];
      },
      (i, j) => mixc(C1, C2, 0.5 + 0.5 * n2(i * 0.3, j * 0.5 + s)),
      false,
      () => K(1)
    );
  };
  TUNNELS.forEach((t, i) =>
    add(
      t,
      0,
      2600,
      () => {
        const g = new T.Group();
        g.add(rock(fin(6.3, 7.4, 48, 21 + i * 4, 15 + i * 4, 11 + i * 5)));
        return g;
      },
      { road: true, up: -0.3, back: 300, tunnel: true }
    )
  );

  /* ---------- Horseshoe Bend ---------- */
  {
    const C = [0, 350],
      RR = 172,
      DEP = 134,
      NE = 44 * DEG,
      e1 = [Math.sin(NE) * RR, 350 + Math.cos(NE) * RR];
    const legs = [
      [e1, [205, 580]],
      [
        [205, 580],
        [420, 660]
      ],
      [
        [420, 660],
        [760, 670]
      ]
    ];
    const seg = (a, b, p, q) => {
      const x = q[0] - p[0],
        y = q[1] - p[1],
        t = clamp(((a - p[0]) * x + (b - p[1]) * y) / (x * x + y * y));
      return Math.hypot(a - p[0] - x * t, b - p[1] - y * t);
    };
    const dist = (a, b) => {
      const ang = Math.atan2(Math.abs(a), b - C[1]);
      let d = ang > NE ? Math.abs(Math.hypot(a, b - C[1]) - RR) : 1e9;
      const A = Math.abs(a);
      for (const [p, q] of legs) d = Math.min(d, seg(A, b, p, q));
      return d;
    };
    const NA = 150,
      NB = 132; /* points crowd together near the rim you stand on */
    const bAt = (() => {
        const o = [],
          N = 800,
          w = b => 1 / (3 + b * 0.012) + 0.62 * Math.exp(-(((b - 92) / 34) ** 2));
        let s = 0;
        const c = [0];
        for (let i = 0; i < N; i++) {
          s += w(((i + 0.5) / N) * 1092);
          c.push(s);
        }
        for (let j = 0, i = 0; j <= NB; j++) {
          const t = (s * j) / NB;
          while (i < N && c[i + 1] < t) i++;
          o.push(-3 + (1092 * (i + clamp((t - c[i]) / (c[i + 1] - c[i] || 1)))) / N);
        }
        return o;
      })(),
      aAt = i => {
        const t = (2 * i) / NA - 1;
        return (BEND_R + 14) * (0.36 * t + 0.64 * t * t * t);
      };
    add(
      BEND_D,
      0,
      3600,
      () => {
        const g = new T.Group();
        g.name = 'bend';
        return g;
      },
      {
        back: 900,
        cast: false,
        at: (o, D) => {
          for (const q of o.children) q.geometry.dispose();
          o.clear();
          RT.addJob(
            (function* () {
              const P = RT.Prof(),
                x0 = roadX(D),
                y0 = roadY(D),
                pos = [],
                cc = [],
                kk = [],
                ll = [],
                ix = [],
                T0 = lin(0xa9552f),
                C1 = lin(0xc4683c),
                C2 = lin(0xe0a878),
                RIM = lin(0xd79a68);
              const rowsH = [];
              for (let i = 0; i <= NA; i++) {
                const a = aAt(i),
                  d = D + a;
                RT.wholeRow(d, P);
                const sec = 1 / Math.cos(roadT(d)),
                  sx = RT.smoothX(d) - roadX(d),
                  rx = roadX(d);
                for (let j = 0; j <= NB; j++) {
                  const b = bAt[j],
                    u = BEND_CUT + b;
                  let h = u > P.u[RT.M - 1] ? RT.far(d, u, 1) : RT.across(P, u);
                  const eg = ss(BEND_R, BEND_R - 90, Math.abs(a)) * ss(1085, 960, b);
                  h = lerp(
                    h,
                    y0 + 1.1 + (b < 60 ? 0 : 5 * n2(d / 60, u / 60) + 3 * n2(d / 21, u / 21)) * ss(4, 80, b),
                    eg * ss(-3, 40, b) * 0.92 + (b < 40 ? eg * 0.08 : 0)
                  );
                  if (b < 6) h = lerp(roadY(d) + 1.0, h, clamp(b / 6));
                  const cl = 1 - 0.85 * Math.exp(-((a / 60) ** 2)) * ss(190, 120, b),
                    q = dist(a, b) + (11 * n2(a / 38, b / 38) + 5 * n2(a / 13, b / 13)) * cl,
                    wall =
                      q < 35
                        ? 0
                        : q < 56
                          ? 0.02 + (0.22 * (q - 35)) / 21
                          : q < 60
                            ? 0.24 + (0.32 * (q - 56)) / 4
                            : q < 69
                              ? 0.56 + (0.06 * (q - 60)) / 9
                              : q < 73
                                ? 0.62 + (0.3 * (q - 69)) / 4
                                : q < 86
                                  ? 0.92 + (0.08 * (q - 73)) / 13
                                  : 1;
                  const f = lerp(1, wall, eg),
                    hh = lerp(y0 - DEP - 2.4, h, f),
                    nn = 0.5 + 0.5 * n2(a / 17, b / 17);
                  pos.push(rx + RT.lat(u, sec, sx) - x0, hh, -a);
                  const c =
                    f >= 0.999
                      ? mixc(RIM, C2, nn)
                      : f > 0.27
                        ? mixc(C1, C2, nn * 0.7)
                        : mixc(mixc(lin(0x6f8a45), T0, ss(33, 46, q)), C1, nn * 0.3);
                  cc.push(...c);
                  kk.push(f > 0.27 ? 0.95 : 0.5, 0, 0);
                  ll.push(u, (1 - eg) * ss(P.t0, P.t1, u));
                }
                if (i % 3 === 2) yield;
              }
              const s = NB + 1;
              for (let i = 0; i < NA; i++)
                for (let j = 0; j < NB; j++) {
                  const a = i * s + j;
                  ix.push(a, a + 1, a + s, a + 1, a + s + 1, a + s);
                }
              const g = new T.BufferGeometry();
              g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
              g.setAttribute('color', new T.Float32BufferAttribute(cc, 3));
              g.setAttribute('aK', new T.Float32BufferAttribute(kk, 3));
              g.setAttribute('aL', new T.Float32BufferAttribute(ll, 2));
              yield;
              g.setIndex(ix);
              g.computeVertexNormals();
              yield;
              const me = new T.Mesh(g, RT.landMat);
              me.receiveShadow = true;
              o.add(me);
              /* the river itself, a flat sheet under the walls */
              const w = new T.PlaneGeometry(1500, 820, 100, 56);
              w.rotateX(-Math.PI / 2);
              {
                const wp = w.attributes.position,
                  S = new Float32Array(wp.count);
                for (let i = 0; i < wp.count; i++) {
                  const a = -wp.getZ(i),
                    b = wp.getX(i) + BEND_CUT + 410 + x0 - roadX(D + a) - BEND_CUT;
                  S[i] = Math.min(
                    3,
                    (dist(a, b) +
                      (11 * n2(a / 38, b / 38) + 5 * n2(a / 13, b / 13)) *
                        (1 - 0.85 * Math.exp(-((a / 60) ** 2)) * ss(190, 120, b))) /
                      35
                  );
                }
                w.setAttribute('aS', new T.BufferAttribute(S, 1));
              }
              const wm = new T.Mesh(w, gorgeMat);
              bend = wm;
              wm.position.set(BEND_CUT + 410, y0 + 1.1 - DEP + 0.6, 0);
              wm.updateMatrix();
              wm.matrixAutoUpdate = false;
              me.matrixAutoUpdate = false;
              o.add(wm);
              o.position.set(x0, 0, -D);
              o.updateMatrix();
              o.updateMatrixWorld(true);
            })()
          );
        }
      }
    );
  }

  /* ---------- Monument Valley ---------- */
  const mitten = (seed, side) => () => {
    const g = new T.Group();
    g.add(rock(butte(78, 58, 226, { seed, talus: 0.4, skirt: 1.5 })));
    const t = rock(butte(13, 15, 206, { seed: seed + 9, talus: 0.42, skirt: 5.4, seg: 26 }));
    t.position.set(side * 112, -2, 18);
    g.add(t);
    return g;
  };
  add(22390, 470, 7000, mitten(2, 1), { up: -8, rot: 0.1, back: 1500 });
  add(22830, 1090, 7000, mitten(6, -1), { up: -8, rot: -0.2, back: 1500 });
  add(22080, 1130, 7000, () => rock(butte(104, 82, 214, { seed: 12, talus: 0.42, skirt: 1.35 })), {
    up: -8,
    back: 1500
  });
  for (const [d, u, w, l, h, s, t, k] of [
    [23420, -270, 74, 60, 238, 41, 0.42, 1.7],
    [23640, 410, 116, 74, 262, 43, 0.4, 1.3],
    [23900, -640, 210, 110, 250, 45, 0.42, 1.0],
    [23380, 880, 120, 90, 232, 47, 0.42, 1.3],
    [24050, 640, 80, 66, 280, 49, 0.42, 1.6],
    [22700, -820, 330, 150, 208, 15, 0.46, 0.9],
    [24350, -1500, 520, 260, 205, 17, 0.44, 0.8],
    [24250, 760, 210, 110, 196, 19, 0.42, 1.1],
    [21450, -1650, 380, 240, 178, 23, 0.45, 0.8],
    [20650, -1250, 120, 90, 196, 27, 0.42, 1.3],
    [20900, 1900, 460, 210, 190, 29, 0.44, 0.8],
    [23600, 1750, 150, 90, 210, 31, 0.42, 1.2],
    [19900, 1500, 160, 110, 170, 37, 0.44, 1.2]
  ])
    add(d, u, 7000, () => rock(butte(w, l, h, { seed: s, talus: t, skirt: k, seg: w > 250 ? 90 : 56 })), {
      up: -9,
      back: 1700,
      rot: n1(s)
    });
  /* a low mesa with a railway tunnel in its foot */
  add(19286, -331, 5200, () => rock(butte(80, 56, 112, { seed: 52, talus: 0.45, skirt: 1.3, seg: 60 })), {
    up: -5,
    back: 900
  });
  /* slim spires */
  add(
    23020,
    -300,
    6000,
    () => {
      const g = new T.Group();
      [
        [0, 0, 7, 6, 128, 1],
        [24, 10, 9, 7, 96, 2],
        [44, 0, 6, 6, 112, 3],
        [-22, 14, 11, 8, 74, 4]
      ].forEach(q => {
        const t = rock(butte(q[2], q[3], q[4], { seed: q[5] + 50, talus: 0.22, skirt: 3, seg: 20 }));
        t.position.set(q[0], 0, q[1]);
        g.add(t);
      });
      return g;
    },
    { up: -4, back: 900 }
  );

  /* ---------- signs, drawn on one sheet ---------- */
  const sheet = document.createElement('canvas');
  sheet.width = 2048;
  sheet.height = 2048;
  const X = sheet.getContext('2d');
  let signTex = null;
  const cells = {};
  let cx = 8,
    cy = 8,
    rowH = 0;
  const FONT = (w, s) => `${w} ${s}px "Overpass", "Highway Gothic", "Interstate", "Helvetica Neue", Arial, sans-serif`,
    FPARK = (w, s) => `${w} ${s}px "National Park", "Overpass", "Trebuchet MS", Arial, sans-serif`;
  const cell = (id, w, h, draw) => {
    if (cx + w + 8 > 2048) {
      cx = 8;
      cy += rowH + 8;
      rowH = 0;
    }
    X.save();
    X.translate(cx, cy);
    draw(w, h);
    X.restore();
    cells[id] = [cx / 2048, 1 - (cy + h) / 2048, (cx + w) / 2048, 1 - cy / 2048];
    cx += w + 8;
    rowH = Math.max(rowH, h);
  };
  const rr = (x, y, w, h, r) => {
    X.beginPath();
    X.roundRect ? X.roundRect(x, y, w, h, r) : X.rect(x, y, w, h);
  };
  const board = (w, h, bg, fg, r = 26, b = 7) => {
    X.fillStyle = bg;
    rr(0, 0, w, h, r);
    X.fill();
    X.strokeStyle = fg;
    X.lineWidth = b;
    rr(b * 1.4, b * 1.4, w - b * 2.8, h - b * 2.8, r - 8);
    X.stroke();
  };
  const text = (s, x, y, font, fill, max, al = 'center') => {
    X.font = font;
    X.fillStyle = fill;
    X.textAlign = al;
    X.textBaseline = 'middle';
    X.fillText(s, x, y, max);
  };
  const BROWN = '#5a3719',
    CREAM = '#f6ecd6',
    GREEN = '#0c5c3a';
  const usShield = (w, h, n) => {
    X.fillStyle = '#111';
    rr(0, 0, w, h, 18);
    X.fill();
    X.fillStyle = '#fff';
    X.beginPath();
    const s = (x, y) => [x * w, y * h];
    X.moveTo(...s(0.5, 0.1));
    X.bezierCurveTo(...s(0.42, 0.16), ...s(0.3, 0.15), ...s(0.22, 0.08));
    X.lineTo(...s(0.1, 0.2));
    X.bezierCurveTo(...s(0.17, 0.34), ...s(0.05, 0.46), ...s(0.07, 0.62));
    X.bezierCurveTo(...s(0.09, 0.82), ...s(0.34, 0.84), ...s(0.5, 0.94));
    X.bezierCurveTo(...s(0.66, 0.84), ...s(0.91, 0.82), ...s(0.93, 0.62));
    X.bezierCurveTo(...s(0.95, 0.46), ...s(0.83, 0.34), ...s(0.9, 0.2));
    X.lineTo(...s(0.78, 0.08));
    X.bezierCurveTo(...s(0.7, 0.15), ...s(0.58, 0.16), ...s(0.5, 0.1));
    X.fill();
    text(n, w / 2, h * 0.55, FONT(800, h * (n.length > 2 ? 0.4 : 0.46)), '#111', w * 0.76);
  };
  const drawSigns = () => {
    for (const s of STOPS) {
      cell('ahead-' + s.id, 460, 216, (w, h) => {
        board(w, h, BROWN, CREAM);
        text(s.name, w / 2, 66, FPARK(700, 46), CREAM, w - 50);
        text('Scenic view', w / 2, 118, FONT(700, 36), CREAM, w - 50);
        text('¼ mile', w / 2, 166, FONT(700, 38), CREAM, w - 50);
      });
      cell('here-' + s.id, 460, 150, (w, h) => {
        board(w, h, BROWN, CREAM);
        text(s.name, w / 2 - 34, 78, FPARK(700, 46), CREAM, w - 150);
        X.strokeStyle = CREAM;
        X.lineWidth = 12;
        X.lineCap = 'round';
        X.lineJoin = 'round';
        X.beginPath();
        X.moveTo(w - 100, 98);
        X.lineTo(w - 54, 52);
        X.moveTo(w - 90, 50);
        X.lineTo(w - 52, 50);
        X.lineTo(w - 52, 88);
        X.stroke();
      });
    }
    const hills = {
      CO: (w, h) => {
        X.fillStyle = '#e7b53c';
        X.beginPath();
        X.moveTo(0, h);
        X.lineTo(0, h * 0.74);
        X.lineTo(w * 0.16, h * 0.5);
        X.lineTo(w * 0.27, h * 0.66);
        X.lineTo(w * 0.42, h * 0.4);
        X.lineTo(w * 0.58, h * 0.68);
        X.lineTo(w * 0.72, h * 0.48);
        X.lineTo(w * 0.88, h * 0.7);
        X.lineTo(w, h * 0.58);
        X.lineTo(w, h);
        X.fill();
        X.fillStyle = '#fff7e6';
        for (const [a, b, c] of [
          [0.16, 0.5, 0.05],
          [0.42, 0.4, 0.07],
          [0.72, 0.48, 0.06]
        ]) {
          X.beginPath();
          X.moveTo(w * a, h * b);
          X.lineTo(w * (a - c), h * (b + 0.13));
          X.lineTo(w * a, h * (b + 0.09));
          X.lineTo(w * (a + c), h * (b + 0.14));
          X.fill();
        }
      },
      UT: (w, h) => {
        X.fillStyle = '#d8703a';
        X.fillRect(0, h * 0.72, w, h * 0.28);
        X.lineWidth = h * 0.11;
        X.strokeStyle = '#d8703a';
        X.beginPath();
        X.ellipse(w * 0.74, h * 0.74, w * 0.115, h * 0.27, 0, Math.PI, 0);
        X.stroke();
        X.beginPath();
        X.moveTo(w * 0.06, h * 0.74);
        X.lineTo(w * 0.1, h * 0.5);
        X.lineTo(w * 0.26, h * 0.5);
        X.lineTo(w * 0.31, h * 0.74);
        X.fill();
      },
      AZ: (w, h) => {
        X.fillStyle = '#f0a63a';
        X.beginPath();
        X.arc(w * 0.5, h * 0.8, h * 0.34, Math.PI, 0);
        X.fill();
        X.fillStyle = '#8f3520';
        X.fillRect(0, h * 0.78, w, h * 0.22);
        X.fillStyle = '#2f5b3f';
        const q = (x, y, a, b) => {
          rr(w * x, h * y, w * a, h * b, 12);
          X.fill();
        };
        q(0.8, 0.44, 0.036, 0.36);
        q(0.755, 0.54, 0.026, 0.13);
        q(0.755, 0.63, 0.06, 0.05);
        q(0.85, 0.5, 0.026, 0.15);
        q(0.82, 0.61, 0.055, 0.05);
      }
    };
    for (const l of LEGS)
      cell('state-' + l.id, 620, 330, (w, h) => {
        X.save();
        rr(0, 0, w, h, 34);
        X.clip();
        X.fillStyle = l.id === 'CO' ? '#23507a' : l.id === 'UT' ? '#1f3f52' : '#b9481f';
        X.fillRect(0, 0, w, h);
        hills[l.id](w, h);
        X.restore();
        X.strokeStyle = CREAM;
        X.lineWidth = 12;
        rr(10, 10, w - 20, h - 20, 26);
        X.stroke();
        text('Welcome to', w / 2, 62, FPARK(600, 44), CREAM, w - 60);
        text(l.state, w / 2, 122, FPARK(800, 84), CREAM, w - 70);
      });
    cell('elev-red', 520, 180, (w, h) => {
      board(w, h, GREEN, '#fff');
      text('Red Mountain Pass', w / 2, 62, FONT(700, 48), '#fff', w - 44);
      text('Elevation 11,018 ft', w / 2, 122, FONT(700, 42), '#fff', w - 44);
    });
    cell('elev-molas', 520, 180, (w, h) => {
      board(w, h, GREEN, '#fff');
      text('Molas Pass', w / 2, 62, FONT(700, 48), '#fff', w - 44);
      text('Elevation 10,910 ft', w / 2, 122, FONT(700, 42), '#fff', w - 44);
    });
    cell('us550', 170, 170, (w, h) => usShield(w, h, '550'));
    cell('us163', 170, 170, (w, h) => usShield(w, h, '163'));
    cell('us89', 170, 170, (w, h) => usShield(w, h, '89'));
    cell('ut12', 170, 170, (w, h) => {
      X.fillStyle = '#111';
      rr(0, 0, w, h, 18);
      X.fill();
      X.fillStyle = '#fff';
      rr(12, 12, w - 24, h - 24, 40);
      X.fill();
      text('Utah', w / 2, 44, FONT(700, 32), '#111', w - 60);
      text('12', w / 2, 104, FONT(800, 92), '#111', w - 40);
    });
    cell('limit', 150, 190, (w, h) => {
      board(w, h, '#fdfdfb', '#111', 16, 5);
      text('SPEED', w / 2, 40, FONT(800, 34), '#111', w - 24);
      text('LIMIT', w / 2, 74, FONT(800, 34), '#111', w - 24);
      text('55', w / 2, 136, FONT(800, 88), '#111', w - 24);
    });
    const dia = (w, h, f) => {
      X.save();
      X.translate(w / 2, h / 2);
      X.rotate(Math.PI / 4);
      const s = w * 0.68;
      X.fillStyle = '#f4b61f';
      rr(-s / 2, -s / 2, s, s, 16);
      X.fill();
      X.strokeStyle = '#111';
      X.lineWidth = 5;
      rr(-s / 2 + 9, -s / 2 + 9, s - 18, s - 18, 10);
      X.stroke();
      X.restore();
      X.fillStyle = X.strokeStyle = '#111';
      f(w, h);
    };
    cell('curve', 220, 220, (w, h) =>
      dia(w, h, () => {
        X.lineWidth = 17;
        X.lineCap = 'butt';
        X.beginPath();
        X.moveTo(98, 160);
        X.bezierCurveTo(98, 118, 128, 126, 126, 82);
        X.stroke();
        X.beginPath();
        X.moveTo(104, 88);
        X.lineTo(126, 52);
        X.lineTo(148, 88);
        X.fill();
      })
    );
    cell('elk', 220, 220, (w, h) =>
      dia(w, h, () => {
        X.beginPath();
        X.ellipse(108, 116, 34, 15, -0.06, 0, TAU);
        X.fill();
        X.beginPath();
        X.moveTo(130, 116);
        X.lineTo(150, 82);
        X.lineTo(170, 88);
        X.lineTo(168, 96);
        X.lineTo(156, 98);
        X.lineTo(142, 126);
        X.fill();
        X.lineWidth = 6;
        X.lineCap = 'round';
        X.beginPath();
        for (const [a, b, c, d] of [
          [82, 122, 76, 160],
          [92, 124, 94, 160],
          [126, 122, 124, 160],
          [136, 120, 142, 158],
          [150, 84, 136, 56],
          [144, 72, 126, 68],
          [152, 84, 158, 56],
          [156, 66, 168, 60]
        ]) {
          X.moveTo(a, b);
          X.lineTo(c, d);
        }
        X.stroke();
      })
    );
    cell('neon-motel', 420, 210, (w, h) => {
      X.fillStyle = '#17131d';
      rr(0, 0, w, h, 30);
      X.fill();
      X.shadowBlur = 22;
      X.shadowColor = '#ff5a3c';
      X.strokeStyle = '#ff8a5c';
      X.lineWidth = 8;
      rr(14, 14, w - 28, h - 28, 22);
      X.stroke();
      text('MOTEL', w / 2, 84, FPARK(800, 96), '#ffd9b8', w - 60);
      X.shadowColor = '#35e0d0';
      text('Vacancy', w / 2, 158, FPARK(700, 48), '#a8fff4', w - 60);
    });
    cell('neon-diner', 420, 210, (w, h) => {
      X.fillStyle = '#17131d';
      rr(0, 0, w, h, 30);
      X.fill();
      X.shadowBlur = 22;
      X.shadowColor = '#35e0d0';
      X.strokeStyle = '#8ff7ec';
      X.lineWidth = 8;
      rr(14, 14, w - 28, h - 28, 22);
      X.stroke();
      X.shadowColor = '#ff4f86';
      text('DINER', w / 2, 86, FPARK(800, 98), '#ffc4d6', w - 60);
      X.shadowColor = '#ffb02e';
      text('Pie · Coffee', w / 2, 160, FPARK(700, 44), '#ffe2ac', w - 60);
    });
    cell('gas', 200, 260, (w, h) => {
      board(w, h, '#f6f1e2', '#b5341d', 22, 9);
      text('GAS', w / 2, 74, FPARK(800, 78), '#b5341d', w - 30);
      text('Coldwater', w / 2, 142, FPARK(700, 34), '#264d63', w - 30);
      text('Trading', w / 2, 180, FPARK(700, 34), '#264d63', w - 30);
      text('Post', w / 2, 216, FPARK(700, 34), '#264d63', w - 30);
    });
    cell('panel', 300, 170, (w, h) => {
      X.fillStyle = '#6d4a2a';
      X.fillRect(0, 0, w, h);
      X.fillStyle = '#efe4c8';
      X.fillRect(10, 10, w - 20, h - 20);
      X.fillStyle = '#86a9b8';
      X.fillRect(20, 22, 124, 88);
      X.fillStyle = '#b3653a';
      X.beginPath();
      X.moveTo(20, 110);
      X.lineTo(50, 60);
      X.lineTo(88, 60);
      X.lineTo(100, 96);
      X.lineTo(144, 82);
      X.lineTo(144, 110);
      X.fill();
      X.fillStyle = '#5a4630';
      for (let i = 0; i < 9; i++) X.fillRect(158, 26 + i * 14, i % 4 === 3 ? 70 : 118, 5);
      X.fillRect(20, 122, 100, 5);
      X.fillRect(20, 136, 120, 5);
    });
    cell('back', 40, 40, (w, h) => {
      X.fillStyle = '#8b9094';
      X.fillRect(0, 0, w, h);
    });
    if (signTex) signTex.needsUpdate = true;
  };
  let signMat, neonMat;
  const face = (id, w, h, mat, x = 0, y = 0, z = 0) => {
    const c = cells[id],
      g = new T.PlaneGeometry(w, h),
      u = g.attributes.uv;
    for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) ? c[2] : c[0], u.getY(i) ? c[3] : c[1]);
    const o = new T.Mesh(g, mat || signMat);
    o.position.set(x, y, z);
    return o;
  };
  const sign = (id, w, h, lift, wood) => () => {
    const g = new T.Group(),
      b = new Build(),
      P = wood ? 0x6d4b2f : 0x8c9196,
      r = wood ? 0.09 : 0.045;
    const xs = w > 1.4 ? [-w * 0.34, w * 0.34] : [0];
    for (const x of xs) b.add(cyl(r, r, lift + h + 0.3, 6).translate(x, -0.5, -0.06), P);
    b.add(box(w, h, 0.05, 0, lift, -0.032), wood ? 0x5a3a22 : 0x9aa0a4);
    g.add(solid(b.done(true)), face(id, w, h, null, 0, lift + h / 2, 0.002));
    return g;
  };

  const layout = () => {
    for (const s of STOPS) {
      add(s.d - 400, 7.7, 620, sign('ahead-' + s.id, 3.0, 1.41, 1.35), { back: 40 });
      add(s.d - 72, 7.6, 620, sign('here-' + s.id, 2.7, 0.88, 1.2), { back: 40 });
    }
    ['CO', 'UT', 'AZ'].forEach((q, i) =>
      add(RT.WELCOME[i], 9.6, 1400, sign('state-' + q, 5.2, 2.77, 0.9, true), { back: 40 })
    );
    add(6075, 18.5, 900, sign('elev-red', 3.4, 1.18, 1.5), { back: 60 });
    add(7925, 18.5, 900, sign('elev-molas', 3.4, 1.18, 1.5), { back: 60 });
    for (const [d, id] of [
      [570, 'us550'],
      [4500, 'us550'],
      [7300, 'us550'],
      [9300, 'ut12'],
      [13400, 'ut12'],
      [16700, 'ut12'],
      [17800, 'us89'],
      [19700, 'us163'],
      [22300, 'us163']
    ])
      add(d, 7, 420, sign(id, 0.78, 0.78, 1.7), { back: 20 });
    for (const d of [680, 4650, 9500, 15150, 19480, 24000])
      add(d, 7, 420, sign('limit', 0.76, 0.96, 1.6), { back: 20 });
    for (const d of [1500, 4950, 5250, 7000, 14850, 11250])
      add(d, 7.1, 420, sign('curve', 1.0, 1.0, 1.6), { back: 20 });
    for (const d of [2050, 3250]) add(d, 7.1, 420, sign('elk', 1.0, 1.0, 1.6), { back: 20 });

    /* pull-outs: log rail, bench and a panel about the view */
    for (const s of STOPS)
      add(
        s.d,
        0,
        700,
        () => {
          const b = new Build(),
            W1 = 0x7a5a3c,
            W2 = 0x8f6d4b;
          const g = new T.Group();
          g.userData.s = s;
          g.userData.lot = s;
          const uR = 20.4;
          for (let i = -5; i <= 5; i++) {
            b.add(cyl(0.13, 0.15, 1.05, 7).translate(uR, -0.15, i * 5), W1);
            if (i < 5)
              for (const y of [0.42, 0.8])
                b.add(
                  new T.CylinderGeometry(0.075, 0.085, 5, 6).rotateX(Math.PI / 2).translate(uR, y, i * 5 + 2.5),
                  y > 0.6 ? W2 : W1
                );
          }
          b.add(box(0.5, 0.08, 1.9, 17.6, 0.44, 9), W2)
            .add(box(0.09, 0.46, 0.1, 17.6, 0, 8.3), W1)
            .add(box(0.09, 0.46, 0.1, 17.6, 0, 9.7), W1);
          b.add(box(0.06, 0.9, 0.06, 18.9, 0, 5.5), 0x5d5148).add(box(0.06, 0.9, 0.06, 18.9, 0, 4.5), 0x5d5148);
          g.add(solid(b.done(true)));
          const p = face('panel', 1.3, 0.74, null, 18.86, 1.02, 5);
          p.rotation.set(-0.7, Math.PI / 2, 0, 'YXZ');
          p.rotation.y = -Math.PI / 2;
          g.add(p);
          return g;
        },
        { road: true, up: -0.2, back: 90 }
      );

    /* small parts every building shares. A window: frame, glass and crossbars, facing x or z; lit ones glow after dark */
    const BOARD = { k: [0, 0, 1] },
      LAP = { k: [0, 0, 2] },
      METAL = { k: [0, 0, 3] },
      PLASTER = { k: [0, 0, 4] },
      STONE = { k: [0, 0, 5] };
    const win = (b, x, y, z, w, h, ax, lit, trim = 0xf0e9da) => {
      const s = ax === 'x',
        B = (ww, hh, t, dx, dy, dz, c, o) =>
          b.add(s ? box(t, hh, ww, x + dz, y + dy, z + dx) : box(ww, hh, t, x + dx, y + dy, z + dz), c, o);
      B(w + 0.24, h + 0.24, 0.1, 0, -0.12, 0, trim);
      B(w, h, 0.14, 0, 0, 0, lit ? 0xffd890 : 0x2b3a44, { k: [lit ? 1.6 : 0, 0, 0] });
      B(0.06, h, 0.17, 0, 0, 0, trim);
      B(w, 0.06, 0.17, 0, h * 0.52, 0, trim);
      B(w + 0.36, 0.08, 0.26, 0, -0.18, 0, trim);
    };
    const gable = (b, w, l, h, rh, x, z, wall, roof, how, over, ov = 0.5) => {
      b.add(box(w, h, l, x, 0, z), wall, how);
      const s = new T.Shape([new T.Vector2(-w / 2, 0), new T.Vector2(w / 2, 0), new T.Vector2(0, rh)]);
      b.add(new T.ExtrudeGeometry(s, { depth: l, bevelEnabled: false }).translate(x, h, z - l / 2), wall, how);
      const a = Math.atan2(rh, w / 2),
        L = Math.hypot(rh, w / 2) + ov;
      for (const q of [-1, 1])
        b.add(
          new T.BoxGeometry(L, 0.14, l + ov * 2)
            .rotateZ(-q * a)
            .translate(x + q * (w / 4 + ov * 0.3), h + rh / 2 + 0.02, z),
          roof,
          over || {}
        );
      b.add(box(0.34, 0.12, l + ov * 2 + 0.04, x, h + rh + 0.02, z), roof);
    };
    /* ground height at a spot beside a building, measured from the building's own floor */
    const lay = (d, u, rot) => {
      const a = rot - roadT(d),
        X0 = worldX(d, u),
        y0 = plainH(d, u),
        c = Math.cos(a),
        q = Math.sin(a);
      return (x, z) => {
        const D = d + x * q - z * c,
          wx = X0 + x * c + z * q;
        return plainH(D, (wx - roadX(D)) * Math.cos(roadT(D))) - y0;
      };
    };
    /* a pool of lamplight on the ground after dark */
    let poolMat = null;
    const pool = (g, at, x, z, r, c = 0xffc98a, k = 0.55) => {
      poolMat = poolMat || {};
      const mt =
        poolMat[c] ||
        (poolMat[c] = RT.glow('pool', {
          map: RT.glowTex,
          color: c,
          add: true,
          fend: 'outgoingLight*=smoothstep(.12,.65,uNight)*.42;'
        }));
      const q = new T.PlaneGeometry(r * 2, r * 2, 6, 6).rotateX(-Math.PI / 2),
        P = q.attributes.position;
      for (let i = 0; i < P.count; i++) P.setY(i, at(x + P.getX(i), z + P.getZ(i)) + 0.1);
      const o = new T.Mesh(q, mt);
      o.position.set(x, 0, z);
      o.renderOrder = 1;
      o.userData.flat = 1;
      g.add(o);
    };
    const foot = (b, w, l, x, z, deep = 2.6) => b.add(box(w + 0.3, deep + 0.35, l + 0.3, x, -deep, z), 0x8b8378, STONE);
    /* a ranch in the aspen valley: red barn with a hay loft and lean-to, a white house with a porch, corral and hay */
    add(
      930,
      -64,
      1500,
      () => {
        const at = lay(930, -64, 1.25),
          b = new Build(),
          R1 = 0xa23a28,
          R2 = 0x842c20,
          W = 0xeee6d6,
          S = 0x7b8084;
        foot(b, 11, 17, 0, 0);
        gable(b, 11, 17, 5.2, 4.4, 0, 0, R1, S, BOARD, METAL);
        foot(b, 4, 13, -7.4, -1);
        b.add(box(4, 3.3, 13, -7.4, 0, -1), R1, BOARD).add(
          new T.BoxGeometry(4.9, 0.14, 13.8).rotateZ(0.33).translate(-7.5, 4.0, -1),
          S,
          METAL
        );
        b.add(box(4.5, 4.3, 0.14, 0, 0, 8.56), W).add(box(4.1, 3.95, 0.16, 0, 0.05, 8.58), R2, BOARD);
        for (const q of [-1, 1]) {
          b.add(new T.BoxGeometry(0.2, 5.35, 0.06).rotateZ(q * 0.82).translate(0, 2.05, 8.7), W);
          b.add(new T.BoxGeometry(6.9, 0.3, 0.16).rotateZ(-q * 0.675).translate(q * 2.86, 7.36, 8.62), W);
          b.add(box(0.3, 5.2, 0.3, q * 5.42, 0, 8.42), W);
        }
        b.add(box(1.9, 1.9, 0.14, 0, 5.9, 8.56), W).add(box(1.5, 1.5, 0.16, 0, 6.1, 8.58), R2, BOARD);
        for (const q of [-1, 1])
          b.add(new T.BoxGeometry(0.13, 2.0, 0.06).rotateZ(q * 0.785).translate(0, 6.85, 8.7), W);
        b.add(box(0.2, 0.2, 1.7, 0, 8.7, 9.1), 0x5a4030);
        for (const z of [-5.4, -1.2, 3]) {
          win(b, 5.53, 2.0, z, 1.0, 1.1, 'x', z > 2);
        }
        win(b, -7.4, 1.3, 5.55, 0.9, 0.9, 'z');
        b.add(box(1.7, 1.5, 1.7, 0, 9.5, -1), W, LAP)
          .add(new T.ConeGeometry(1.45, 1.1, 4).rotateY(Math.PI / 4).translate(0, 11.5, -1), S)
          .add(cyl(0.03, 0.03, 1.5, 5).translate(0, 12, -1), 0x3a3a3a)
          .add(box(0.9, 0.22, 0.03, 0.1, 12.9, -1), 0x3a3a3a);
        for (const q of [-1, 1]) b.add(box(0.06, 0.8, 0.9, q * 0.86, 9.85, -1), 0x5a5a58);
        /* the house stands on its own level, on a stone base as deep as the slope needs */
        const hx = 21,
          hz = 9,
          hy = [
            [-4, -5.5],
            [4, -5.5],
            [4, 5.5],
            [-4, 5.5],
            [0, 0]
          ].map(q => at(hx + q[0], hz + q[1])),
          top = Math.max(...hy) + 0.15,
          h2 = new Build();
        foot(h2, 8, 11, hx, hz, top - Math.min(...hy) + 1.2);
        gable(h2, 8, 11, 3.2, 2.7, hx, hz, 0xf1eadb, 0x5a4b43, LAP, null);
        for (const x of [-2.4, 2.4]) win(h2, hx + x, 1.0, hz + 5.53, 1.1, 1.3, 'z', true);
        win(h2, hx, 3.7, hz + 5.53, 0.9, 0.9, 'z', true);
        for (const z of [-3, 0, 3]) win(h2, hx - 4.03, 1.0, hz + z, 1.0, 1.25, 'x', z === 0);
        h2.add(box(1.0, 2.1, 0.1, hx, 0, hz + 5.54), 0x7a3a28).add(box(1.3, 2.3, 0.06, hx, 0, hz + 5.52), W);
        h2.add(box(8.4, 0.3, 2.6, hx, -0.15, hz + 6.8), 0x9a8670, BOARD).add(
          new T.BoxGeometry(8.8, 0.12, 3.0).rotateX(0.2).translate(hx, 2.95, hz + 6.9),
          0x5a4b43
        );
        for (const x of [-3.9, -1.4, 1.4, 3.9]) h2.add(box(0.14, 2.75, 0.14, hx + x, 0.1, hz + 7.9), W);
        for (const x of [-2.65, 2.65])
          h2.add(box(2.4, 0.08, 0.06, hx + x, 0.95, hz + 7.9), W).add(box(2.4, 0.06, 0.06, hx + x, 0.5, hz + 7.9), W);
        h2.add(box(0.9, 2.6, 0.9, hx + 2.4, 4.0, hz - 2), 0x9a5a44, STONE);
        for (let i = 0; i < 9; i++) {
          const x = 9.5 + (i % 5) * 1.55 + (i > 4 ? 0.77 : 0),
            y = Math.max(at(9.5, 7), at(16, 7));
          b.add(
            new T.CylinderGeometry(0.75, 0.75, 1.3, 16)
              .rotateX(Math.PI / 2)
              .translate(x, y + 0.72 + (i > 4 ? 1.28 : 0), 6.6 + (i % 2) * 0.15),
            RT.mixc(lin(0xc8a24c), lin(0xe2c272), (i * 0.37) % 1)
          );
        }
        b.add(box(8.2, 2.2, 1.7, 12.6, Math.max(at(9.5, 7), at(16, 7)) - 2.2, 6.6), 0x7d7464, STONE);
        /* the corral follows the slope */
        const post = (x, z) => b.add(cyl(0.07, 0.08, 2, 6).translate(x, at(x, z) - 0.55, z), 0x7a6450),
          rails = (x0, z0, x1, z1) => {
            const h0 = at(x0, z0),
              h1 = at(x1, z1);
            for (const y of [0.45, 0.85, 1.25])
              b.add(
                pipe(
                  [
                    [x0, h0 + y, z0],
                    [x1, h1 + y, z1]
                  ],
                  0.05,
                  4
                ),
                0x8d765e
              );
          };
        for (let i = 0; i <= 8; i++) {
          const x = 7 + i * 2;
          post(x, -9);
          post(x, 0.5);
          if (i < 8) {
            rails(x, -9, x + 2, -9);
            if (i !== 3) rails(x, 0.5, x + 2, 0.5);
          }
        }
        for (let i = 1; i <= 5; i++) {
          const z = -9 + i * 1.9;
          if (i < 5) post(23, z);
          rails(23, z - 1.9, 23, z);
        }
        const g = new T.Group(),
          hg = h2.done(true).translate(0, top, 0);
        g.add(solid(b.done(true)), solid(hg));
        return g;
      },
      { back: 200, rot: 1.25 }
    );
    const mill = () => {
      const g = new T.Group(),
        b = new Build(),
        S = 0x9b9a92;
      for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ])
        b.add(
          pipe(
            [
              [x * 1.1, -0.3, z * 1.1],
              [x * 0.22, 9, z * 0.22]
            ],
            0.045,
            4
          ),
          S
        );
      for (const y of [2.4, 5, 7.2]) {
        const w = 1.1 - y * 0.098;
        for (const q of [-1, 1]) {
          b.add(box(w * 2, 0.05, 0.05, 0, y, q * w), S);
          b.add(box(0.05, 0.05, w * 2, q * w, y, 0), S);
        }
      }
      b.add(new T.CylinderGeometry(1.9, 1.9, 1.5, 16).translate(4.4, 0.7, 0), 0x8f938f).add(
        new T.CylinderGeometry(1.8, 1.8, 0.06, 16).translate(4.4, 1.36, 0),
        0x3f6d80
      );
      g.add(solid(b.done(true)));
      const f = new Build();
      for (let i = 0; i < 14; i++) {
        const q = new T.PlaneGeometry(0.36, 1.25).rotateY(0.5).translate(0, 1.0, 0);
        q.rotateZ((i / 14) * TAU);
        f.add(q, 0xc9c9c0);
      }
      f.add(box(0.05, 0.7, 1.4, 0, -0.35, -1.2), 0xb5462c);
      const w = solid(f.done(true));
      w.position.set(0, 9.2, 0.5);
      w.name = 'fan';
      g.add(w);
      return g;
    };
    const spin = (o, t, dt) => {
      const f = o.children[1];
      f.rotation.z -= dt * 1.5;
      f.updateMatrix();
      f.updateMatrixWorld(true);
    };
    add(1080, -46, 1000, mill, { tick: spin, live: true });
    add(22260, -56, 1300, mill, { tick: spin, live: true, back: 200 });
    /* an old mine above the pass road: headframe, hoist house on a stone base, ore bin and a spill of yellow rock */
    add(
      5320,
      -33,
      1200,
      () => {
        const b = new Build(),
          W = 0x8a7763,
          D2 = 0x5d4c40,
          R1 = 0x8a5236;
        for (const [x, z] of [
          [-2, -2],
          [2, -2],
          [2, 2],
          [-2, 2]
        ])
          b.add(
            pipe(
              [
                [x * 1.4, -4, z * 1.4],
                [x * 1.4, -1, z * 1.4],
                [x * 0.5, 13, z * 0.5]
              ],
              0.17,
              6
            ),
            D2,
            BOARD
          );
        for (const y of [0.6, 3.8, 7, 10.2]) {
          const w = 2.75 - y * 0.13;
          for (const q of [-1, 1]) {
            b.add(box(w * 2, 0.22, 0.16, 0, y, q * w), W);
            b.add(box(0.16, 0.22, w * 2, q * w, y, 0), W);
            if (y < 10) {
              const y2 = y + 3.2,
                w2 = 2.75 - y2 * 0.13;
              b.add(
                pipe(
                  [
                    [-w, y, q * w],
                    [w2, y2, q * w2]
                  ],
                  0.07,
                  4
                ),
                W
              );
              b.add(
                pipe(
                  [
                    [q * w, y, w],
                    [q * w2, y2, -w2]
                  ],
                  0.07,
                  4
                ),
                W
              );
            }
          }
        }
        b.add(box(3, 0.2, 3, 0, 12.4, 0), W, BOARD).add(
          new T.TorusGeometry(0.95, 0.08, 6, 20).translate(0, 14.2, 0),
          0x3c3c3e
        );
        for (let i = 0; i < 4; i++)
          b.add(new T.BoxGeometry(1.9, 0.05, 0.05).rotateZ((i * Math.PI) / 4).translate(0, 14.2, 0), 0x4a4a4c);
        for (const q of [-1, 1])
          b.add(
            pipe(
              [
                [-1.2, 12.5, q * 0.4],
                [0, 14.2, q * 0.25],
                [1.2, 12.5, q * 0.4]
              ],
              0.08,
              4
            ),
            D2
          );
        b.add(new T.BoxGeometry(3.4, 0.1, 3.4).rotateZ(0.12).translate(0, 15.6, 0), R1, METAL);
        for (const [x, z] of [
          [-1.4, -1.4],
          [1.4, -1.4],
          [1.4, 1.4],
          [-1.4, 1.4]
        ])
          b.add(box(0.12, 3.1, 0.12, x, 12.5, z), D2);
        b.add(
          pipe(
            [
              [0.9, 14.1, 0],
              [11.4, 2.6, 0]
            ],
            0.035,
            4
          ),
          0x2c2c2e
        );
        b.add(
          pipe(
            [
              [1.2, 12.4, 1],
              [9.6, 1.2, 1]
            ],
            0.15,
            5
          ),
          D2
        ).add(
          pipe(
            [
              [1.2, 12.4, -1],
              [9.6, 1.2, -1]
            ],
            0.15,
            5
          ),
          D2
        );
        foot(b, 7, 6, 13.4, 0, 7);
        gable(b, 7, 6, 3.3, 2.0, 13.4, 0, W, R1, BOARD, METAL, 0.6);
        win(b, 12, 1.0, 3.03, 0.9, 1.0, 'z', false, 0x6a5848);
        win(b, 15.2, 1.0, 3.03, 0.9, 1.0, 'z', false, 0x6a5848);
        b.add(box(1.1, 2.1, 0.1, 13.6, 0, 3.05), 0x4a3b30, BOARD).add(
          cyl(0.16, 0.18, 3.4, 8).translate(15.6, 3.6, -1.2),
          0x5a4a40
        );
        b.add(box(3.6, 2.4, 3.2, -5.6, 1.4, 0), W, BOARD).add(
          new T.BoxGeometry(2.4, 0.1, 1.2).rotateZ(0.7).translate(-7.6, 0.9, 0),
          0x6a6a6a
        );
        for (const [x, z] of [
          [-7, -1.3],
          [-4.2, -1.3],
          [-4.2, 1.3],
          [-7, 1.3]
        ])
          b.add(box(0.2, 5.6, 0.2, x, -4, z), D2);
        {
          const t = new T.ConeGeometry(4.6, 4.2, 22, 4);
          const q = t.attributes.position;
          for (let i = 0; i < q.count; i++)
            q.setXYZ(
              i,
              q.getX(i) * (1 + 0.22 * n2(q.getX(i), q.getZ(i))),
              q.getY(i),
              q.getZ(i) * (1 + 0.2 * n2(q.getZ(i) + 4, q.getX(i)))
            );
          t.computeVertexNormals();
          b.add(t.translate(-10.4, -1.7, 0), (x, y, z) =>
            mixc(lin(0xc08a48), lin(0xd9b26c), 0.5 + 0.5 * n2(x * 1.3, z * 1.3))
          );
        }
        return solid(b.done(true));
      },
      { up: -0.6, rot: 0.5, back: 200 }
    );

    /* trading post in the valley, motel and diner in the desert night */
    const lamp = (b, x, z) => {
      b.add(cyl(0.05, 0.07, 5, 6).translate(x, 0, z), 0x4b4f55).add(
        ball(0.19, 1, 0, 1).translate(x, 5.05, z),
        0xffe2a8,
        { k: [2.2, 0, 0] }
      );
    };
    add(
      20180,
      33,
      1900,
      () => {
        const at = lay(20180, 33, -Math.PI / 2 + 0.25),
          g = new T.Group(),
          b = new Build(),
          A = 0xc99a6a,
          A2 = 0xb98758,
          R1 = 0x7b3a2a;
        foot(b, 17, 9, 4, 0, 1.4);
        b.add(box(17, 4.6, 9, 4, 0, 0), A, PLASTER).add(box(7, 1.1, 9.2, 4, 4.5, 0), A2, PLASTER);
        for (const q of [-1, 1]) b.add(box(0.7, 5.2, 9.5, 4 + q * 8.4, 0, 0), A2, PLASTER);
        b.add(box(5.4, 3.7, 6.4, -6.8, 0, -1), A2, PLASTER);
        for (let i = 0; i < 9; i++)
          b.add(
            new T.CylinderGeometry(0.11, 0.11, 1.2, 8).rotateX(Math.PI / 2).translate(-3.6 + i * 1.9, 3.9, 4.9),
            0x5d4331
          );
        b.add(new T.BoxGeometry(15.4, 0.1, 3.3).rotateX(0.09).translate(4, 3.12, 6.1), 0x8a8a86, METAL);
        b.add(box(15.2, 0.2, 0.2, 4, 2.8, 7.3), 0x6a4d38);
        for (const x of [-3, 0.6, 4.2, 7.8, 11]) b.add(cyl(0.11, 0.12, 2.9, 8).translate(x, 0, 7.3), 0x6a4d38);
        b.add(box(15.4, 0.24, 3.1, 4, -0.1, 6), 0x9a8266, BOARD);
        for (const x of [-1.6, 2.6, 9.2]) win(b, x, 0.95, 4.55, 2.0, 1.4, 'z', true, 0x3f7f82);
        b.add(box(1.5, 2.5, 0.08, 5.9, 0, 4.54), 0x3f7f82).add(box(1.15, 2.25, 0.12, 5.9, 0, 4.55), 0x2b5f66);
        win(b, -6.8, 1.2, 2.25, 1.2, 1.1, 'z', false, 0x3f7f82);
        b.add(box(1.6, 1.9, 0.8, 11.2, 0.1, 5.2), 0xe9edf0).add(box(1.5, 0.5, 0.04, 11.2, 1.3, 5.62), 0x3a78b0);
        b.add(box(1.7, 0.08, 0.5, 1, 0.55, 5.4), 0x7a5a3e).add(box(1.7, 0.5, 0.06, 1, 0.62, 5.17), 0x7a5a3e);
        /* two old pumps on an island */
        b.add(box(4.6, 0.18, 1.3, -9.2, 0, 7), 0xa9a49a);
        for (const x of [-8, -10.4]) {
          b.add(box(0.72, 1.5, 0.5, x, 0.18, 7), 0xc0392b)
            .add(box(0.78, 0.1, 0.56, x, 0.7, 7), 0xe9edf0)
            .add(box(0.5, 0.42, 0.54, x, 1.1, 7), 0xf7efd9, { k: [1, 0, 0] })
            .add(new T.CylinderGeometry(0.3, 0.3, 0.16, 20).rotateX(Math.PI / 2).translate(x, 2.02, 7), 0xfff2d0, {
              k: [1.8, 0, 0]
            })
            .add(cyl(0.05, 0.05, 0.2, 6).translate(x, 1.68, 7), 0xb0b0b0);
          b.add(
            pipe(
              [
                [x + 0.38, 1.1, 7.05],
                [x + 0.62, 0.5, 7.1],
                [x + 0.55, 0.9, 7.12],
                [x + 0.4, 1.35, 7.05]
              ],
              0.025,
              5
            ),
            0x1d1d1f
          );
        }
        lamp(b, -5.6, 9);
        lamp(b, 13.6, 9);
        b.add(cyl(0.09, 0.11, 6.6, 8).translate(-13, 0, 9), 0x6b6f73);
        g.add(solid(b.done(true)), face('gas', 1.9, 2.47, neonMat, -13, 7.4, 9.12));
        for (const [x, z, r] of [
          [-5.6, 9, 9],
          [13.6, 9, 9],
          [4, 8, 8],
          [-9.2, 8, 6]
        ])
          pool(g, at, x, z, r);
        g.userData.cars = [
          ['wagon', 0x4f8f8a, 0xe9e2d0, 9.4, 10.8, 1.75],
          ['sedan', 0xb8402c, 0xb8402c, 1.4, 11.2, 1.42]
        ];
        return g;
      },
      { back: 200, rot: -Math.PI / 2 + 0.25 }
    );
    add(
      26760,
      34,
      1900,
      () => {
        const at = lay(26760, 34, -Math.PI / 2 + 0.2),
          g = new T.Group(),
          b = new Build();
        foot(b, 26, 7, 10, -4, 1.4);
        b.add(box(26, 3.3, 7, 10, 0, -4), 0xe6d2b6, PLASTER)
          .add(box(27, 0.3, 9.2, 10, 3.3, -3.4), 0x9c4a36)
          .add(box(27, 0.1, 9, 10, 3.2, -3.4), 0xf0e6d2)
          .add(box(26.4, 0.16, 2.2, 10, -0.06, 0.5), 0xb9b0a2);
        for (let i = 0; i < 6; i++) {
          const x = -0.6 + i * 4.2,
            on = i === 1 || i === 4;
          b.add(box(1.3, 2.25, 0.06, x, 0, -0.48), 0xf0e6d2)
            .add(box(1.05, 2.1, 0.1, x, 0, -0.46), i % 2 ? 0x2f7f86 : 0xc65a3e)
            .add(ball(0.045, 0, 0, 1).translate(x + 0.4, 1, -0.38), 0xd9c27a);
          win(b, x + 1.8, 0.95, -0.46, 1.5, 1.15, 'z', on);
          b.add(box(1.0, 0.42, 0.3, x + 1.8, 0.28, -0.4), 0xb9b4aa);
          b.add(ball(0.1, 0, 0, 1).translate(x + 0.8, 2.5, -0.3), 0xffdca0, { k: [2.4, 0, 0] });
          b.add(box(0.14, 3.25, 0.14, x + 3.2, 0, 1.0), 0xf0e6d2);
        }
        /* diner: a chrome rail car with a red stripe, counter lights on */
        foot(b, 13, 6, -14, 0, 1.4);
        b.add(box(13, 2.9, 6, -14, 0.2, 0), 0xc9d0d4, LAP)
          .add(
            new T.CylinderGeometry(3.05, 3.05, 13, 20, 1, false, 0, Math.PI)
              .rotateZ(Math.PI / 2)
              .rotateX(-Math.PI / 2)
              .scale(1, 0.32, 1)
              .translate(-14, 3.1, 0),
            0xaeb6bb
          )
          .add(box(13.2, 0.24, 6.2, -14, 3.0, 0), 0xc23b3b)
          .add(box(13.04, 0.24, 6.08, -14, 0.78, 0), 0xc23b3b);
        b.add(box(12.2, 1.4, 0.1, -14, 1.2, 3.02), 0xffe0a4, { k: [1.7, 0, 0] });
        for (let i = 0; i < 8; i++) b.add(box(0.12, 1.5, 0.16, -19.9 + i * 1.69, 1.15, 3.05), 0xdfe4e6);
        b.add(box(12.3, 0.1, 0.2, -14, 1.12, 3.06), 0xdfe4e6).add(box(12.3, 0.1, 0.2, -14, 2.62, 3.06), 0xdfe4e6);
        b.add(box(2, 2.6, 1.6, -14, 0.1, 3.7), 0xc9d0d4, LAP)
          .add(box(1.1, 2.1, 0.1, -14, 0.15, 4.52), 0xffe6b0, { k: [1.1, 0, 0] })
          .add(box(2.2, 0.14, 1.9, -14, 2.7, 3.75), 0xc23b3b)
          .add(box(2.4, 0.3, 1.2, -14, -0.12, 5), 0x9c968c);
        lamp(b, -4, 8);
        lamp(b, 18, 8);
        b.add(cyl(0.1, 0.13, 7.6, 8).translate(-3.2, 0, 10), 0x5d6166)
          .add(cyl(0.1, 0.13, 7.6, 8).translate(0.6, 0, 10), 0x5d6166)
          .add(cyl(0.1, 0.12, 6, 8).translate(-22, 0, 7), 0x5d6166);
        g.add(
          solid(b.done(true)),
          face('neon-motel', 4.6, 2.3, neonMat, -1.3, 7.6, 10.14),
          face('neon-diner', 4, 2, neonMat, -22, 6.3, 7.14)
        );
        for (const [x, z, r, c] of [
          [-4, 8, 9],
          [18, 8, 9],
          [-14, 6.5, 8],
          [5, 3, 6],
          [17.6, 3, 6],
          [-1.3, 10.5, 8, 0xff7a5a],
          [-22, 7.5, 6, 0x6adfd0]
        ])
          pool(g, at, x, z, r, c);
        g.userData.cars = [
          ['sedan', 0xb7c4cc, 0xb7c4cc, 7.4, 4.6, Math.PI],
          ['camper', 0xd59a35, 0xf5eeda, 15.8, 4.9, Math.PI],
          ['wagon', 0x6d7f5a, 0xf0e7d3, -9, 7.6, 1.5]
        ];
        return g;
      },
      { back: 240, rot: -Math.PI / 2 + 0.2 }
    );
  };
  /* once the car models have arrived, park a few outside the buildings and at the busier overlooks */
  const still = { uTail: { value: 0 }, uBrake: { value: 0 }, uLamp: { value: 0 } },
    LOTS = [
      ['molas', 'camper', 0x3a5f7d, 0xf0e7d3],
      ['arch', 'sedan', 0xe6dfcf, 0xe6dfcf],
      ['bryce', 'camper', 0xb8402c, 0xf5eeda],
      ['mittens', 'wagon', 0xd59a35, 0xf5eeda]
    ];
  RT.parkCars = function* () {
    if (RT.parked.length) return;
    const stand = (q, to) => {
      const o = RT.buildCar(q[0], q[1], q[2], still);
      for (const h of [...o.tails, ...o.heads]) h.visible = false;
      o.g.position.set(q[3], q[6] || 0, q[4]);
      o.g.rotation.y = q[5];
      o.g.traverse(n => {
        n.updateMatrix();
        n.matrixAutoUpdate = false;
      });
      to.add(o.g);
      to.updateMatrixWorld(true);
      RT.warm && RT.warm(o.g);
      return o;
    };
    for (const f of F) {
      const o = f.obj;
      if (!o) continue;
      const park = q => {
        const c = stand(q, o);
        RT.parked.push({ o: c, on: () => f.on });
        RT.casts(c.far, { geo: c.dark, on: () => f.on && f.obj.visible && c.g.visible });
        return c.g;
      };
      if (o.userData.cars)
        for (const q of o.userData.cars) {
          park(q);
          yield;
        }
      const L = o.userData.lot;
      if (L)
        for (const q of LOTS)
          if (q[0] === L.id) {
            const y = e => plainH(L.d + 9 + e, 13.6) - roadY(L.d),
              c = park([q[1], q[2], q[3], 13.6, -9, -0.06, (y(1.4) + y(-1.4)) / 2]);
            c.rotation.set(Math.atan2(y(1.4) - y(-1.4), 2.8), -0.06, 0, 'YXZ');
            c.updateMatrix();
            c.updateMatrixWorld(true);
            yield;
          }
    }
  };

  /* three old saguaros across the road from the last overlook */
  for (const [d, u, h, v, r] of [
    [25739, -10.8, 9.6, 3, 0.5],
    [25764, -21, 7.6, 1, 2.2],
    [25729, -19, 6.4, 0, 4]
  ])
    add(
      d,
      u,
      1200,
      () => {
        const o = new T.Mesh(geo.saguaro[v][0], RT.mats.stiff);
        o.scale.set(h * 1.05, h, h * 1.05);
        return o;
      },
      { rot: r, up: -0.15, back: 60, keep: true }
    );

  /* ---------- animals and balloons ---------- */
  const beast = o => {
    const b = new Build(),
      C = o.c,
      D2 = o.dark,
      s = pipe(
        [
          [-0.62, 0.98],
          [-0.45, 1.02],
          [0, 0.99],
          [0.38, 1.05],
          [0.56, 1.08]
        ],
        t => 0.2 + 0.06 * Math.sin(t * Math.PI) + 0.03 * t,
        8
      );
    b.add(s, C)
      .add(ball(0.23, 0, 0, 1).translate(-0.6, 0.98, 0), o.rump || C)
      .add(ball(0.24, 0, 0, 1).translate(0.52, 1.07, 0), D2);
    const g = o.graze;
    b.add(
      pipe(
        g
          ? [
              [0.5, 1.1],
              [0.78, 0.92],
              [0.98, 0.5]
            ]
          : [
              [0.5, 1.12],
              [0.68, 1.38],
              [0.8, 1.62]
            ],
        t => 0.155 - 0.06 * t,
        6
      ),
      D2
    );
    const hx = g ? 1.02 : 0.86,
      hy = g ? 0.36 : 1.66;
    b.add(
      pipe(
        g
          ? [
              [hx - 0.06, hy + 0.16],
              [hx + 0.06, hy - 0.2]
            ]
          : [
              [hx - 0.1, hy + 0.02],
              [hx + 0.26, hy - 0.1]
            ],
        t => 0.088 - 0.034 * t,
        6
      ),
      D2
    );
    for (const [x, z] of [
      [-0.52, 0.13],
      [-0.52, -0.13],
      [0.44, 0.13],
      [0.44, -0.13]
    ])
      b.add(
        pipe(
          [
            [x, 0.92, z],
            [x + 0.02, 0.46, z],
            [x, 0, z]
          ],
          t => 0.062 - 0.03 * t,
          5
        ),
        D2
      );
    if (o.antler && !g)
      for (const z of [-1, 1]) {
        b.add(
          pipe(
            [
              [hx - 0.04, hy + 0.07, z * 0.05],
              [hx - 0.26, hy + 0.42, z * 0.24],
              [hx - 0.16, hy + 0.84, z * 0.32]
            ],
            t => 0.024 - 0.012 * t,
            4
          ),
          0xcab48e
        );
        b.add(
          pipe(
            [
              [hx - 0.13, hy + 0.22, z * 0.14],
              [hx + 0.08, hy + 0.42, z * 0.2]
            ],
            0.012,
            3
          ),
          0xcab48e
        );
        b.add(
          pipe(
            [
              [hx - 0.25, hy + 0.46, z * 0.25],
              [hx - 0.02, hy + 0.66, z * 0.28]
            ],
            0.011,
            3
          ),
          0xcab48e
        );
      }
    if (o.mane)
      b.add(
        pipe(
          [
            [0.46, 1.3],
            [0.62, 1.5],
            [0.76, 1.72]
          ],
          0.05,
          4
        ),
        o.mane
      ).add(
        pipe(
          [
            [-0.72, 1.04],
            [-0.86, 0.8],
            [-0.84, 0.45]
          ],
          t => 0.05 - 0.02 * t,
          4
        ),
        o.mane
      );
    return b.done(true);
  };
  const herd = (kinds, spots) => () => {
    const g = new T.Group(),
      G = kinds.map(beast);
    spots.forEach((s, i) => {
      const o = solid(G[s[3]]);
      o.position.set(s[0], 0, s[1]);
      o.rotation.y = s[2];
      o.scale.setScalar(s[4] || 1.35);
      g.add(o);
    });
    return g;
  };
  const settle = (o, D, u) => {
    const x = worldX(D, u),
      th = roadT(D);
    o.position.set(x, 0, -D);
    o.rotation.y = 0;
    for (const q of o.children)
      q.position.y =
        plainH(D - q.position.z, Math.abs(u) > 0 ? (x + q.position.x - roadX(D - q.position.z)) * Math.cos(th) : u) -
        0.04;
    o.updateMatrix();
    for (const q of o.children) q.updateMatrix();
    o.updateMatrixWorld(true);
  };
  const elkK = [
      { c: 0xa9815a, dark: 0x5f4332, rump: 0xe2cda4, antler: 1 },
      { c: 0xb08a62, dark: 0x6a4c38, rump: 0xe2cda4, graze: 1 }
    ],
    horseK = [
      { c: 0x8a4f2f, dark: 0x7c4529, mane: 0x2a1c16 },
      { c: 0xd9c4a0, dark: 0xcdb48c, mane: 0xf3ead6, graze: 1 },
      { c: 0x3c2a22, dark: 0x352520, mane: 0x1b1412, graze: 1 }
    ];
  const herds = () => {
    add(
      3480,
      38,
      900,
      herd(elkK, [
        [0, 0, 0.6, 0],
        [6, -9, 2.2, 1],
        [-5, -15, 1.1, 1],
        [12, -22, 3.6, 1],
        [3, -28, -0.4, 0, 1.2],
        [-9, -31, 2.8, 1, 1.15]
      ]),
      { at: (o, D) => settle(o, D, 38), back: 120 }
    );
    add(
      3700,
      -44,
      800,
      herd(elkK, [
        [0, 0, 2.4, 1],
        [8, -6, 0.4, 1],
        [-6, -12, 3.5, 0]
      ]),
      { at: (o, D) => settle(o, D, -44), back: 120 }
    );
    add(
      20860,
      -58,
      1100,
      herd(horseK, [
        [0, 0, 0.2, 0],
        [7, -7, 2.4, 1],
        [-4, -14, 1.3, 2],
        [13, -18, -0.8, 1, 1.25]
      ]),
      { at: (o, D) => settle(o, D, -58), back: 160 }
    );
    add(
      22050,
      46,
      1000,
      herd(horseK, [
        [0, 0, 1.6, 2],
        [6, -8, -0.5, 0],
        [-3, -13, 2.6, 1]
      ]),
      { at: (o, D) => settle(o, D, 46), back: 160 }
    );
  };
  const balloon = (c, k) => () => {
    const cs = c.map(lin),
      pr = t => {
        const a = t * Math.PI;
        return [
          Math.sin(a) * 8.4 * (t < 0.5 ? 1 : 1 - 0.3 * ss(0.5, 1, t)) + (t > 0.93 ? 0.75 : 0),
          21.5 - (1 - Math.cos(a)) * (t < 0.5 ? 8.4 : 8.4 + 3.2 * ss(0.5, 1, t))
        ];
      },
      G = 24,
      N = 18,
      p = [],
      n = [],
      cc = [],
      kk = [];
    for (let i = 0; i < G; i++)
      for (let j = 0; j < N; j++) {
        const q = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1]
        ].map(([a, b]) => {
          const [r, y] = pr(b / N),
            w = (a / G) * TAU;
          return [Math.cos(w) * r, y, Math.sin(w) * r];
        });
        const g = Math.floor(i / 2),
          band =
            j < 3
              ? 0
              : k % 2
                ? j > 6 && j < 11
                  ? Math.floor((i + j) / 2) % 2
                    ? 1
                    : 2
                  : g % 2
                    ? 0
                    : 1
                : (g + (j > 12 ? 1 : 0)) % 3,
          C = cs[band];
        for (const v of [0, 1, 2, 0, 2, 3]) {
          const [x, y, z] = q[v],
            l = Math.hypot(x, (y - 13) * 0.8, z) || 1;
          p.push(x, y, z);
          n.push(x / l, ((y - 13) * 0.8) / l, z / l);
          cc.push(...C);
          kk.push(0.16 + 0.75 * ss(17, 3, y), 0, 0);
        }
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(cc, 3));
    g.setAttribute('aK', new T.Float32BufferAttribute(kk, 3));
    const b = new Build();
    b.add(box(1.6, 1.15, 1.6, 0, -4.6, 0), 0x7a5230);
    for (const [x, z] of [
      [-0.7, -0.7],
      [0.7, -0.7],
      [0.7, 0.7],
      [-0.7, 0.7]
    ])
      b.add(
        pipe(
          [
            [x, -3.5, z],
            [x * 1.25, 0.6, z * 1.25]
          ],
          0.035,
          3
        ),
        0x3b3230
      );
    const o = new T.Group();
    o.add(new T.Mesh(g, built), solid(b.done(true)));
    return o;
  };
  const fleet = () => {
    const P = [
      [0xe4572e, 0xf6c445, 0xf3ede0],
      [0x2a6f97, 0xf3ede0, 0xe9a23b],
      [0x7a2e5d, 0xe4572e, 0xf6c445],
      [0x2f8f83, 0xf6e7c1, 0xd94f30],
      [0xd94f30, 0x233a5e, 0xf2b632]
    ];
    [
      [19900, 330, 150, 0],
      [20250, -260, 120, 1],
      [20500, 520, 230, 2],
      [20950, -420, 190, 3],
      [19650, -520, 90, 4],
      [21350, 260, 260, 1]
    ].forEach(([d, u, h, c], i) =>
      add(d, u, 3800, balloon(P[c], i), {
        live: true,
        back: 900,
        cast: false,
        at: (o, D) => {
          o.userData.b = [worldX(D, u), plainH(D, u) + h, -D];
          o.scale.setScalar(1.5);
        },
        tick: (o, t) => {
          const b = o.userData.b;
          o.position.set(
            b[0] + Math.sin(t * 0.021 + i) * 26,
            b[1] + Math.sin(t * 0.05 + i * 2) * 7,
            b[2] + Math.cos(t * 0.017 + i) * 22
          );
          o.rotation.y = t * 0.02 + i;
        }
      })
    );
  };
  /* soaring hawks keep pace somewhere ahead of the car */
  const hawks = [];
  const makeHawks = () => {
    const b = new Build(),
      D2 = 0x4a3226,
      L2 = 0x8b6a4c;
    const tri = (p, c) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.computeVertexNormals();
      b.add(g, c);
    };
    tri([0, 0, -0.5, 0, 0.02, 0.3, 1.0, 0.12, -0.05], D2);
    tri([1.0, 0.12, -0.05, 0, 0, -0.5, 0.9, 0.1, -0.42], L2);
    tri([1.0, 0.12, -0.05, 0.9, 0.1, -0.42, 1.7, 0.04, -0.12], D2);
    tri([0, 0, -0.5, 0, 0.02, 0.3, -1.0, 0.12, -0.05], D2);
    tri([-1.0, 0.12, -0.05, 0, 0, -0.5, -0.9, 0.1, -0.42], L2);
    tri([-1.0, 0.12, -0.05, -0.9, 0.1, -0.42, -1.7, 0.04, -0.12], D2);
    tri([0, 0.03, 0.3, -0.26, 0, 0.82, 0.26, 0, 0.82], 0xa5512e);
    b.add(ball(0.11, 0, 0, 1).translate(0, 0, -0.56), D2);
    const g = b.done(true);
    for (let i = 0; i < 3; i++) {
      const o = new T.Mesh(g, built);
      o.scale.setScalar(1.25);
      o.userData = { a: i * 2.1, r: 17 + i * 9, h: 24 + i * 9, sp: 0.32 - i * 0.05, off: i * 26 - 20 };
      hawks.push(o);
      scene.add(o);
    }
  };
  RT.tickHawks = (t, dt, D, x, night) => {
    for (const h of hawks) {
      h.visible = night < 0.5;
      if (!h.visible) continue;
      const u = h.userData;
      u.a += dt * u.sp;
      if (u.D === undefined || D - u.D > 40 || u.D - D > 900) {
        u.D = D + 240 + u.off * 3;
        u.x = worldX(u.D, u.off);
        u.y = Math.max(roadY(u.D), plainH(u.D, u.off));
      }
      const c = Math.cos(u.a),
        s = Math.sin(u.a);
      h.position.set(u.x + c * u.r, u.y + u.h + Math.sin(u.a * 0.7) * 3, -u.D + s * u.r);
      h.rotation.set(0, -u.a, -0.38, 'YXZ');
    }
  };

  RT.makePlaces = sc => {
    scene = sc;
    scene.add(group);
    drawSigns();
    signTex = new T.CanvasTexture(sheet);
    signTex.colorSpace = T.SRGBColorSpace;
    signTex.anisotropy = 8;
    signTex.generateMipmaps = true;
    signTex.minFilter = T.LinearMipmapLinearFilter;
    /* road signs are covered in tiny prisms that throw headlight straight back */
    signMat = RT.lit('sign', { vc: false, map: signTex, side: T.DoubleSide, alphaTest: 0.5, ro: 0.38, rt: 2.4 });
    neonMat = RT.glow('neon', {
      map: signTex,
      side: T.DoubleSide,
      /* glass tubes full of light: hardly more than coloured glass by day, far brighter than paper after dark */
      fend: 'float k=smoothstep(.0,.5,uNight); vec3 c=outgoingLight; outgoingLight=mix(c*.6,c*(.35+c*c*7.5),k);'
    });
    layout();
    herds();
    fleet();
    makeHawks();
  };
  RT.features = F;
  RT.herds = F;
})();
