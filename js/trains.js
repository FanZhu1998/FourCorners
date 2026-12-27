'use strict';
/* trains.js: the railway itself. Track, tunnel mouths and signals, then the trains: when they come, how they keep you company, their smoke, lamps and lit windows. */
(() => {
  const {
    T,
    clamp,
    lerp,
    ss,
    mod,
    lin,
    mixc,
    rng,
    n1,
    n2,
    TAU,
    U,
    Build,
    LOOP,
    LINES,
    roadX,
    roadY,
    roadT,
    worldX,
    nearest,
    biome,
    dustC,
    GROUND
  } = RT;
  const root = new T.Group();
  let scene = null;

  /* ---------- where a line really lies in this lap: points every 4 m, with the length run so far ---------- */
  const STEP = 4;
  const lay = (L, lap) => {
    if (L.path && L.path.lap === lap) return L.path;
    const n = Math.round((L.d1 - L.d0) / STEP),
      X = new Float64Array(n + 1),
      Y = new Float32Array(n + 1),
      Z = new Float64Array(n + 1),
      S = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const d = L.d0 + ((L.d1 - L.d0) * i) / n,
        D = d + lap;
      X[i] = worldX(D, L.uAt(d));
      Y[i] = L.yAt(d);
      Z[i] = -D;
      if (i) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
    }
    return (L.path = { lap, n, X, Y, Z, S, len: S[n], dd: (L.d1 - L.d0) / n });
  };
  /* the point s metres along the track; past either end it runs straight on into the hill */
  const spot = (P, s, o) => {
    const { S, X, Y, Z, n } = P;
    if (s <= 0) {
      const k = s / S[1];
      o.x = X[0] + (X[1] - X[0]) * k;
      o.y = Y[0] + (Y[1] - Y[0]) * k;
      o.z = Z[0] + (Z[1] - Z[0]) * k;
      o.i = 0;
      return o;
    }
    if (s >= S[n]) {
      const k = (s - S[n]) / (S[n] - S[n - 1]);
      o.x = X[n] + (X[n] - X[n - 1]) * k;
      o.y = Y[n] + (Y[n] - Y[n - 1]) * k;
      o.z = Z[n] + (Z[n] - Z[n - 1]) * k;
      o.i = n - 1;
      return o;
    }
    let i = o.i || 0;
    if (i > n - 1 || S[i] > s) i = 0;
    if (S[i + 1] < s) {
      let hi = n;
      while (hi - i > 1) {
        const c = (i + hi) >> 1;
        if (S[c] <= s) i = c;
        else hi = c;
      }
    }
    o.i = i;
    const t = (s - S[i]) / (S[i + 1] - S[i]),
      a = Math.max(0, i - 1),
      b = Math.min(n, i + 2),
      u = 1 - t,
      h0 = u * u * (1 + 2 * t),
      h1 = t * u * u,
      h2 = t * t * (3 - 2 * t),
      h3 = -t * t * u;
    const q = A => h0 * A[i] + (h1 * (A[i + 1] - A[a])) / (i - a + 1) + h2 * A[i + 1] + (h3 * (A[b] - A[i])) / (b - i);
    o.x = q(X);
    o.y = q(Y);
    o.z = q(Z);
    return o;
  };
  /* metres along the track beside trip metre d */
  const along = (P, L, d) => {
    const f = clamp((d - L.d0) / P.dd, 0, P.n - 0.001),
      i = Math.floor(f);
    return lerp(P.S[i], P.S[i + 1], f - i);
  };

  /* ---------- ballast, ties and rails ---------- */
  /* aR: metres across, metres along, and what it is: 0 stones, 1 the bright top of a rail, 2 its rusty side */
  const bedMat = RT.lit('track', {
    uniforms: { uGA: GROUND.uniforms.uGA, uGN: GROUND.uniforms.uGN },
    vpars: 'attribute vec3 aR; varying vec3 vR;',
    vmain: 'vR=aR;',
    fpars: 'varying vec3 vR; uniform highp sampler2DArray uGA,uGN; vec3 gN;',
    fcolor: `{ float dist=length(vFogW); gN=vec3(0.); if(vR.z<.5){ vec3 wp=vFogW+cameraPosition; float dk=rtSs(170.,30.,dist); vec2 q=wp.xz*.62; vec4 a=texture(uGA,vec3(q,1.)),n=texture(uGN,vec3(q,1.)); gRo=mix(.86,a.a,dk); gAo=mix(1.,n.a,dk); float big=texture2D(uNoise,wp.xz*.045).g; float slope=smoothstep(1.7,3.3,abs(vR.x)+(n.z-.5)*.5);
    vec3 st=mix(vec3(.205,.190,.172),vec3(.285,.262,.235),big)*mix(vec3(1.),a.rgb*2.,.35+.6*dk); st=mix(st,st*vec3(.62,.52,.44),(1.-smoothstep(.25,.75,abs(abs(vR.x)-.75)))*.55); /* rust and oil under the rails */
    st=mix(st,diffuseColor.rgb*(.72+.5*a.g)*1.05,slope*.85); gN=vec3(n.x*2.-1.,0.,1.-n.y*2.)*dk*.9;
    /* far off the ties are only painted */
    float w=fwidth(vR.y)/.6; float f=abs(fract(vR.y/.6)-.5); float tie=mix(smoothstep(.29,.31,f),.4,clamp(w*2.2-.2,0.,1.))*(1.-smoothstep(1.22,1.30,abs(vR.x))); st=mix(st,vec3(.085,.062,.046)*(.7+.6*big),tie*rtSs(110.,190.,dist)*.85); diffuseColor.rgb=st; }
    else { diffuseColor.rgb=vR.z<1.5?vec3(.50,.50,.51):vec3(.145,.082,.052)*(.8+.4*texture2D(uNoise,vR.xy*.7).g); gRo=vR.z<1.5?.20+.12*texture2D(uNoise,vR.xy*vec2(3.,.05)).r:.92; gMt=vR.z<1.5?.95:0.; } }`,
    fnormal: 'if(vR.z<.5) normal=normalize(normal+(viewMatrix*vec4(gN,0.)).xyz);',
    /* the polished tops catch the glow around a low sun */
    fend: `if(vR.z>.5&&vR.z<1.5){ vec3 rf=reflect(normalize(vFogW),inverseTransformDirection(normal,viewMatrix)); outgoingLight+=uGlow*pow(max(dot(rf,uSun),0.),30.)*1.1; }`
  });
  const tieMat = RT.lit('ties', {
    vc: false,
    vpars: 'varying vec3 vP;',
    vmain: 'vP=position;',
    fpars: 'varying vec3 vP;',
    fcolor: `{ float g=texture2D(uNoise,vec2(vP.x*.55,vP.z*3.7+vFogW.x*0.)).g, k=texture2D(uNoise,vec2(vP.x*.21+.3,vP.z*1.3)).b; diffuseColor.rgb*=(.62+.75*g)*mix(1.,.55,smoothstep(.62,.70,k)); }`
  });
  const PC = 96,
    NR = 24,
    REACH = 1500,
    BACK = 170,
    TIE = 0.6,
    TN = 200;
  /* across: [metres out, height under the top of the rail] */
  const BED = [
      [-4.7, -1.75],
      [-2.95, -0.92],
      [-1.62, -0.23],
      [1.62, -0.23],
      [2.95, -0.92],
      [4.7, -1.75]
    ],
    RAIL = [];
  for (const g of [-0.75, 0.75])
    for (const [a, b, k, n] of [
      [-0.07, -0.19, 2, -1],
      [-0.036, -0.004, 2, -1],
      [-0.036, 0, 1, 0],
      [0.036, 0, 1, 0],
      [0.036, -0.004, 2, 1],
      [0.07, -0.19, 2, 1]
    ])
      RAIL.push([g + a, b, k, n]);
  const ACR = BED.length + RAIL.length,
    trackIndex = (() => {
      const o = [];
      for (let r = 0; r < NR; r++) {
        const at = (j, k) => {
          const a = r * ACR + j,
            b = r * ACR + k;
          o.push(a, b, a + ACR, b, b + ACR, a + ACR);
        };
        for (let j = 0; j < BED.length - 1; j++) at(j, j + 1);
        for (let q = 0; q < 2; q++)
          for (let j = 0; j < 6; j += 2) at(BED.length + q * 6 + j, BED.length + q * 6 + j + 1);
      }
      return new T.BufferAttribute(new Uint16Array(o), 1);
    })();
  const tieGeo = new T.BoxGeometry(2.55, 0.2, 0.235);
  const pieces = new Map(),
    spare = [];
  const o1 = {},
    o2 = {},
    M = new T.Matrix4(),
    C = new T.Color();
  const newPiece = () => {
    const g = new T.BufferGeometry(),
      n = (NR + 1) * ACR;
    for (const [k, s] of [
      ['position', 3],
      ['normal', 3],
      ['color', 3],
      ['aR', 3]
    ])
      g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * s), s).setUsage(T.DynamicDrawUsage));
    g.setIndex(trackIndex);
    g.boundingSphere = new T.Sphere();
    const m = new T.Mesh(g, bedMat);
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    const t = RT.unseen(new T.InstancedMesh(tieGeo, tieMat, TN));
    t.instanceMatrix.setUsage(T.DynamicDrawUsage);
    t.setColorAt(0, C);
    t.receiveShadow = true;
    t.matrixAutoUpdate = false;
    t.boundingSphere = new T.Sphere();
    m.add(t);
    return { m, t };
  };
  const buildPiece = (L, P, k) => {
    const q = spare.pop() || newPiece(),
      { m, t } = q,
      A = m.geometry.attributes,
      p = A.position.array,
      nn = A.normal.array,
      c = A.color.array,
      a = A.aR.array,
      d0 = L.d0 + k * PC,
      d1 = Math.min(L.d1, d0 + PC),
      s0 = along(P, L, d0),
      s1 = along(P, L, d1),
      b = {};
    q.L = L;
    q.k = k;
    q.s0 = s0;
    q.s1 = s1;
    spot(P, (s0 + s1) / 2, o2);
    const x0 = (q.x = o2.x),
      z0 = (q.z = o2.z),
      y0 = (q.y = o2.y),
      r = rng(k * 71 + 5);
    for (let i = 0; i <= NR; i++) {
      const s = lerp(s0, s1, i / NR),
        d = lerp(d0, d1, i / NR);
      spot(P, s - 0.5, o1);
      const ax = o1.x,
        ay = o1.y,
        az = o1.z;
      spot(P, s + 0.5, o1);
      let tx = o1.x - ax,
        ty = o1.y - ay,
        tz = o1.z - az;
      const l = Math.hypot(tx, tz) || 1,
        rx = -tz / l,
        rz = tx / l;
      spot(P, s, o1);
      biome(d, b);
      const dc = mixc(dustC[b.a], dustC[b.b], b.t);
      for (let j = 0; j < ACR; j++) {
        const v = i * ACR + j,
          B = j < BED.length,
          e = B ? BED[j] : RAIL[j - BED.length],
          w = e[0];
        p[v * 3] = o1.x + rx * w - x0;
        p[v * 3 + 1] = o1.y + e[1] - y0;
        p[v * 3 + 2] = o1.z + rz * w - z0;
        let nx = 0,
          ny = 1;
        if (B) {
          nx = j === 0 || j === 1 ? -0.42 : j === 2 ? -0.16 : j === 3 ? 0.16 : 0.42;
          ny = Math.sqrt(1 - nx * nx);
        } else if (e[2] === 2) {
          nx = e[3];
          ny = 0.15;
        }
        nn[v * 3] = rx * nx;
        nn[v * 3 + 1] = ny;
        nn[v * 3 + 2] = rz * nx;
        c[v * 3] = dc[0];
        c[v * 3 + 1] = dc[1];
        c[v * 3 + 2] = dc[2];
        a[v * 3] = w;
        a[v * 3 + 1] = s;
        a[v * 3 + 2] = B ? 0 : e[2];
      }
    }
    for (const g of Object.values(A)) g.needsUpdate = true;
    m.geometry.boundingSphere.set(new T.Vector3(0, 0, 0), (s1 - s0) / 2 + 8);
    m.position.set(x0, y0, z0);
    m.updateMatrix();
    let n = 0;
    const e = t.instanceMatrix.array;
    for (let s = Math.ceil(s0 / TIE) * TIE; s < s1 && n < TN; s += TIE) {
      spot(P, s + 0.3, o1);
      const bx = o1.x,
        bz = o1.z;
      spot(P, s, o1);
      const dx = bx - o1.x,
        dz = bz - o1.z,
        l = Math.hypot(dx, dz) || 1,
        j = (r() - 0.5) * 0.035,
        fx = dx / l + (j * dz) / l,
        fz = dz / l - (j * dx) / l,
        sh = (r() - 0.5) * 0.1;
      e.set(
        [
          -fz,
          0,
          fx,
          0,
          0,
          1,
          0,
          0,
          -fx,
          0,
          -fz,
          0,
          o1.x - x0 - fz * sh,
          o1.y - y0 - 0.275 + (r() - 0.5) * 0.02,
          o1.z - z0 + fx * sh,
          1
        ],
        n * 16
      );
      const h = 0.75 + 0.5 * r(),
        g = r();
      C.setRGB(0.235 * h * (1 + 0.12 * g), 0.182 * h, 0.14 * h * (1 - 0.1 * g));
      t.setColorAt(n, C);
      n++;
    }
    t.count = n;
    t.instanceMatrix.needsUpdate = true;
    t.instanceColor.needsUpdate = true;
    t.boundingSphere.copy(m.geometry.boundingSphere);
    root.add(m);
    m.updateMatrixWorld(true);
    return q;
  };
  RT.updateTrack = (here, all) => {
    for (const [key, q] of pieces) {
      const mid = q.L.d0 + (q.k + 0.5) * PC + q.lap - here;
      if (mid > REACH + PC || mid < -BACK - PC) {
        root.remove(q.m);
        pieces.delete(key);
        spare.push(q);
      } else q.t.visible = Math.abs(mid) < 200 * RT.detail + PC * 0.5;
    }
    for (const L of LINES) {
      const D = nearest((L.d0 + L.d1) / 2, here),
        lap = D - (L.d0 + L.d1) / 2,
        a = here - lap - BACK,
        b = here - lap + REACH;
      if (b < L.d0 || a > L.d1) continue;
      const P = lay(L, lap),
        n = Math.ceil((L.d1 - L.d0) / PC);
      let k = Math.max(0, Math.floor((a - L.d0) / PC));
      const e = Math.min(n - 1, Math.floor((b - L.d0) / PC));
      for (; k <= e; k++) {
        const key = L.id + lap + '.' + k;
        if (pieces.has(key)) continue;
        const q = buildPiece(L, P, k);
        q.lap = lap;
        pieces.set(key, q);
        if (!all) return 1;
      }
    }
    return 0;
  };

  /* ---------- tunnel mouths ---------- */
  const STONE = { k: [0, 0, 5] },
    BOARD = { k: [0, 0, 1] },
    PLAST = { k: [0, 0, 4] };
  const LOOK = {
    timber: { wall: 0x8d8780, how: STONE, cap: 0x9b958c, h: 6.0, beam: 0x5a4432 },
    red: { wall: 0xb26a44, how: STONE, cap: 0xc88a60, h: 7.2 },
    concrete: { wall: 0xb8ab98, how: PLAST, cap: 0xcabfae, h: 7.2 }
  };
  const portal = kind => {
    const K = LOOK[kind],
      b = new Build(),
      W = 2.75,
      H = K.h,
      OW = 7.2,
      OH = H + 2.0,
      arch = (w, h, n = 14) => {
        const o = [],
          y = h - w * 0.92;
        o.push([-w, -0.9], [-w, y]);
        for (let i = 1; i < n; i++) {
          const a = Math.PI * (1 - i / n);
          o.push([Math.cos(a) * w, y + Math.sin(a) * w * 0.92]);
        }
        o.push([w, y], [w, -0.9]);
        return o;
      };
    const A = arch(W, H),
      out = new T.Shape();
    out.moveTo(-OW, -0.9);
    out.lineTo(-OW, OH - 1.1);
    out.lineTo(-OW * 0.62, OH);
    out.lineTo(OW * 0.62, OH);
    out.lineTo(OW, OH - 1.1);
    out.lineTo(OW, -0.9);
    for (let i = A.length - 1; i >= 0; i--) out.lineTo(A[i][0], A[i][1]);
    b.add(new T.ExtrudeGeometry(out, { depth: 1.1, bevelEnabled: false }).translate(0, 0, -1.1), K.wall, K.how);
    /* arch stones stand a little proud, a coping runs along the top */
    {
      const B = arch(W + 0.55, H + 0.55),
        g = new T.Shape();
      B.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)));
      for (let i = A.length - 1; i >= 0; i--) g.lineTo(...A[i]);
      b.add(new T.ExtrudeGeometry(g, { depth: 0.16, bevelEnabled: false }), K.cap, K.how);
    }
    for (const q of [-1, 1]) {
      b.add(
        new T.BoxGeometry(OW * 0.38 + 0.5, 0.34, 1.7)
          .rotateZ(-q * Math.atan2(1.1, OW * 0.38))
          .translate(q * OW * 0.81, OH - 0.42, -0.45),
        K.cap,
        K.how
      );
    }
    b.add(new T.BoxGeometry(OW * 1.24 + 0.1, 0.36, 1.7).translate(0, OH + 0.1, -0.45), K.cap, K.how);
    /* wing walls step down along the cutting */
    for (const q of [-1, 1]) {
      const s = new T.Shape();
      s.moveTo(0, -1.2);
      s.lineTo(0, OH - 1.2);
      s.lineTo(3.4, OH - 2.9);
      s.lineTo(8.5, 1.2);
      s.lineTo(8.5, -1.2);
      const g = new T.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false });
      g.rotateY(-Math.PI / 2)
        .rotateY(q * 0.34)
        .translate(q * (OW - 0.3) + (q > 0 ? 0.4 : 0.4), 0, -0.2);
      b.add(g, K.wall, K.how);
    }
    /* the bore: lit at the mouth, black further in */
    {
      const n = A.length,
        L = 13,
        p = [],
        nn = [],
        c = [],
        k = [],
        wall = lin(K.beam || K.wall),
        R = [0, 1.2, 3, 6, L];
      for (let r = 0; r < R.length - 1; r++)
        for (let i = 0; i < n - 1; i++) {
          const a = A[i],
            e = A[i + 1],
            z0 = -R[r],
            z1 = -R[r + 1],
            dx = e[0] - a[0],
            dy = e[1] - a[1],
            l = Math.hypot(dx, dy) || 1,
            Nx = dy / l,
            Ny = -dx / l;
          for (const [q, z] of [
            [a, z0],
            [e, z0],
            [a, z1],
            [e, z0],
            [e, z1],
            [a, z1]
          ]) {
            p.push(q[0], q[1], z);
            nn.push(Nx, Ny, 0);
            const f = Math.exp(z / 2.1) * 0.8;
            c.push(wall[0] * f, wall[1] * f, wall[2] * f);
            k.push(0, 0, K.beam ? 1 : 0);
          }
        }
      p.push(
        -W - 0.5,
        -1,
        -L + 0.1,
        W + 0.5,
        -1,
        -L + 0.1,
        0,
        H + 3,
        -L + 0.1,
        -W - 0.5,
        -1,
        -L + 0.1,
        0,
        H + 3,
        -L + 0.1,
        -W - 3,
        H + 1,
        -L + 0.1,
        W + 0.5,
        -1,
        -L + 0.1,
        W + 3,
        H + 1,
        -L + 0.1,
        0,
        H + 3,
        -L + 0.1
      );
      for (let i = 0; i < 9; i++) {
        nn.push(0, 0, 1);
        c.push(0, 0, 0);
        k.push(0, 0, 0);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(nn, 3));
      const q = b.p.length / 3;
      b.add(g, (x, y, z) => [0, 0, 0]);
      for (let i = 0; i < c.length; i++) {
        b.c[q * 3 + i] = c[i];
        b.k[q * 3 + i] = k[i];
      }
    }
    if (K.beam) {
      for (const z of [0.12, -1.5, -3.2]) {
        for (const q of [-1, 1])
          b.add(
            new T.BoxGeometry(0.34, H - 1.35, 0.34).translate(q * (W - 0.12), (H - 1.35) / 2 - 0.5, z),
            K.beam,
            BOARD
          ).add(
            new T.BoxGeometry(0.34, 2.3, 0.34).rotateZ(q * 0.85).translate(q * (W - 0.95), H - 1.05, z),
            K.beam,
            BOARD
          );
        b.add(new T.BoxGeometry(2.7, 0.36, 0.36).translate(0, H - 0.28, z), K.beam, BOARD);
      }
    }
    return b.done(true);
  };

  /* ---------- beside the track: signals, a water tank for the steam engine ---------- */
  const lampU = { uRed: { value: new T.Vector4(0, 0, 0, 0) } };
  const things = []; /* { L, d, u, make } */
  const signal = old => {
    const b = new Build(),
      S = 0x5b6066;
    b.add(new T.CylinderGeometry(0.09, 0.13, 6.4, 10).translate(0, 3.2, 0), S).add(
      new T.BoxGeometry(0.7, 0.5, 0.7).translate(0, 0.1, 0),
      0x9a948a,
      PLAST
    );
    for (let i = 0; i < 14; i++) b.add(new T.BoxGeometry(0.42, 0.035, 0.035).translate(0, 0.8 + i * 0.4, -0.32), S);
    for (const q of [-1, 1]) b.add(new T.BoxGeometry(0.035, 5.6, 0.035).translate(q * 0.21, 3.5, -0.32), S);
    b.add(new T.BoxGeometry(0.75, 0.05, 0.6).translate(0, 5.1, -0.35), S);
    b.add(new T.CylinderGeometry(0.62, 0.62, 0.05, 20).rotateX(Math.PI / 2).translate(0, 6.2, 0.1), 0x16181a).add(
      new T.BoxGeometry(0.36, 1.05, 0.3).translate(0, 6.2, 0),
      0x1b1d20
    );
    for (let i = 0; i < 3; i++)
      b.add(
        new T.CylinderGeometry(0.15, 0.15, 0.28, 12, 1, true, -0.3, Math.PI + 0.6)
          .rotateZ(Math.PI / 2)
          .rotateY(-Math.PI / 2)
          .translate(0, 6.52 - i * 0.32, 0.28),
        0x101214
      );
    return b.done(true);
  };
  const tank = () => {
    const b = new Build(),
      W = 0x7d6a55,
      D = 0x5e4c3c;
    for (const x of [-1.7, 0, 1.7])
      for (const z of [-1.7, 0, 1.7]) b.add(new T.BoxGeometry(0.32, 5.2, 0.32).translate(x, 2.1, z), D, BOARD);
    for (const y of [1.6, 4.2])
      for (const q of [-1.7, 0, 1.7])
        b.add(new T.BoxGeometry(4, 0.2, 0.16).translate(0, y, q + 0.2), D).add(
          new T.BoxGeometry(0.16, 0.2, 4).translate(q + 0.2, y - 0.3, 0),
          D
        );
    for (const q of [-1, 1])
      for (const s of [-1, 1])
        b.add(new T.BoxGeometry(0.12, 4.4, 0.12).rotateZ(s * 0.66).translate(0, 2.2, q * 1.9), D);
    b.add(new T.BoxGeometry(5, 0.3, 5).translate(0, 4.8, 0), D, BOARD);
    {
      const g = new T.CylinderGeometry(2.25, 2.35, 4.2, 40).translate(0, 7.05, 0);
      b.add(g, (x, y, z) => {
        const a = Math.atan2(z, x) * 13,
          h = 0.78 + 0.42 * (0.5 + 0.5 * Math.sin(Math.floor(a) * 12.9898));
        const w = lin(W);
        return [w[0] * h, w[1] * h, w[2] * h];
      });
    }
    for (const y of [5.4, 6.2, 7.0, 7.8, 8.6])
      b.add(
        new T.TorusGeometry(2.34 - (y - 5) * 0.022, 0.035, 5, 40).rotateX(Math.PI / 2).translate(0, y, 0),
        0x3a3634
      );
    b.add(new T.ConeGeometry(2.75, 1.5, 28).translate(0, 9.9, 0), 0x6b4a38, { k: [0, 0, 2] }).add(
      new T.ConeGeometry(0.22, 0.6, 8).translate(0, 10.9, 0),
      0x6b4a38
    );
    /* the spout, folded up against the side that faces the track */
    b.add(new T.CylinderGeometry(0.17, 0.22, 3.3, 10).rotateZ(-0.42).translate(2.95, 7.2, 0), 0x4b4a48)
      .add(new T.CylinderGeometry(0.03, 0.03, 2.6, 5).rotateZ(0.5).translate(2.7, 9.0, 0.3), 0x2b2a28)
      .add(new T.BoxGeometry(0.5, 0.5, 0.7).translate(2.3, 5.6, 0), 0x4b4a48);
    return b.done(true);
  };
  const near = [];
  const layThings = () => {
    for (const L of LINES) {
      L.gates.forEach(g => near.push({ L, d: g.d, gate: g, geo: portal(g.kind), range: 1500 }));
      const sd = L.side;
      for (const [d, w, how] of {
        co: [
          [1700, -4.2, 'sig'],
          [2060, -6.4, 'tank'],
          [2980, -4.2, 'sig']
        ],
        ut: [
          [10820, 4.0, 'sig'],
          [11480, 4.0, 'sig']
        ],
        az: [
          [20080, -4.2, 'sig'],
          [21180, -4.2, 'sig'],
          [22420, -4.2, 'sig']
        ],
        night: [
          [26420, -4.2, 'sig'],
          [27020, -4.2, 'sig']
        ]
      }[L.id])
        near.push({ L, d, off: w, how, geo: how === 'tank' ? tank() : signal(), range: how === 'tank' ? 1400 : 700 });
    }
  };
  const lampMat = () =>
    new T.SpriteMaterial({
      map: RT.glowTex,
      color: 0x4dff9a,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false
    });
  const dressNear = here => {
    for (const q of near) {
      const D = nearest(q.d, here),
        a = D - here,
        on = a < q.range && a > -140;
      if (!q.o) {
        if (!on) continue;
        q.o = new T.Group();
        const m = new T.Mesh(q.geo, RT.mats.built);
        m.receiveShadow = true;
        q.o.add(m);
        RT.casts(m);
        q.o.matrixAutoUpdate = false;
        m.matrixAutoUpdate = false;
        if (q.how === 'sig') {
          const s = (q.lamp = new T.Sprite(lampMat()));
          s.position.set(0, 5.88, 0.42);
          s.scale.setScalar(0.9);
          q.o.add(s);
        }
        root.add(q.o);
      }
      q.o.visible = on;
      if (on && q.D !== D) {
        q.D = D;
        const L = q.L,
          P = lay(L, D - q.d),
          s = along(P, L, q.d);
        spot(P, s - 1, o1);
        const ax = o1.x,
          az = o1.z;
        spot(P, s + 1, o1);
        const tx = o1.x - ax,
          tz = o1.z - az,
          l = Math.hypot(tx, tz),
          fx = tx / l,
          fz = tz / l;
        spot(P, s, o1);
        const w = q.off || 0;
        q.s = s;
        /* z of the model looks out of the tunnel, or back towards whoever is coming */
        const dir = q.gate ? -q.gate.dir : -1,
          zx = fx * dir,
          zz = fz * dir;
        q.o.matrix.set(
          zz,
          0,
          zx,
          o1.x - fz * w,
          0,
          1,
          0,
          o1.y - (q.gate ? 0.1 : 0.74),
          -zx,
          0,
          zz,
          o1.z + fx * w,
          0,
          0,
          0,
          1
        );
        q.o.updateMatrixWorld(true);
      }
    }
  };

  /* ================= the trains ================= */
  /* where each painted side lies on the sheet (tex/trains.webp), in dots: left, top, width, height */
  const SW = 2048,
    SH = 1824,
    SHEET = {
      coach: [0, 0, 880, 164],
      bag: [884, 0, 880, 164],
      roundel: [1768, 2, 124, 124],
      cab: [1896, 2, 128, 64],
      tender: [1388, 292, 400, 124],
      lcoach: [0, 168, 1384, 124],
      dome: [0, 294, 1384, 124],
      lbag: [0, 420, 1384, 124],
      lobs: [0, 546, 1384, 124],
      headR: [0, 672, 1172, 202],
      headL: [0, 876, 1172, 202],
      nose: [0, 1590, 200, 232],
      hood: [0, 1440, 744, 148],
      box0: [0, 1080, 672, 118],
      box1: [676, 1080, 672, 118],
      box2: [1352, 1080, 672, 118],
      box3: [0, 1200, 672, 118],
      box4: [676, 1200, 672, 118],
      box5: [1352, 1200, 672, 118],
      box6: [0, 1320, 672, 118],
      box7: [676, 1320, 672, 118],
      car0: [1176, 672, 868, 172],
      car1: [1176, 876, 868, 172],
      car2: [204, 1592, 868, 172],
      car3: [1076, 1592, 868, 172],
      hop0: [1352, 1324, 692, 96],
      hop1: [748, 1440, 692, 96],
      tank0: [1388, 168, 540, 44],
      tank1: [1388, 214, 540, 44],
      cab2: [1388, 546, 584, 124]
    };
  const rect = n => {
    const q = SHEET[n];
    return q ? [q[0] / SW, q[1] / SH, q[2] / SW, q[3] / SH] : [0, 0, 0, 0];
  };
  /* side: metres along (ahead is plus) and up that the picture covers. end: metres across and up of a round sign or a nose, and its picture */
  const CO = [-6.05, 6.05, 0.98, 3.22],
    LI = [-12.35, 12.35, 0.86, 3.1],
    CARS = {
      loco: { m: 'steam', side: CO.map((_, i) => [-4.62, -3.36, 1.8, 2.42][i]), pic: ['cab'], cap: 2 },
      tender: { m: 'steam', side: [-2.66, 2.84, 1.2, 2.9], pic: ['tender'], cap: 2, truck: 'truck' },
      coach: { m: 'steam', side: CO, pic: ['coach'], cap: 12, truck: 'truck' },
      bag: { m: 'steam', side: CO, pic: ['bag'], cap: 3, truck: 'truck' },
      obs: { m: 'steam', side: CO, pic: ['coach'], cap: 2, truck: 'truck', end: [-0.33, 0.33, 1.33, 1.99, 'roundel'] },
      head: {
        m: 'liner',
        side: [-10.4, 10.56, 0.74, 4.36],
        pic: ['headR'],
        left: 'headL',
        cap: 4,
        truck: 'truck6',
        end: [-1.6, 1.6, 0.74, 4.36, 'nose']
      },
      lcoach: { m: 'liner', part: 'coach', side: LI, pic: ['lcoach'], cap: 8, truck: 'ltruck' },
      dome: { m: 'liner', side: LI, pic: ['dome'], cap: 4, truck: 'ltruck' },
      lbag: { m: 'liner', part: 'bag', side: LI, pic: ['lbag'], cap: 3, truck: 'ltruck' },
      lobs: {
        m: 'liner',
        part: 'obs',
        side: LI,
        pic: ['lobs'],
        cap: 2,
        truck: 'ltruck',
        end: [-0.41, 0.41, 0.87, 1.69, 'roundel']
      },
      diesel: {
        m: 'freight',
        side: [-8.2, 4.15, 1.5, 3.95],
        pic: ['hood'],
        cap: 6,
        truck: 'truck6',
        end: [-0.34, 0.34, 2.38, 3.06, 'roundel']
      },
      well: { m: 'freight', side: LI, pic: ['cab'], cap: 24, truck: 'truck' },
      container: {
        m: 'freight',
        side: [-7.62, 7.62, 0.06, 2.8],
        cap: 48,
        pic: ['box0', 'box1', 'box2', 'box3', 'box4', 'box5', 'box6', 'box7'],
        dye: [0xa83a26, 0x274f7a, 0xd9a02e, 0xd8cfbd, 0x2f7f7c, 0x2c3140, 0xb9582c, 0x47663f]
      },
      boxcar: {
        m: 'freight',
        side: [-8.05, 8.05, 1.1, 4.25],
        cap: 20,
        truck: 'truck',
        pic: ['car0', 'car1', 'car2', 'car3'],
        dye: [0x7b3a26, 0xd9a02e, 0x2c6470, 0x8f8b80]
      },
      hopper: {
        m: 'freight',
        side: [-6.7, 6.7, 2.0, 3.75],
        cap: 20,
        truck: 'truck',
        pic: ['hop0', 'hop1'],
        dye: [0xb9b3a4, 0xc98a4b]
      },
      tank: { m: 'freight', side: [-4.2, 4.2, 2.4, 3.04], cap: 14, truck: 'truck', pic: ['tank0', 'tank1'] },
      caboose: { m: 'freight', side: [-4.55, 4.55, 1.15, 3.55], cap: 2, truck: 'truck', pic: ['cab2'] },
      truck: { m: 'steam', cap: 60 },
      truck6: { m: 'liner', cap: 10 },
      ltruck: { m: 'liner', part: 'truck', cap: 22 },
      driver: { m: 'steam', cap: 16 },
      siderod: { m: 'steam', cap: 4 },
      mainrod: { m: 'steam', cap: 4 },
      crosshead: { m: 'steam', cap: 4 }
    };
  const uTR = { value: null },
    uLen = { value: 1000 };
  /* one paint for everything: the sheet's picture on the sides, real steel, glass that mirrors the sky by day and shows the lit inside after dark.
   aK.x: 4 lamp, 5 picture, 6 fluted steel, 7 glass, 8 night lamp, 9 the car's own colour. iV: metres along the line, lights on, a number of its own, which way it runs */
  const carMat = d => {
    const E = d.end || [0, 1, 0, 1],
      v4 = a => ({ value: new T.Vector4(a[0], a[1], a[2], a[3]) });
    return RT.lit('train', {
      uniforms: Object.assign({}, RT.stuffU, {
        uTR,
        uLen,
        uEx: v4(d.side || [0, 1, 0, 1]),
        uE2: v4(E),
        uR2: v4(rect(E[4])),
        uRL: v4(rect(d.left)),
        uTail: { value: 0 }
      }),
      vpars:
        'attribute vec3 aK; attribute float aS; attribute vec4 iR,iV; attribute vec3 iT; varying vec3 vK,vP,vQ,vX,vT; varying vec4 vR; varying vec3 vV; varying float vS;',
      vmain:
        'vK=aK; vS=aS; if(aK.x>4.5&&aK.x<5.5||aK.x>6.5&&aK.x<7.5) vK.z=.94; else if(aK.x>5.5&&aK.x<6.5) vK.z=.6+.4*aK.z; vP=position; vQ=normal; vR=iR; vT=iT; vV=vec3(iV.x-iV.w*position.z,iV.y,iV.z); vX=instanceMatrix[0].xyz;',
      fpars:
        'varying vec3 vK,vP,vQ,vX,vT; varying vec4 vR; varying vec3 vV; uniform sampler2D uTR; uniform vec4 uEx,uE2,uR2,uRL; uniform float uLen; varying float vS; float mG,mS,mF,mD; vec3 mI;' +
        RT.ENV +
        '\n' +
        RT.STUFF,
      fcolor: `{ float gk=vK.x; mG=0.; mS=step(1.001,vK.y); mF=0.; mI=vec3(1.,.58,.26)*.55; /* daylight ends a few metres into a tunnel */ mD=1.-(1.-smoothstep(1.,-7.,vV.x))*(1.-smoothstep(uLen-1.,uLen+7.,vV.x));
    if(gk>4.5&&gk<5.5){ vec4 r=vR; vec2 q; if(abs(vQ.x)>.45){ float a=(-vP.z-uEx.x)/(uEx.y-uEx.x); if(vQ.x<0.){ a=1.-a; if(uRL.z>0.) r=uRL; } q=vec2(a,1.-(vP.y-uEx.z)/(uEx.w-uEx.z)); } else { r=uR2; float a=(vP.x-uE2.x)/(uE2.y-uE2.x); q=vec2(vQ.z<0.?1.-a:a,1.-(vP.y-uE2.z)/(uE2.w-uE2.z)); }
      vec4 t=texture2D(uTR,r.xy+clamp(q,.003,.997)*r.zw); vec3 c=t.rgb*t.rgb; mG=1.-smoothstep(.14,.50,t.a); mS=(1.-smoothstep(.72,.95,t.a))*(1.-mG); mI=c*vec3(1.06,.80,.58); diffuseColor.rgb=mix(c,c*.045,mG); if(mS>.5&&vP.y<1.46) mF=1.; }
    else if(gk>5.5&&gk<6.5) mF=1.; else if(gk>6.5&&gk<7.5) mG=1.; else if(gk>8.5) diffuseColor.rgb=vT*(.86+.24*texture2D(uNoise,vP.zy*.11+vV.z).g);
    float sh=vK.y-step(1.001,vK.y); gAo=vK.z*vK.z; rtMade(mG>.5?0.:mS>.5?6.:vS,vP+vec3(0.,0.,vV.z*7.3),vQ,mS*(1.-mG),mix(sh,.86,max(mS,mG)),diffuseColor.rgb); if(mS>.5){ gRo=max(gRo,.18); gMt=.72; } }`,
      fnormal: `normal=normalize(normal+gBn*(1.-mG)); if(mF>.5){ float s=vK.x>5.5?atan(vP.x,vP.y-2.6)*1.55:vP.y, ph=s*70., w=fwidth(ph); vec3 t=normalize((viewMatrix*vec4(vX*-vQ.y,0.)).xyz+(viewMatrix*vec4(0.,1.,0.,0.)).xyz*vQ.x); normal=normalize(normal+t*cos(ph)*.40*(1.-smoothstep(1.1,2.8,w))); }`,
      flight:
        'reflectedLight.indirectDiffuse*=vK.z*vK.z*(1.3-.3*vK.z)*(1.-mD); reflectedLight.directDiffuse*=(.35+.65*vK.z)*(1.-mD); gSh*=(.2+.8*vK.z)*(1.-mD); gAo*=1.-mD;',
      around: 'rtSheen(rtEnv(reflect(vd,wn),gRo)*1.15)',
      fend: `{ if(mG>.01){ /* window glass mirrors the country by day */ vec3 vd=normalize(vFogW),wn=inverseTransformDirection(normal,viewMatrix),rf=reflect(vd,wn); float nv=clamp(-dot(vd,wn),0.,1.); outgoingLight+=rtEnv(rf,.02)*(.03+.93*pow(1.-nv,4.))*mG*(1.-mD); }
    /* lamplight behind the glass, each car a little different */
    float ev=max(smoothstep(.10,.55,uNight),mD*.8); outgoingLight+=mI*mG*vV.y*ev*(1.9+.7*sin(vV.z*37.))*(.8+.2*texture2D(uNoise,vec2(vP.z*.21,vV.z)).r);
    float gk=vK.x; if(gk>3.5&&gk<4.5) outgoingLight+=vec3(1.,.90,.70)*vV.y*22.; else if(gk>7.5&&gk<8.5) outgoingLight+=diffuseColor.rgb*(.2+7.*ev)*vV.y; }`
    });
  };
  const fleet = {};
  /* a bogie for far off: two frames and four discs */
  const plainTruck = () => {
    const b = new Build(),
      D = 0x2a2826;
    for (const q of [-1, 1]) {
      b.add(new T.BoxGeometry(0.14, 0.34, 2.5).translate(q * 1.04, 0.56, 0), D, { k: [0, 0.15, 0.55] });
      for (const z of [-0.95, 0.95])
        b.add(new T.CylinderGeometry(0.46, 0.46, 0.12, 9).rotateZ(Math.PI / 2).translate(q * 0.74, 0.46, z), D, {
          k: [0, 0.15, 0.45]
        });
    }
    b.add(new T.BoxGeometry(2, 0.24, 0.5).translate(0, 0.68, 0), D, { k: [0, 0.1, 0.4] });
    return b.done(true);
  };
  /* each kind of car is one batch close by, which throws shadows, and one far off, which does not */
  const bucket = (n, far) => {
    const key = far ? n + '.far' : n,
      f = fleet[key];
    if (f) return f;
    const d = CARS[n],
      src = far ? bucket(n) : null,
      truck = /truck/.test(n);
    let g;
    if (far) {
      g = new T.BufferGeometry();
      const q = truck ? plainTruck() : src.m.geometry;
      for (const k of ['position', 'normal', 'color', 'aK', 'aS'])
        if (q.attributes[k]) g.setAttribute(k, q.attributes[k]);
      if (q.index) g.setIndex(q.index);
      g.boundingSphere = q.boundingSphere;
    } else g = RT.modelGeo(d.m, d.part || n);
    const cap = d.cap,
      m = new T.InstancedMesh(g, far ? src.m.material : carMat(d), cap),
      at = (k, s) => {
        const a = new T.InstancedBufferAttribute(new Float32Array(cap * s), s).setUsage(T.DynamicDrawUsage);
        g.setAttribute(k, a);
        return a;
      };
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.frustumCulled = false;
    m.receiveShadow = !far;
    m.matrixAutoUpdate = false;
    m.count = 0;
    m.visible = false;
    root.add(m);
    if (!far && !/truck|rod/.test(n))
      RT.casts(m, { tile: 2, on: () => m.visible && trains.list.some(t => t.near < 170) });
    return (fleet[key] = {
      m,
      iR: at('iR', 4),
      iV: at('iV', 4),
      iT: at('iT', 3),
      n: 0,
      cap,
      info: RT.models[d.m].head.cars[d.part || n] || {},
      rects: (d.pic || []).map(rect),
      dyes: (d.dye || []).map(lin),
      d
    });
  };
  let ready = false,
    loading = null;
  RT.loadTrains = () =>
    loading ||
    (loading = (async () => {
      const [a, l] = await Promise.all([
        RT.image('tex/trains.webp'),
        RT.image('tex/trainsa.webp'),
        RT.loadModel('steam'),
        RT.loadModel('liner'),
        RT.loadModel('freight')
      ]);
      const t = (uTR.value = RT.withAlpha(a, l));
      t.anisotropy = 4;
      t.needsUpdate = true;
      for (const n in CARS) {
        bucket(n);
        if (!/driver|rod|crosshead/.test(n)) bucket(n, true);
      }
      if (!puffMesh) makePuffs();
      beam(0);
      if (RT.warm) RT.warm(root);
      was = RT.car.d;
      fresh = false;
      ready = true;
    })().catch(e => {
      loading = null;
      throw e;
    }));

  /* what a train is made of. L and b (half the way between its bogies) come with the models */
  const R0 = Math.random,
    any = a => a[Math.floor(R0() * a.length)];
  const KIND = {
    /* the engine pulls six old coaches over the valley; it is slower than you, so you catch it up and roll past */
    steam: {
      v: 18.5,
      rel: -3.6,
      start: [250, 330],
      cars: () => ['loco', 'tender', 'bag', 'coach', 'coach', 'coach', 'coach', 'obs']
    },
    /* two engines and nine silver cars; a little faster than you, so it draws slowly past */
    liner: {
      v: 27,
      rel: 2.9,
      start: [30, 70],
      cars: () => ['head', 'head-', 'lbag', 'lcoach', 'dome', 'lcoach', 'lcoach', 'dome', 'lobs']
    },
    freight: {
      v: 23,
      rel: -2.3,
      start: [330, 390],
      cars: () => {
        const o = ['diesel', 'diesel', 'diesel-'],
          stack = R0() < 0.5;
        if (stack) for (let i = 0; i < 15; i++) o.push('well');
        else {
          const mix = () => {
            const k = any(['boxcar', 'hopper', 'tank', 'boxcar', 'well']),
              n = 1 + Math.floor(R0() * 3.4);
            for (let i = 0; i < n; i++) o.push(k);
          };
          while (o.length < 19) mix();
          o.length = 19;
          o.push('caboose');
        }
        return o;
      }
    }
  };
  const trains = (RT.trains = { on: true, list: [], plan: null, puffs: null });
  class Train {
    constructor(kind, L, lap, dir, s, v) {
      const K = KIND[kind];
      Object.assign(this, { kind, L, lap, dir, s, v, K, roll: 0, seed: R0() * 9, hoot: 0, age: 0 });
      let q = 0;
      this.cars = K.cars().map((n, i) => {
        const back = n.endsWith('-'),
          t = back ? n.slice(0, -1) : n,
          f = bucket(t),
          e = {
            t,
            f,
            back,
            L: f.info.L,
            b: f.info.b,
            at: q + f.info.L / 2,
            k: Math.floor(R0() * Math.max(1, f.rects.length)),
            r: R0(),
            load: t === 'well' ? [Math.floor(R0() * 8), R0() < 0.86 ? Math.floor(R0() * 8) : -1] : null
          };
        q += e.L;
        return e;
      });
      this.len = q;
    }
    get tail() {
      return this.s - this.dir * this.len;
    }
  }
  const p1 = {},
    p2 = {},
    p3 = {},
    A = new T.Matrix4(),
    B = new T.Matrix4(),
    D = new T.Matrix4(),
    V = new T.Vector3(),
    Q4 = new T.Quaternion(),
    EU = new T.Euler();
  /* a matrix that stands on the track at (x, y, z) and looks along (fx, fy, fz) */
  const stand = (m, x, y, z, fx, fy, fz) => {
    const l = Math.hypot(fx, fy, fz) || 1;
    fx /= l;
    fy /= l;
    fz /= l;
    const h = Math.hypot(fx, fz) || 1,
      rx = -fz / h,
      rz = fx / h,
      ux = -rz * fy,
      uy = rz * fx - rx * fz,
      uz = rx * fy;
    return m.set(rx, ux, -fx, x, 0, uy, -fy, y, rz, uz, -fz, z, 0, 0, 0, 1);
  };
  const push = (f, m, s, dir, lit, seed, k = 0) => {
    if (f.n >= f.cap) return;
    const i = f.n++;
    m.toArray(f.m.instanceMatrix.array, i * 16);
    const r = f.rects[k] || f.rects[0];
    if (r) f.iR.array.set(r, i * 4);
    f.iV.array[i * 4] = s;
    f.iV.array[i * 4 + 1] = lit;
    f.iV.array[i * 4 + 2] = seed;
    f.iV.array[i * 4 + 3] = dir;
    const c = f.dyes[k];
    if (c) f.iT.array.set(c, i * 3);
  };
  const RW = 0.64,
    PIN = 0.3,
    ROD = 3.05,
    AX = [1.95, 0.55, -0.85, -2.25],
    HEADY = 0.84;
  /* wheels turn, the side rods go round with them, the main rods push */
  const motion = (t, M0) => {
    const f = bucket('driver'),
      a = t.roll / RW;
    for (const sd of [1, -1]) {
      const ph = sd > 0 ? -a : a + Math.PI / 2;
      for (const y of AX) {
        A.makeRotationX(ph);
        if (sd < 0) {
          B.makeRotationY(Math.PI);
          A.premultiply(B);
        }
        A.setPosition(sd * 0.72, RW, -y);
        push(f, A.premultiply(M0), t.at0, t.dir, 1, 0);
      }
      const c = Math.cos(ph),
        s = Math.sin(ph),
        py = s * PIN,
        pz = -c * PIN * sd; /* where the pins are now, seen from the engine */
      if (sd > 0) A.makeTranslation(0.72, RW + py, pz);
      else {
        A.makeRotationY(Math.PI);
        A.setPosition(-0.72, RW + py, 0.3 + pz);
      }
      push(bucket('siderod'), A.premultiply(M0), t.at0, t.dir, 1, 0);
      const ay = RW + py,
        az = -AX[2] + pz,
        dy = HEADY - ay,
        dz = -Math.sqrt(ROD * ROD - dy * dy);
      if (sd > 0) A.makeRotationX(Math.atan2(dy, -dz));
      else {
        A.makeRotationX(Math.atan2(dy, dz));
        B.makeRotationY(Math.PI);
        A.premultiply(B);
      }
      A.setPosition(sd * 0.72, ay, az);
      push(bucket('mainrod'), A.premultiply(M0), t.at0, t.dir, 1, 0);
      A.makeTranslation(sd * 1.1, HEADY, az + dz);
      push(bucket('crosshead'), A.premultiply(M0), t.at0, t.dir, 1, 0);
    }
  };
  const lampPos = {
    loco: [[0, 3.52, -4.46]],
    head: [
      [0, 2.4, -10.62],
      [0, 2.9, -10.1]
    ],
    diesel: [
      [-0.16, 4.2, -6.7],
      [0.16, 4.2, -6.7]
    ]
  };
  const halos = [];
  const glare = i =>
    halos[i] ||
    (() => {
      const h = RT.halo(0xffe9c0, 3);
      h.visible = false;
      h.matrixAutoUpdate = true;
      root.add(h);
      return (halos[i] = h);
    })();
  const beamMat = RT.glow('beam', {
      map: RT.glowTex,
      color: 0xffd9a0,
      add: true,
      fend: 'outgoingLight*=smoothstep(.05,.6,uNight)*.55;'
    }),
    beams = [];
  const beam = i =>
    beams[i] ||
    (() => {
      const m = new T.Mesh(new T.PlaneGeometry(9, 64).rotateX(-Math.PI / 2), beamMat);
      m.matrixAutoUpdate = false;
      m.renderOrder = 1;
      m.visible = false;
      root.add(m);
      return (beams[i] = m);
    })();
  /* put every car of every train on the rails for this frame */
  const pose = (cam, night) => {
    for (const n in fleet) fleet[n].n = 0;
    const lamp = RT.fx.lamps[2];
    let nh = 0,
      nb = 0,
      close = 700;
    lamp.p.w = 0;
    const cx = cam.position.x,
      cz = cam.position.z;
    for (const t of trains.list) {
      const P = lay(t.L, t.lap),
        d = t.dir;
      uLen.value = P.len;
      t.near = 1e9;
      t.nearS = 0;
      for (let i = 0; i < t.cars.length; i++) {
        const c = t.cars[i],
          sc = t.s - d * c.at;
        if (sc < -14 || sc > P.len + 14) {
          c.x = undefined;
          continue;
        }
        spot(P, sc + d * c.b, p1);
        spot(P, sc - d * c.b, p2);
        const fx = p1.x - p2.x,
          fy = p1.y - p2.y,
          fz = p1.z - p2.z,
          x = (p1.x + p2.x) / 2,
          y = (p1.y + p2.y) / 2,
          z = (p1.z + p2.z) / 2,
          dist = Math.hypot(x - cx, z - cz);
        c.x = x;
        c.y = y;
        c.z = z;
        if (dist < t.near) {
          t.near = dist;
          t.nearS = i;
        }
        const h = c.back ? -1 : 1,
          sway = 0.006 * Math.sin(t.roll * 0.11 + i * 2.3) * Math.min(1, t.v / 15);
        stand(M, x, y, z, fx * h, fy * h, fz * h);
        if (dist < 200) {
          EU.set(0, 0, sway);
          D.makeRotationFromEuler(EU);
          M.multiply(D);
        }
        const off = dist > 105;
        push(off ? bucket(c.t, true) : c.f, M, sc, d * h, 1, c.r, c.k);
        if (c.load)
          for (let q = 0; q < 2; q++)
            if (c.load[q] >= 0) {
              D.makeTranslation(0, 0.44 + q * 2.86, 0);
              A.multiplyMatrices(M, D);
              push(bucket('container', off), A, sc, d * h, 1, c.r + q, c.load[q]);
            }
        const tr = CARS[c.t].truck;
        if (tr && dist < 700)
          for (const [p, o] of [
            [p1, c.b],
            [p2, -c.b]
          ]) {
            spot(P, sc + d * (o + 1), p3);
            const ax = p3.x,
              ay = p3.y,
              az = p3.z;
            spot(P, sc + d * (o - 1), p3);
            stand(A, p.x, p.y, p.z, ax - p3.x, ay - p3.y, az - p3.z);
            push(bucket(tr, off), A, sc, d, 1, 0);
          }
        if (c.t === 'loco') {
          t.at0 = sc;
          if (dist < 520) motion(t, M);
          t.stack = V.set(0, 4.12, -3.35).applyMatrix4(M).clone();
          t.pipe = V.set(0, 0.75, -3.9).applyMatrix4(M).clone();
          t.pipeR = [-fz, fx];
          t.whistle = V.set(0.3, 3.75, 0.45).applyMatrix4(M).clone();
        }
        if (c.t === 'diesel' || c.t === 'head') {
          (t.vents = t.vents || [])[i] = V.set(0, c.t === 'head' ? 4.5 : 4.5, c.t === 'head' ? 3 : 1.55)
            .applyMatrix4(M)
            .clone();
        }
        /* lamps shine at you only when you are in front of them */
        if (i === 0 && lampPos[c.t]) {
          const l = Math.hypot(fx, fz) || 1,
            face = ((cx - x) * fx + (cz - z) * fz) / l / Math.max(1, dist),
            in_ = sc > 0 && sc < P.len ? 1 : 0.25;
          for (const q of lampPos[c.t]) {
            const g = glare(nh++);
            g.visible = face > 0.12;
            if (g.visible) {
              V.set(q[0], q[1], q[2]).applyMatrix4(M);
              g.position.copy(V);
              const k = ss(0.12, 0.9, face) * in_;
              g.scale.setScalar((1.6 + dist * 0.022) * (0.7 + 0.8 * night));
              g.material.opacity = k * (0.42 + 0.58 * night);
            }
          }
          if (night > 0.06 && dist < close && sc > 0 && sc < P.len) {
            /* its great headlight reaches far down the line */
            close = dist;
            const q = lampPos[c.t][0];
            V.set(0, q[1], q[2] - 0.4).applyMatrix4(M);
            lamp.p.set(V.x, V.y, V.z, 9 * night);
            V.set(fx / l, fy / l - 0.02, fz / l).normalize();
            lamp.d.set(V.x, V.y, V.z, 0.982);
          }
          if (night > 0.06 && dist < 700) {
            const m = beam(nb++);
            m.visible = true;
            D.makeTranslation(0, 0.16, -40);
            m.matrix.multiplyMatrices(M, D);
            m.updateMatrixWorld(true);
          }
        }
      }
    }
    for (; nh < halos.length; nh++) halos[nh].visible = false;
    for (; nb < beams.length; nb++) beams[nb].visible = false;
    for (const n in fleet) {
      const f = fleet[n],
        c = f.n;
      f.m.count = c;
      f.m.visible = c > 0;
      if (!c) continue;
      f.m.instanceMatrix.needsUpdate = true;
      if (f.rects.length) f.iR.needsUpdate = true;
      f.iV.needsUpdate = true;
      if (f.dyes.length) f.iT.needsUpdate = true;
    }
  };

  /* ---------- smoke and steam: billows grown and lit like the clouds ---------- */
  const NP = 130,
    PU = { p: new Float32Array(NP * 4), q: new Float32Array(NP * 4), c: new Float32Array(NP * 2) },
    live = [];
  let puffMesh = null;
  const makePuffs = () => {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [k, a, s] of [
      ['iP', PU.p, 4],
      ['iQ', PU.q, 4],
      ['iC', PU.c, 2]
    ])
      g.setAttribute(k, new T.InstancedBufferAttribute(a, s).setUsage(T.DynamicDrawUsage));
    g.instanceCount = 0;
    const cu = RT.sky.cu;
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: Object.assign({}, U, {
        uCloudTex: cu.uCloudTex,
        uCloudTex2: cu.uCloudTex2,
        uCloudL: cu.uCloudL,
        uCloudS: cu.uCloudS,
        uBounce: cu.uBounce,
        uCloudDir: cu.uCloudDir
      }),
      vertexShader: `attribute vec4 iP,iQ; attribute vec2 iC; varying vec2 vT; varying vec3 vL,vFogW; varying vec4 vQ2; uniform vec3 uCloudDir; void main(){ float c=cos(iQ.x),s=sin(iQ.x); vec4 mv=viewMatrix*vec4(iP.xyz,1.); mv.xy+=vec2(c*position.x-s*position.y,s*position.x+c*position.y)*iP.w; vFogW=mv.xyz*mat3(viewMatrix); vec3 d=(viewMatrix*vec4(uCloudDir,0.)).xyz; vL=vec3(dot(d.xy,vec2(c,s)),dot(d.xy,vec2(-s,c)),d.z); vT=iC+vec2(position.x+.5,.5-position.y)*vec2(.1240234); vQ2=iQ; gl_Position=projectionMatrix*mv; }`,
      fragmentShader:
        RT.ATMOS +
        `varying vec2 vT; varying vec3 vL,vFogW; varying vec4 vQ2; uniform sampler2D uCloudTex,uCloudTex2; uniform vec3 uCloudL,uCloudS,uBounce; void main(){ vec4 t=texture2D(uCloudTex,vT); float n=texture2D(uNoise,vT*7.+vQ2.w).g; float a=t.a*smoothstep(vQ2.z,vQ2.z+.42,t.a*.62+n*.50)*vQ2.y; if(a<.006) discard; vec3 b=texture2D(uCloudTex2,vT).rgb; vec3 A=t.rgb*t.rgb*1.6,B=b*b*1.6,q=vL*vL; q/=q.x+q.y+q.z;
      float L=q.x*(vL.x>0.?A.r:A.g)+q.y*(vL.y>0.?A.b:.34+.3*B.b)+q.z*(vL.z>0.?B.r:B.g); vec3 d=normalize(vFogW); float s=max(dot(d,uSun),0.); vec3 c=uCloudL*L+uCloudS*(.52+.55*min(B.b,1.2))*.62+uBounce*.35; c+=(uGlow*1.1+uCloudL*.15)*B.g*q.z*step(vL.z,0.)*pow(s,3.)*.8+uGlow*pow(s,6.)*(1.-t.a)*.5; float dk=floor(vQ2.w); c*=mix(1.,.40,dk*.1); c=mix(c,.7+(1.-exp(-(c-.7)*2.6))*.32,step(.7,c)); gl_FragColor=vec4(rtFog(c,vFogW),a); }`
    });
    puffMesh = new T.Mesh(g, m);
    puffMesh.frustumCulled = false;
    puffMesh.matrixAutoUpdate = false;
    puffMesh.renderOrder = 3;
    root.add(puffMesh);
  };
  /* dark is 0 white steam .. 9 black smoke */
  const puff = (x, y, z, vx, vy, vz, size, grow, life, dark, alpha) => {
    if (live.length >= NP) live.shift();
    live.push({
      x,
      y,
      z,
      vx,
      vy,
      vz,
      size,
      grow,
      life,
      age: 0,
      dark,
      alpha,
      r: R0() * TAU,
      w: (R0() - 0.5) * 0.35,
      c: R0() < 0.5 ? 0 : 1,
      s: R0() * 0.99
    });
  };
  const stepPuffs = (dt, cam) => {
    if (!puffMesh) makePuffs();
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      p.age += dt;
      if (p.age > p.life) {
        live.splice(i, 1);
        continue;
      }
      const k = Math.exp(-dt * 1.15);
      p.vx = p.vx * k + 0.9 * (1 - k);
      p.vz = p.vz * k - 0.3 * (1 - k);
      p.vy = p.vy * Math.exp(-dt * 0.75) + 0.3 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.size += p.grow * dt * Math.exp(-p.age * 0.16);
      p.r += p.w * dt;
      p.far = (p.x - cam.position.x) ** 2 + (p.z - cam.position.z) ** 2;
    }
    live.sort((a, b) => b.far - a.far);
    const g = puffMesh.geometry;
    let n = 0;
    for (const p of live) {
      const t = p.age / p.life,
        i = n * 4;
      PU.p[i] = p.x;
      PU.p[i + 1] = p.y;
      PU.p[i + 2] = p.z;
      PU.p[i + 3] = p.size;
      PU.q[i] = p.r;
      PU.q[i + 1] = p.alpha * ss(0, 0.05, t) * ss(1, 0.45, t);
      PU.q[i + 2] = 0.02 + 0.62 * t;
      PU.q[i + 3] = p.dark + p.s;
      PU.c[n * 2] = (p.c ? 1793 : 1537) / 2048;
      PU.c[n * 2 + 1] = 1793 / 2048;
      n++;
    }
    g.instanceCount = n;
    puffMesh.visible = n > 0;
    if (n) for (const k of ['iP', 'iQ', 'iC']) g.attributes[k].needsUpdate = true;
  };
  /* breath from the engines: thick billows from the steam engine's stack, wisps at its cylinders, a haze over the diesels */
  const breathe = (t, dt) => {
    const P = lay(t.L, t.lap),
      d = t.dir,
      h = clamp(t.i0 || 0, 0, 1);
    spot(P, t.s, p1);
    spot(P, t.s - d * 3, p2);
    const l = Math.hypot(p1.x - p2.x, p1.z - p2.z) || 1,
      fx = (p1.x - p2.x) / l,
      fz = (p1.z - p2.z) / l,
      v = t.v;
    const out = q => q && t.s > 6 && t.s < P.len - 2 && t.near < 900;
    if (t.kind === 'steam' && out(t.stack)) {
      t.pf = (t.pf || 0) + dt * 10.5;
      while (t.pf > 1) {
        t.pf--;
        const g = Math.floor(R0() * 3);
        puff(
          t.stack.x + (R0() - 0.5) * 0.2,
          t.stack.y + 0.5,
          t.stack.z + (R0() - 0.5) * 0.2,
          fx * v * 0.55 + (R0() - 0.5) * 0.8,
          4.6 + R0() * 1.8,
          fz * v * 0.55 + (R0() - 0.5) * 0.8,
          1.35 + R0() * 0.4,
          1.75 + R0() * 0.7,
          6.6 + R0() * 2.2,
          g,
          0.92
        );
      }
      t.pc = (t.pc || 0) + dt * 5;
      while (t.pc > 1) {
        t.pc--;
        const q = R0() < 0.5 ? -1 : 1,
          rx = t.pipeR[0] / Math.hypot(...t.pipeR),
          rz = t.pipeR[1] / Math.hypot(...t.pipeR);
        puff(
          t.pipe.x + rx * q * 1.3,
          t.pipe.y,
          t.pipe.z + rz * q * 1.3,
          fx * v * 0.8 + rx * q * 2.4,
          0.5,
          fz * v * 0.8 + rz * q * 2.4,
          0.6,
          1.5,
          1.5 + R0() * 0.7,
          0,
          0.5
        );
      }
      if (t.hoot > 0) {
        t.hoot -= dt;
        t.ph = (t.ph || 0) + dt * 16;
        while (t.ph > 1) {
          t.ph--;
          puff(t.whistle.x, t.whistle.y, t.whistle.z, fx * v * 0.8, 5.5, fz * v * 0.8, 0.4, 1.6, 1.3, 0, 0.8);
        }
      }
    } else if (t.kind !== 'steam' && t.vents)
      for (const i in t.vents) {
        const q = t.vents[i],
          c = t.cars[i];
        if (c && c.x !== undefined && out(q) && R0() < dt * 6)
          puff(q.x, q.y + 0.1, q.z, fx * v * 0.6, 3.4, fz * v * 0.6, 0.9, 1.5, 1.8 + R0(), 7, 0.16);
      }
  };

  /* ---------- when they come ---------- */
  /* a hand of cards decides: with you, towards you, or none this time. The first one always keeps you company */
  let deck = [],
    drawn = 0;
  const next = () => {
    if (drawn === 0) {
      drawn++;
      return 1;
    }
    if (drawn === 1) {
      drawn++;
      return -1;
    }
    if (!deck.length) {
      deck = [1, 1, 1, -1, -1, 0];
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(R0() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
    }
    return deck.pop();
  };
  const send = (L, lap, dir, s, kind) => {
    const K = KIND[(kind = kind || any(L.kinds))],
      t = new Train(kind, L, lap, dir, s, K.v);
    trains.list.push(t);
    return t;
  };
  RT.sendTrain = (dir = 1, lead, kind) => {
    const L =
      trains.L ||
      LINES.find(q => {
        const D = nearest((q.d0 + q.d1) / 2, RT.car.d);
        return Math.abs(D - RT.car.d) < (q.d1 - q.d0) / 2 + 400;
      });
    if (!L || !ready) return null;
    const D = nearest((L.d0 + L.d1) / 2, RT.car.d),
      lap = D - (L.d0 + L.d1) / 2,
      P = lay(L, lap),
      at = along(P, L, RT.car.d - lap);
    return send(L, lap, dir, dir > 0 ? at + lead : lead === undefined ? P.len : at + lead, kind);
  };
  RT.clearTrains = () => {
    trains.list.length = 0;
    trains.plan = null;
    live.length = 0;
    trains.L = null;
  };
  let was = null,
    wait = 0,
    fresh = true;
  const schedule = (dt, c) => {
    if (was === null || Math.abs(c.d - was) > 300) {
      RT.clearTrains();
      fresh = true;
    }
    was = c.d;
    if (!trains.on) {
      if (trains.list.length) RT.clearTrains();
      return;
    }
    let L = null,
      lap = 0;
    for (const q of LINES) {
      const m = (q.d0 + q.d1) / 2,
        D = nearest(m, c.d),
        a = c.d - (D - m);
      if (a > q.d0 - 460 && a < q.d1 + 60) {
        L = q;
        lap = D - m;
        break;
      }
    }
    if (!L) {
      fresh = false;
      if (!trains.list.length) trains.L = null;
      trains.plan = null;
      return;
    }
    const here = c.d - lap,
      key = L.id + lap,
      P = lay(L, lap),
      at = along(P, L, here),
      left = L.d1 - here;
    if (trains.plan !== key) {
      trains.plan = key;
      trains.L = L;
      wait = 0;
      trains.way = RT.camState.title ? -1 : next();
      trains.kind = any(L.kinds);
      trains.first = true;
    }
    const jump = fresh;
    fresh = false;
    if (trains.list.length || (wait -= dt) > 0) return;
    const quiet = () => {
        trains.first = false;
        wait = 30 + 35 * R0();
      },
      go = (way, s, kind) => {
        send(L, lap, way, s, kind);
        quiet();
      };
    if (c.parked) {
      trains.first = false;
      wait = 40 + 40 * R0();
      const way = R0() < 0.5 ? -1 : 1;
      send(L, lap, way, way > 0 ? 4 : P.len - 4, any(L.kinds));
      return;
    }
    /* nothing may pop up in plain sight: every train comes out of a tunnel, except when you have only just arrived yourself */
    if (trains.first) {
      const K = KIND[trains.kind],
        lead = lerp(K.start[0], K.start[1], 0.5);
      if (!trains.way) return quiet();
      if (left < 620) return quiet();
      if (trains.way < 0) {
        if (here > L.d0 - 60) go(-1, jump ? Math.min(P.len - 2, at + 1050) : P.len - 2, trains.kind);
        return;
      }
      if (jump && here > L.d0) {
        const s = at + lead * (K.rel > 0 ? -0.5 : 0.8);
        return s > 40 && s < P.len - 700 ? go(1, s, trains.kind) : go(-1, P.len - 2, trains.kind);
      }
      if (K.rel > 0 ? here > L.d0 + 40 : here > L.d0 - (lead * 24.6) / K.v) go(1, 2, trains.kind);
      return;
    }
    if (left < 620) {
      wait = 9;
      return;
    }
    go(-1, P.len - 2, any(L.kinds));
  };
  let vCar = 24;
  const drive = (dt, c) => {
    vCar += (c.v - vCar) * (1 - Math.exp(-dt * 0.5));
    for (let i = trains.list.length - 1; i >= 0; i--) {
      const t = trains.list[i],
        P = lay(t.L, t.lap);
      t.age += dt;
      /* one that runs with you minds your speed a little, so that you keep each other company */
      let want = t.K.v;
      if (t.dir > 0) want = clamp(vCar + t.K.rel, t.K.v * 0.78, t.K.v * 1.22);
      t.v += clamp(want - t.v, -0.45 * dt, 0.45 * dt);
      t.s += t.dir * t.v * dt;
      t.roll += t.v * dt;
      const gone = t.dir > 0 ? t.tail > P.len + 16 : t.tail < -16;
      if (gone || Math.abs(c.d - t.lap - (t.L.d0 + t.L.d1) / 2) > (t.L.d1 - t.L.d0) / 2 + 1500) {
        trains.list.splice(i, 1);
        wait = Math.max(wait, 18);
      }
    }
  };
  /* signals: green while the line ahead is clear, red once a train is near or has just gone by */
  const signalLamps = (night, cam) => {
    for (const q of near)
      if (q.lamp && q.o && q.o.visible) {
        let red = 0;
        for (const t of trains.list)
          if (t.L === q.L) {
            const a = (q.s - t.s) * t.dir,
              b = (q.s - t.tail) * t.dir;
            if (a < 40 && b > -420) red = 1;
          }
        q.red = q.red === undefined ? red : q.red + (red - q.red) * 0.2;
        q.lamp.material.color.setRGB(0.25 + 0.75 * q.red, 1 - 0.85 * q.red, 0.55 - 0.45 * q.red);
        q.lamp.position.y = 6.52 - 0.64 * (1 - q.red) - 0.0;
        q.lamp.material.opacity = 0.55 + 0.45 * night;
        q.lamp.scale.setScalar(0.75 + 0.7 * night);
      }
  };
  /* what there is to hear: the closest car and the engine, as seen from the camera; and the whistle, blown once as it comes near you */
  const ears = (dt, c, cam) => {
    trains.heard = null;
    let best = null;
    for (const t of trains.list) if (t.near < 900 && (!best || t.near < best.near)) best = t;
    if (!best) return;
    const t = best,
      k = t.cars[t.nearS],
      P = lay(t.L, t.lap);
    spot(P, clamp(t.s, 0, P.len), p1);
    const cy = Math.cos(cam.rotation.y),
      sy = Math.sin(cam.rotation.y),
      side = (x, z) => {
        const dx = x - cam.position.x,
          dz = z - cam.position.z,
          l = Math.hypot(dx, dz) || 1;
        return (dx * cy - dz * sy) / l;
      },
      loco = Math.hypot(p1.x - cam.position.x, p1.z - cam.position.z),
      rush = t.wasL === undefined ? 0 : clamp((t.wasL - loco) / Math.max(dt, 0.004), -60, 60);
    t.wasL = loco;
    t.rush = (t.rush || 0) + (rush - (t.rush || 0)) * 0.15;
    trains.heard = {
      near: t.near,
      pan: k && k.x !== undefined ? side(k.x, k.z) : 0,
      loco,
      lpan: side(p1.x, p1.z),
      v: t.v,
      kind: t.kind,
      rush: t.rush,
      inside: c.view === 1
    };
    const out = t.s > 12 && t.s < P.len - 30;
    if (!t.called && out && t.age > 1.5 && loco < (t.dir > 0 ? 190 : 430)) {
      t.called = true;
      call(t, loco, side(p1.x, p1.z), t.dir > 0 ? [0.5, 0.5, 1.6] : [1.1, 1.1, 0.35, 1.9]);
    }
    if (t.reply && (t.reply -= dt) <= 0) {
      t.reply = 0;
      call(t, loco, side(p1.x, p1.z), [0.32, 0.7]);
    }
  };
  const call = (t, near, pan, lens) => {
    const l = RT.sound.whistle(t.kind, near, pan, lens);
    t.hoot = l || lens.reduce((a, b) => a + b + 0.24, 0);
  };
  /* sound your horn at a train and it answers */
  RT.hail = () => {
    for (const t of trains.list) if (t.near < 420 && !t.reply) t.reply = 0.9;
  };
  RT.stepTrains = (dt, c, cam, night) => {
    if (!ready) return;
    schedule(dt, c);
    drive(dt, c);
    pose(cam, night);
    for (const t of trains.list) breathe(t, dt);
    if (live.length || (puffMesh && puffMesh.visible)) stepPuffs(dt, cam);
    signalLamps(night, cam);
    ears(dt, c, cam);
  };

  RT.updateRails = (here, all) => {
    const more = RT.updateTrack(here, all);
    dressNear(here);
    return more;
  };
  RT.makeTrains = sc => {
    scene = sc;
    scene.add(root);
    layThings();
  };
  RT.trainRoot = root;
  RT.rails = { root, lay, spot, along, pieces, near };
})();
