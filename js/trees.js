'use strict';
/* trees.js: every tree, shrub, tuft of grass and flower. They are grown leaf by leaf beforehand and painted into one picture (tex/trees*.webp).
   Trees near the camera are real models from models/trees.json; past about 90 m each one is a flat picture that turns to face you and is lit from the same side. */
(() => {
  const { T, clamp, TAU } = RT;
  const KINDS = [
      'aspen0',
      'aspen1',
      'aspen2',
      'aspen3',
      'spruce0',
      'spruce1',
      'spruce2',
      'pine0',
      'pine1',
      'snag',
      'cotton0',
      'cotton1',
      'juniper0',
      'juniper1',
      'palo0',
      'palo1',
      'sage0',
      'sage1',
      'brush'
    ],
    CAP = 5600;
  const FAR = {
    lo: 72,
    hi: 88
  }; /* between these distances the picture fades in over the model, then the model fades out */
  const F = (RT.forest = { ready: false, KINDS, FAR, near: {}, uLod: { value: new T.Vector2(FAR.lo, FAR.hi) } });
  const uTree = { value: null },
    uTreeN = { value: null },
    uLod = F.uLod,
    uCell = { value: KINDS.map(() => new T.Vector4()) },
    uBox = { value: KINDS.map(() => new T.Vector4()) };

  /* ---------- light on leaves ---------- */
  /* edges stay soft with many samples per pixel, and leaves do not thin out as they get small */
  const CUT =
    'float mip=max(0.,.5*log2(max(dot(dFdx(UV),dFdx(UV)),dot(dFdy(UV),dFdy(UV)))*4194304.)); float al=A*(1.+mip*MIPK); diffuseColor.a=clamp((al-.42)/max(fwidth(al),.02)+.5,0.,1.);';
  const cut = (a, uv, k) =>
    CUT.replace(/UV/g, uv)
      .replace('A*', a + '*')
      .replace('MIPK', k);
  /* half-faded trees are half see-through: part of each pixel, with a little grain to cover the steps between */
  const FADE =
    'if(fo<.99&&diffuseColor.a>.01) diffuseColor.a=clamp(diffuseColor.a*fo+(texture2D(uNoise,gl_FragCoord.xy/256.).a-.5)*.30,0.,1.);';
  const GLOWK = 'float bk=pow(max(dot(normalize(vFogW),uSun),0.),3.); outgoingLight+=diffuseColor.rgb*uGlow*bk*GK;';
  const soft = m => {
    m.alphaToCoverage = true;
    m.blending = T.CustomBlending;
    m.blendSrc = T.OneFactor;
    m.blendDst = T.ZeroFactor;
    m.blendSrcAlpha = T.OneFactor;
    m.blendDstAlpha = T.ZeroFactor;
    return m;
  };
  const SWAY =
    'float ph=O.x*.21+O.z*.13; float sq=transformed.y*transformed.y; float sw=(sin(uTime*1.15+ph)*.016+sin(uTime*2.7+ph*2.1+position.x*9.)*.006)*sq;';
  const make = () => {
    F.nearMat = soft(
      RT.lit('treenear', {
        ro: 0.5 /* leaves have a waxy skin */,
        sp: 0.85,
        map: uTree.value,
        alphaTest: 0.02,
        side: T.DoubleSide,
        uniforms: { uLod },
        vpars: 'attribute float aA; varying float vA,vDs; uniform float uTime;',
        vmain: `vA=aA; { vec3 O=instanceMatrix[3].xyz; vDs=distance((modelMatrix*vec4(O,1.)).xz,cameraPosition.xz); ${SWAY} transformed.x+=sw; transformed.z+=sw*.6; }`,
        fpars: 'varying float vA,vDs; uniform vec2 uLod;',
        fcolor: `{ float fo=1.-smoothstep(.48,1.,(vDs-uLod.x)/(uLod.y-uLod.x)); if(fo<.01) discard; ${cut('diffuseColor.a', 'vMapUv', '.16')} ${FADE} }`,
        fnormal: 'normal=normalize(normal*faceDirection+(viewMatrix*vec4(0.,.22,0.,0.)).xyz);',
        flight: 'reflectedLight.indirectDiffuse*=vA; reflectedLight.directDiffuse*=.40+.60*vA; gSh*=vA*vA; gAo=vA*.8;',
        fend: '{ ' + GLOWK.replace('GK', '(1.1*vA)') + ' }'
      })
    );
    F.farMat = soft(
      RT.lit('treefar', {
        ro: 0.7,
        sp: 0.6,
        vc: false,
        alphaTest: 0.02,
        side: T.DoubleSide,
        uniforms: { uTree, uTreeN, uCell, uBox, uLod },
        vpars:
          'attribute vec4 iP; attribute vec4 iC; attribute vec4 iH; varying vec2 vT,vLt; varying vec3 vTint,vRt; varying float vDs,vH; uniform float uHour,uSunUp; uniform vec4 uCell[19],uBox[19]; uniform vec2 uLod; uniform float uTime;',
        vmain: `{ int k=int(iC.w*255.+.5); vec4 cl=uCell[k],bx=uBox[k]; vec3 wb=(modelMatrix*vec4(iP.xyz,1.)).xyz; vec2 dv=wb.xz-cameraPosition.xz; float ds=length(dv); dv/=max(ds,.01); vec3 rt=vec3(-dv.y,0.,dv.x); float fl=fract(iP.x*7.31+iP.z*3.17)<.5?-1.:1.; float w=.86+.28*fract(iP.x*3.7+iP.z*9.1);
      float px=(position.x*.5+.5),py=position.y; vec3 O=iP.xyz; transformed=vec3(0.,mix(bx.z,bx.w,py),0.); ${SWAY} transformed=O+rt*(mix(bx.x,bx.y,px)*w*fl+sw)*iP.w+vec3(0.,transformed.y*iP.w,0.); if(ds<uLod.x-4.) transformed=O; vT=cl.xy+vec2(px,1.-py)*cl.zw; vTint=iC.rgb*1.6; vRt=rt*fl; vDs=ds; vH=py; vec2 sh=iH.xz*16.+5.; vLt=vec2(iH.y>0.?mix(1.,smoothstep(sh.x-.11,sh.x+.11,uHour)*(1.-smoothstep(sh.y-.11,sh.y+.11,uHour)),uSunUp):1.,iH.y>0.?iH.y:1.); }`,
        fpars:
          'varying vec2 vT,vLt; varying vec3 vTint,vRt; varying float vDs,vH; uniform sampler2D uTree,uTreeN; uniform vec2 uLod;',
        fcolor: `{ float fo=smoothstep(0.,.52,(vDs-uLod.x)/(uLod.y-uLod.x)); if(fo<.01) discard; vec4 tx=texture2D(uTree,vT); diffuseColor.rgb=tx.rgb*vTint*mix(.62,1.04,smoothstep(0.,.6,vH)); ${cut('tx.a', 'vT', '.20')} ${FADE} }`,
        fnormal:
          '{ vec3 nt=texture2D(uTreeN,vT).xyz*2.-1.; vec3 fw=normalize(vec3(vFogW.x,0.,vFogW.z)); vec3 wn=normalize(vRt*nt.x+vec3(0.,1.,0.)*(nt.y+.16)-fw*nt.z); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }',
        flight:
          'reflectedLight.directDiffuse*=vLt.x; gSh*=vLt.x*.6; gAo=vLt.y*.7; reflectedLight.indirectDiffuse*=.40+.60*vLt.y;',
        fend: '{ ' + GLOWK.replace('GK', '(.95*vLt.x)') + ' }'
      })
    );
    F.tuftMat = soft(
      RT.lit('tuft', {
        ro: 0.55,
        sp: 0.6,
        map: uTree.value,
        vc: false,
        alphaTest: 0.02,
        side: T.DoubleSide,
        vpars: 'uniform float uTime; varying float vDs,vY;',
        vmain:
          'vY=position.y; { vec3 O=instanceMatrix[3].xyz; vDs=distance((modelMatrix*vec4(O,1.)).xz,cameraPosition.xz); float ph=O.x*.31+O.z*.23; float sw=(sin(uTime*1.6+ph)*.07+sin(uTime*3.7+ph*2.3)*.03)*position.y*position.y; transformed.x+=sw; transformed.z+=sw*.5; transformed*=1.-smoothstep(120.,165.,vDs); }',
        fpars: 'varying float vDs,vY;',
        fcolor: `{ ${cut('diffuseColor.a', 'vMapUv', '.22')} diffuseColor.rgb*=mix(.78,1.08,vY); gAo=clamp(vY,0.,1.); }`,
        fnormal: 'normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);',
        fend: '{ ' + GLOWK.replace('GK', '(.9*vY)') + ' }'
      })
    );
  };

  /* ---------- loading ---------- */
  const bytes = s => {
    const b = atob(s),
      o = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
    return o;
  };
  RT.readTrees = H => {
    const D = bytes(H.data),
      B = D.buffer;
    F.cells = H.cells;
    KINDS.forEach((k, i) => {
      const c = H.cells[k],
        p = 1.5;
      uCell.value[i].set((c[0] + p) / 2048, (c[1] + p) / 2048, (c[2] - 2 * p) / 2048, (c[3] - 2 * p) / 2048);
      uBox.value[i].set(c[4], c[5], c[6], c[7]);
    });
    for (const [k, g] of Object.entries(H.groups)) {
      const n = g.v,
        o = g.o,
        q = new Uint16Array(B, o[0], n * 3),
        u = new Uint16Array(B, o[1], n * 2),
        e = D.subarray(o[2]),
        a = D.subarray(o[3]),
        c = D.subarray(o[4]),
        P = new Float32Array(n * 3),
        N = new Float32Array(n * 3),
        W = new Float32Array(n * 2),
        A = new Float32Array(n),
        C = new Float32Array(n * 3),
        s = g.s / 65535;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < 3; j++) {
          P[i * 3 + j] = g.lo[j] + q[j * n + i] * s;
          C[i * 3 + j] = (c[j * n + i] / 255) * 2.5;
        }
        W[i * 2] = u[i] / 65535;
        W[i * 2 + 1] = u[n + i] / 65535;
        let x = (e[i] - 128) / 127,
          y = (e[n + i] - 128) / 127;
        const z = 1 - Math.abs(x) - Math.abs(y);
        if (z < 0) {
          const t = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1);
          y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1);
          x = t;
        }
        const l = Math.hypot(x, y, z) || 1;
        N[i * 3] = x / l;
        N[i * 3 + 1] = y / l;
        N[i * 3 + 2] = z / l;
        A[i] = a[i] / 255;
      }
      const G = new T.BufferGeometry();
      G.setAttribute('position', new T.BufferAttribute(P, 3));
      G.setAttribute('normal', new T.BufferAttribute(N, 3));
      G.setAttribute('uv', new T.BufferAttribute(W, 2));
      G.setAttribute('color', new T.BufferAttribute(C, 3));
      G.setAttribute('aA', new T.BufferAttribute(A, 1));
      G.setIndex(new T.BufferAttribute(new Uint16Array(B.slice(o[5], o[5] + g.i * 2)), 1));
      F.near[k] = { geo: G };
    }
  };
  RT.loadTrees = async () => {
    const [H, a, l, n] = await Promise.all([
      fetch('models/trees.json').then(r => {
        if (!r.ok) throw new Error('Could not load the trees');
        return r.json();
      }),
      RT.image('tex/trees.webp'),
      RT.image('tex/treesa.webp'),
      RT.image('tex/treesn.webp')
    ]);
    RT.readTrees(H);
    const t = (uTree.value = RT.withAlpha(a, l));
    t.colorSpace = T.SRGBColorSpace;
    const m = (uTreeN.value = new T.Texture(n));
    m.flipY = false;
    for (const q of [t, m]) {
      q.generateMipmaps = true;
      q.minFilter = T.LinearMipmapLinearFilter;
      q.magFilter = T.LinearFilter;
      q.anisotropy = 2;
      q.needsUpdate = true;
    }
    make();
    F.ready = true;
  };

  /* ---------- the pictures: one list for each piece of ground ---------- */
  const quad = () => {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  };
  const pool = [];
  const list = c => {
    let o = c.wood;
    if (!o) {
      o =
        pool.pop() ||
        (() => {
          const g = quad(),
            p = new T.InstancedBufferAttribute(new Float32Array(CAP * 4), 4),
            q = new T.InstancedBufferAttribute(new Uint8Array(CAP * 4), 4, true),
            hh = new T.InstancedBufferAttribute(new Uint8Array(CAP * 4), 4, true);
          p.setUsage(T.DynamicDrawUsage);
          q.setUsage(T.DynamicDrawUsage);
          hh.setUsage(T.DynamicDrawUsage);
          g.setAttribute('iP', p);
          g.setAttribute('iC', q);
          g.setAttribute('iH', hh);
          const m = new T.Mesh(g, F.farMat || undefined);
          m.matrixAutoUpdate = false;
          m.receiveShadow = false;
          return { g, p, q, hh, m, n: 0 };
        })();
      o.n = 0;
      o.keep = 1e9;
      c.wood = o;
    }
    return o;
  };
  /* kind is a number in KINDS; place is in the ground piece's own space; tint 1,1,1 leaves the colours alone */
  F.add = (c, kind, x, y, z, h, r = 1, g = 1, b = 1, sh = null) => {
    const o = list(c),
      i = o.n * 4;
    if (o.n >= CAP) return;
    o.n++;
    o.p.array[i] = x;
    o.p.array[i + 1] = y;
    o.p.array[i + 2] = z;
    o.p.array[i + 3] = h;
    o.q.array[i] = clamp(r / 1.6) * 255;
    o.q.array[i + 1] = clamp(g / 1.6) * 255;
    o.q.array[i + 2] = clamp(b / 1.6) * 255;
    o.q.array[i + 3] = kind;
    const H = o.hh.array;
    H[i] = sh ? sh[0] : 0;
    H[i + 1] = sh ? Math.max(1, sh[1]) : 0;
    H[i + 2] = sh ? sh[2] : 0;
  };
  /* trees added after this may be left out when the piece is far away: by then the ground itself shows whole hillsides of them */
  F.rest = c => {
    list(c).keep = list(c).n;
  };
  F.thin = (c, k) => {
    const o = c.wood;
    if (o && o.n) o.g.instanceCount = Math.min(o.n, Math.round(Math.min(o.keep, o.n) + Math.max(0, o.n - o.keep) * k));
  };
  F.finish = (c, sphere) => {
    const o = c.wood;
    if (!o || !o.n) return;
    o.g.instanceCount = o.n;
    o.p.needsUpdate = o.q.needsUpdate = o.hh.needsUpdate = true;
    o.g.boundingSphere = sphere;
    if (F.farMat) o.m.material = F.farMat;
    o.m.visible = true;
    c.group.add(o.m);
  };
  F.drop = c => {
    const o = c.wood;
    if (o) {
      c.group.remove(o.m);
      o.n = 0;
      pool.push(o);
      c.wood = null;
    }
  };

  /* ---------- the models: whichever trees are closest to the camera right now ---------- */
  const ROOM = { aspen: 34, spruce: 34, pine: 26, snag: 10, cotton: 20, juniper: 22, palo: 20, sage: 90, brush: 40 },
    NEARK = { sage: 40, brush: 40, juniper: 62 };
  let tick = 0,
    at = new T.Vector3(1e9, 0, 0);
  const M = new T.Matrix4(),
    group = new T.Group();
  group.matrixAutoUpdate = false;
  F.start = scene => {
    scene.add(group);
    for (const k of KINDS) {
      const n = F.near[k],
        cap = ROOM[k.replace(/\d/, '')],
        m = (n.mesh = RT.unseen(new T.InstancedMesh(n.geo, F.nearMat, cap)));
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      m.instanceColor.setUsage(T.DynamicDrawUsage);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      n.cap = cap;
      group.add(m);
    }
  };
  const best = KINDS.map(() => []);
  F.update = (cam, force) => {
    if (!F.ready || !group.parent) return;
    const P = cam.position;
    if (!force && P.distanceToSquared(at) < 5) return;
    at.copy(P);
    const R = FAR.hi + 3,
      R2 = R * R,
      ox = Math.round(P.x),
      oz = Math.round(P.z);
    for (const b of best) b.length = 0;
    for (const c of RT.world.chunks.values()) {
      const o = c.wood;
      if (!o || !o.n) continue;
      const gx = c.group.position.x,
        gz = c.group.position.z,
        z0 = gz - RT.CL - R,
        z1 = gz + R;
      if (P.z < z0 || P.z > z1) continue;
      const A = o.p.array,
        C = o.q.array;
      for (let i = 0, j = 0; i < o.n; i++, j += 4) {
        const dx = A[j] + gx - P.x,
          dz = A[j + 2] + gz - P.z,
          d = dx * dx + dz * dz;
        if (d < R2) best[C[j + 3]].push(d, o, j, gx, gz);
      }
    }
    KINDS.forEach((k, ki) => {
      const n = F.near[k],
        b = best[ki],
        m = n.mesh;
      let q = 0;
      const cnt = b.length / 5;
      let lim = R2;
      if (cnt > n.cap) {
        const s = [];
        for (let i = 0; i < b.length; i += 5) s.push(b[i]);
        s.sort((x, y) => x - y);
        lim = s[n.cap - 1];
      }
      for (let i = 0; i < b.length && q < n.cap; i += 5) {
        if (b[i] > lim) continue;
        const o = b[i + 1],
          j = b[i + 2],
          A = o.p.array,
          C = o.q.array,
          x = A[j],
          z = A[j + 2],
          h = A[j + 3],
          f = Math.abs(Math.sin(x * 12.98 + z * 78.23) * 43758.5) % 1,
          a = f * TAU,
          w = h * (0.86 + 0.28 * ((f * 37.7) % 1)),
          cs = Math.cos(a) * w,
          sn = Math.sin(a) * w,
          E = m.instanceMatrix.array,
          e = q * 16;
        E[e] = cs;
        E[e + 1] = 0;
        E[e + 2] = -sn;
        E[e + 3] = 0;
        E[e + 4] = 0;
        E[e + 5] = h;
        E[e + 6] = 0;
        E[e + 7] = 0;
        E[e + 8] = sn;
        E[e + 9] = 0;
        E[e + 10] = cs;
        E[e + 11] = 0;
        E[e + 12] = x + b[i + 3] - ox;
        E[e + 13] = A[j + 1];
        E[e + 14] = z + b[i + 4] - oz;
        E[e + 15] = 1;
        const I = m.instanceColor.array;
        I[q * 3] = (C[j] / 255) * 1.6;
        I[q * 3 + 1] = (C[j + 1] / 255) * 1.6;
        I[q * 3 + 2] = (C[j + 2] / 255) * 1.6;
        q++;
      }
      m.count = q;
      m.visible = q > 0;
      m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    });
    group.position.set(ox, 0, oz);
    group.updateMatrix();
    group.updateMatrixWorld(true);
  };

  /* ---------- grass and flowers: small patches of crossed pictures ---------- */
  /* n tufts spread over a patch; wide and tall are how big each one is next to the patch height */
  RT.tuftGeo = (name, n = 1, spread = 0, wide = 1, tall = 1, fan = 3) => {
    const c = F.cells[name],
      p = 3,
      x = (c[0] + p) / 2048,
      y = (c[1] + p) / 2048,
      w = (c[2] - 2 * p) / 2048,
      h = (c[3] - 2 * p) / 2048,
      P = [],
      N = [],
      W = [],
      I = [],
      r = RT.rng(name.charCodeAt(0) * 7 + n);
    for (let t = 0; t < n; t++) {
      const a0 = r() * 6.28,
        q = t ? spread * Math.sqrt(0.15 + 0.85 * r()) : 0,
        ox = Math.cos(a0) * q,
        oz = Math.sin(a0) * q,
        s = t ? 0.62 + 0.45 * r() : 1,
        tw = r() * 3;
      for (let k = 0; k < fan; k++) {
        const a = (k * Math.PI) / fan + tw,
          cs = Math.cos(a) * 0.5 * wide * s,
          sn = Math.sin(a) * 0.5 * wide * s,
          b = P.length / 3,
          H = tall * s;
        P.push(ox - cs, 0, oz - sn, ox + cs, 0, oz + sn, ox + cs, H, oz + sn, ox - cs, H, oz - sn);
        for (let i = 0; i < 4; i++) N.push(0, 1, 0);
        W.push(x, y + h, x + w, y + h, x + w, y, x, y);
        I.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(W, 2));
    g.setIndex(I);
    g.computeBoundingSphere();
    return g;
  };
})();
