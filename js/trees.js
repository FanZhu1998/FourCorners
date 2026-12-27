'use strict';
/* trees.js: every tree, shrub, tuft of grass and flower. They are grown leaf by leaf beforehand and painted into one picture (tex/trees*.webp).
   Trees near the camera are real models from models/trees.json; farther off each one is a flat picture that turns to face you and is lit from the same side.
   Nothing here ever switches on: every tree knows how far off it stops mattering, and grows from nothing as you come nearer than that. */
(() => {
  const { T, U, clamp, TAU } = RT;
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
    NK = KINDS.length;
  /* how close a tree of each kind must be to be a real model, in metres, and how many of them there may be at once.
     Where more than that stand close together, the circle for that kind shrinks until they fit, so there is never a gap */
  const NEAR = {
    aspen: [58, 34],
    spruce: [58, 34],
    pine: [58, 26],
    snag: [58, 10],
    cotton: [52, 20],
    juniper: [40, 22],
    palo: [42, 20],
    sage: [26, 70],
    brush: [28, 40]
  };
  /* how far off a tree still shows, kept in one byte: 60 m to 3250 m in even steps of size */
  const G0 = 60,
    GL = Math.log(3250 / G0),
    lasts = m => Math.round(255 * clamp(Math.log(Math.max(m, G0) / G0) / GL)),
    until = b => G0 * Math.exp((b / 255) * GL);
  RT.GRASS = 1500; /* patches of one kind of grass on a piece of ground, at most */
  const F = (RT.forest = {
    ready: false,
    KINDS,
    near: {},
    uR: { value: new Float32Array(NK) } /* the circle for each kind right now */,
    uK: { value: 1 } /* 0 in mirrors, which make do with the pictures */,
    uZ: { value: 1 } /* RT.wedge.lens: below 1 when the camera is zoomed in, and then things show from farther off */,
    uLawn: { value: new T.Vector2(100, 150) } /* where grass starts to go, and where the last of it is gone */
  });
  const uTree = { value: null },
    uTreeN = { value: null },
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
  /* wo is the place on the map: every tree keeps its own beat, however its list is put together */
  const SWAY =
    'float ph=wo.x*.21+wo.y*.13; float sq=transformed.y*transformed.y; float sw=(sin(uTime*1.15+ph)*.016+sin(uTime*2.7+ph*2.1+position.x*9.)*.006)*sq;';
  const make = () => {
    F.nearMat = soft(
      RT.lit('treenear', {
        ro: 0.5 /* leaves have a waxy skin */,
        sp: 0.85,
        map: uTree.value,
        alphaTest: 0.02,
        side: T.DoubleSide,
        uniforms: { uTrR: F.uR, uFrom: { value: RT.light.dir } },
        vpars: `attribute float aA,iK; varying float vA,vF,vB; uniform float uTime,uTrR[${NK}]; uniform vec3 uFrom;`,
        /* the outer half of the circle belongs to plainer models. iK is the kind, plus 32 for those, plus 64 for a kind that has none */
        vmain: `vA=aA; { /* the side of the crown away from the sun lies in the shade of the rest */ vec3 w=mat3(instanceMatrix)*position; float hh=length(instanceMatrix[1].xyz); vB=smoothstep(-.17,.15,dot(vec3(w.x,w.y-.62*hh,w.z),uFrom)/hh); } { vec2 wo=(modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xz; float ds=distance(wo,cameraPosition.xz),q=floor(iK/32.+.01),nr=uTrR[int(iK-q*32.+.5)]; vF=q>1.5?1.-smoothstep(.90,1.,ds/nr):q>.5?smoothstep(.40,.45,ds/nr)*(1.-smoothstep(.90,1.,ds/nr)):1.-smoothstep(.45,.50,ds/nr); ${SWAY} transformed.x+=sw; transformed.z+=sw*.6; }`,
        fpars: 'varying float vA,vF,vB;',
        fcolor: `{ float fo=vF; if(fo<.01) discard; ${cut('diffuseColor.a', 'vMapUv', '.16')} ${FADE} }`,
        fnormal: 'normal=normalize(normal*faceDirection+(viewMatrix*vec4(0.,.22,0.,0.)).xyz);',
        flight:
          'reflectedLight.indirectDiffuse*=vA; reflectedLight.directDiffuse*=(.40+.60*vA)*(.28+.72*vB); gSh*=vA*vA*vB; gAo=vA*.8;',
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
        uniforms: { uTree, uTreeN, uCell, uBox, uTrR: F.uR, uTrK: F.uK, uTrZ: F.uZ },
        vpars: `attribute vec4 iP; attribute vec4 iC; attribute vec4 iH; varying vec2 vT,vLt; varying vec3 vTint,vRt; varying float vF,vH; uniform float uHour,uSunUp; uniform vec4 uCell[${NK}],uBox[${NK}]; uniform float uTrR[${NK}],uTrK,uTrZ; uniform float uTime;`,
        vmain: `{ int k=int(iC.w*255.+.5); vec4 cl=uCell[k],bx=uBox[k]; vec2 wo=(modelMatrix*vec4(iP.xyz,1.)).xz,dv=wo-cameraPosition.xz; float ds=length(dv); dv/=max(ds,.01); vec3 rt=vec3(-dv.y,0.,dv.x); float fl=fract(iP.x*7.31+iP.z*3.17)<.5?-1.:1.; float w=.86+.28*fract(iP.x*3.7+iP.z*9.1);
      /* models take over inside the circle for this kind; far off the trees that are left stand in for their neighbours, and each shrinks away before it stops */
      float nr=uTrR[k]*uTrK, far=ds*uTrZ, gone=${G0}.*exp(iH.w*${GL.toFixed(4)}), gr=1.-smoothstep(.82*gone,gone,far); vF=nr<1.?1.:smoothstep(.80,.90,ds/nr); w*=1.+.35*smoothstep(380.,1300.,far); if(vF<.01) gr=0.;
      float px=(position.x*.5+.5),py=position.y; vec3 O=iP.xyz; transformed=vec3(0.,mix(bx.z,bx.w,py),0.); ${SWAY} transformed=O+(rt*(mix(bx.x,bx.y,px)*w*fl+sw)+vec3(0.,transformed.y,0.))*iP.w*gr; vT=cl.xy+vec2(px,1.-py)*cl.zw; vTint=iC.rgb*1.6; vRt=rt*fl; vH=py; vec2 sh=iH.xz*16.+5.; vLt=vec2(iH.y>0.?mix(1.,smoothstep(sh.x-.11,sh.x+.11,uHour)*(1.-smoothstep(sh.y-.11,sh.y+.11,uHour)),uSunUp):1.,iH.y>0.?iH.y:1.); }`,
        fpars: 'varying vec2 vT,vLt; varying vec3 vTint,vRt; varying float vF,vH; uniform sampler2D uTree,uTreeN;',
        fcolor: `{ float fo=vF; if(fo<.01) discard; vec4 tx=texture2D(uTree,vT); diffuseColor.rgb=tx.rgb*vTint*mix(.62,1.04,smoothstep(0.,.6,vH)); ${cut('tx.a', 'vT', '.20')} ${FADE} }`,
        fnormal:
          '{ vec3 nt=texture2D(uTreeN,vT).xyz*2.-1.; vec3 fw=normalize(vec3(vFogW.x,0.,vFogW.z)); vec3 wn=normalize(vRt*nt.x+vec3(0.,1.,0.)*(nt.y+.16)-fw*nt.z); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }',
        flight:
          'reflectedLight.directDiffuse*=vLt.x; gSh*=vLt.x*.6; gAo=vLt.y*.7; reflectedLight.indirectDiffuse*=.40+.60*vLt.y;',
        fend: '{ ' + GLOWK.replace('GK', '(.95*vLt.x)') + ' }'
      })
    );
    /* the shadow of a tree is that of its picture, held up square to the sun just behind the crown, so that no tree darkens itself */
    F.cardMat = new T.ShaderMaterial({
      uniforms: Object.assign({ uTree, uCell, uBox, uFrom: { value: RT.light.dir } }, U),
      vertexShader: `attribute vec4 iP,iC,iH; uniform vec4 uCell[${NK}],uBox[${NK}]; uniform vec3 uFrom; uniform float uTime; varying vec2 vT;
  void main(){ int k=int(iC.w*255.+.5); vec4 cl=uCell[k],bx=uBox[k]; vec2 l=normalize(uFrom.xz+vec2(1e-5)),wo=(modelMatrix*vec4(iP.xyz,1.)).xz; vec3 O=iP.xyz,transformed=vec3(0.,mix(bx.z,bx.w,position.y),0.); ${SWAY}
    float px=position.x*.5+.5,w=.86+.28*fract(iP.x*3.7+iP.z*9.1),lean=asin(clamp(uFrom.y,0.,1.))*.17,y=transformed.y;
    vec3 p=vec3(-l.y,0.,l.x)*(mix(bx.x,bx.y,px)*w+sw)+vec3(0.,y*cos(lean),0.)-vec3(l.x,0.,l.y)*(y*sin(lean)+(bx.y-bx.x)*.30*smoothstep(.05,.4,y));
    vT=cl.xy+vec2(px,1.-position.y)*cl.zw; gl_Position=projectionMatrix*modelViewMatrix*vec4(O+p*iP.w,1.); }`,
      fragmentShader: 'uniform sampler2D uTree; varying vec2 vT; void main(){ if(texture2D(uTree,vT).a<.45) discard; }',
      side: T.DoubleSide,
      colorWrite: false
    });
    F.tuftMat = soft(
      RT.lit('tuft', {
        ro: 0.55,
        sp: 0.6,
        map: uTree.value,
        vc: false,
        alphaTest: 0.02,
        side: T.DoubleSide,
        uniforms: { uLawn: F.uLawn },
        vpars: 'attribute float aF; uniform float uTime; uniform vec2 uLawn; varying float vY;',
        /* the farther off, the fewer patches of each list are left. Those stand a little wider, one leaf in three folds away, and at the edge of the lawn all of them sink into the ground */
        vmain: `vY=position.y; { vec3 O=instanceMatrix[3].xyz; float ds=distance((modelMatrix*vec4(O,1.)).xz,cameraPosition.xz); float ph=O.x*.31+O.z*.23; float sw=(sin(uTime*1.6+ph)*.07+sin(uTime*3.7+ph*2.3)*.03)*position.y*position.y; transformed.x+=sw; transformed.z+=sw*.5;
      float room=${RT.GRASS}.*pow(min(1.,45./max(ds,1.)),1.4); transformed*=(1.-smoothstep(.8,1.2,float(gl_InstanceID)/room))*(1.-smoothstep(uLawn.x,uLawn.y,ds))*(1.+.4*smoothstep(45.,120.,ds))*(1.-aF*smoothstep(34.,52.,ds)); }`,
        fpars: 'varying float vY;',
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
      F.near[k] = { geo: G, plain: plainer(G) };
    }
  };
  /* The same tree with about a third of the triangles, for past thirty metres. A model is a trunk, then limbs (three-sided tubes of 12 triangles) and sprays of leaves (2 triangles),
     one after the other. Of a limb one side is enough, and of many sprays every other one, if those are larger */
  const plainer = G => {
    const ix = G.index.array,
      P = G.attributes.position.array,
      parts = [];
    let top = -1;
    for (let i = 0; i < ix.length; i += 3) {
      if (Math.min(ix[i], ix[i + 1], ix[i + 2]) > top) parts.push([i, 0]);
      parts[parts.length - 1][1]++;
      top = Math.max(top, ix[i], ix[i + 1], ix[i + 2]);
    }
    if (ix.length < 1300) return null;
    const half = parts.filter(q => q[1] === 2).length > 150,
      I = [],
      from = [],
      at = [],
      put = (i, big) => {
        const v = [...new Set(ix.subarray(i, i + 6))],
          m = [0, 1, 2].map(e => v.reduce((s, q) => s + P[q * 3 + e], 0) / v.length);
        for (let e = 0; e < 6; e++) I.push(from.length + v.indexOf(ix[i + e]));
        for (const q of v) {
          from.push(q);
          for (let e = 0; e < 3; e++) at.push(m[e] + (P[q * 3 + e] - m[e]) * big);
        }
      };
    let n = 0;
    for (const [i, t] of parts)
      if (t === 2) {
        if (!half || n++ % 2) put(i, half ? 1.4 : 1);
      } else if (t === 12) {
        put(i, 1);
        put(i + 18, 1);
      } else for (let k = 0; k + 1 < t; k += 2) put(i + k * 3, 1);
    const o = new T.BufferGeometry();
    for (const k in G.attributes) {
      const a = G.attributes[k],
        z = a.itemSize,
        A = new Float32Array(from.length * z);
      from.forEach((q, i) => A.set(a.array.subarray(q * z, q * z + z), i * z));
      if (k === 'position') A.set(at);
      o.setAttribute(k, new T.BufferAttribute(A, z));
    }
    o.setIndex(new T.BufferAttribute(new Uint16Array(I), 1));
    return o;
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

  /* ---------- the pictures: a few lists for each piece of ground ---------- */
  const quad = () => {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  };
  const pools = {};
  const take = n => {
    let cap = 128;
    while (cap < n) cap *= 2;
    const p = pools[cap] || (pools[cap] = []);
    if (p.length) return p.pop();
    const g = quad(),
      at = (name, a, norm) => {
        const b = new T.InstancedBufferAttribute(a, 4, norm).setUsage(T.DynamicDrawUsage);
        g.setAttribute(name, b);
        return b;
      },
      o = {
        cap,
        n: 0,
        g,
        p: at('iP', new Float32Array(cap * 4)),
        q: at('iC', new Uint8Array(cap * 4), true),
        h: at('iH', new Uint8Array(cap * 4), true)
      };
    o.m = new T.Mesh(g, F.farMat);
    o.m.matrixAutoUpdate = o.m.frustumCulled = false;
    o.m.renderOrder = -2;
    o.m.receiveShadow = false;
    o.sh = RT.casts(o.m, { mat: F.cardMat, on: () => o.n > 0 && o.far < 130 });
    return o;
  };
  /* trees are first noted down here, then sorted into the lists once a piece of ground has all of them */
  const NOTE = 8000,
    S = {
      n: 0,
      keep: 1e9,
      P: new Float32Array(NOTE * 4),
      C: new Uint8Array(NOTE * 4),
      H: new Uint8Array(NOTE * 4),
      to: new Uint16Array(NOTE)
    },
    STRIPS = 5,
    LONG = 800,
    BINS = 96,
    bins = new Uint32Array(BINS),
    slot = new Uint32Array((STRIPS + 1) * 256 + 1);
  F.begin = () => {
    S.n = 0;
    S.keep = 1e9;
  };
  /* kind is a number in KINDS; place is in the ground piece's own space; tint 1,1,1 leaves the colours alone */
  F.add = (kind, x, y, z, h, r = 1, g = 1, b = 1, sh = null) => {
    if (S.n >= NOTE) return;
    const i = S.n++ * 4,
      { P, C, H } = S;
    P[i] = x;
    P[i + 1] = y;
    P[i + 2] = z;
    P[i + 3] = h;
    C[i] = clamp(r / 1.6) * 255;
    C[i + 1] = clamp(g / 1.6) * 255;
    C[i + 2] = clamp(b / 1.6) * 255;
    C[i + 3] = kind;
    H[i] = sh ? sh[0] : 0;
    H[i + 1] = sh ? Math.max(1, sh[1]) : 0;
    H[i + 2] = sh ? sh[2] : 0;
  };
  /* trees added after this thin out with distance: by then the ground itself shows whole hillsides of them */
  F.rest = () => {
    S.keep = S.n;
  };
  let fresh = false;
  F.finish = c => {
    const { n, keep, P, C, H, to } = S;
    c.wood = [];
    if (!n) return;
    /* each lasts until it is about a pixel and a half tall, and of the woods only half is left at 620 m and one in ten at 1.9 km.
       Those that show from far off go into one list. The others, which only matter closer by, go into strips along the road with the same number of trees in each,
       so that strips outside the picture can be left out. In every list the ones that last longest come first: far away only its start is drawn */
    let lo = 1e9,
      hi = -1e9,
      few = 0;
    const long = lasts(LONG);
    for (let i = 0; i < n; i++) {
      let m = P[i * 4 + 3] * 560;
      if (i >= keep) m = Math.min(m, 380 * Math.pow((i - keep + 1) / (n - keep + 1), -0.7));
      if ((H[i * 4 + 3] = lasts(m)) >= long) continue;
      const x = P[i * 4];
      few++;
      if (x < lo) lo = x;
      if (x > hi) hi = x;
    }
    const strips = 1 + clamp(Math.ceil(few / 900), 1, STRIPS),
      k = BINS / (hi - lo + 0.01),
      bin = i => ((P[i * 4] - lo) * k) | 0,
      strip = i => (H[i * 4 + 3] >= long ? 0 : bins[bin(i)]);
    bins.fill(0);
    for (let i = 0; i < n; i++) if (H[i * 4 + 3] < long) bins[bin(i)]++;
    for (let b = 0, sum = 0; b < BINS; b++) {
      const q = bins[b];
      bins[b] = 1 + Math.min(strips - 2, Math.floor(((sum + q / 2) * (strips - 1)) / Math.max(1, few)));
      sum += q;
    }
    slot.fill(0);
    for (let i = 0; i < n; i++) slot[strip(i) * 256 + 256 - H[i * 4 + 3]]++;
    for (let i = 1; i < slot.length; i++) slot[i] += slot[i - 1];
    const from = [];
    for (let q = 0; q <= strips; q++) from.push(slot[q * 256]);
    for (let i = 0; i < n; i++) to[slot[strip(i) * 256 + 255 - H[i * 4 + 3]]++] = i;
    for (let q = 0; q < strips; q++) {
      const a = from[q],
        cnt = from[q + 1] - a;
      if (!cnt) continue;
      const o = take(cnt),
        b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
      for (let e = 0; e < cnt; e++) {
        const i = to[a + e] * 4;
        for (let j = 0; j < 4; j++) {
          o.p.array[e * 4 + j] = P[i + j];
          o.q.array[e * 4 + j] = C[i + j];
          o.h.array[e * 4 + j] = H[i + j];
        }
        for (let j = 0; j < 3; j++) {
          b[j * 2] = Math.min(b[j * 2], P[i + j]);
          b[j * 2 + 1] = Math.max(b[j * 2 + 1], P[i + j] + (j === 1 ? P[i + 3] : 0));
        }
      }
      for (const t of [o.p, o.q, o.h]) {
        t.clearUpdateRanges();
        t.addUpdateRange(0, cnt * 4);
        t.needsUpdate = true;
      }
      o.n = cnt;
      o.b = b;
      o.g.instanceCount = 0;
      for (const k of [0, 4]) {
        b[k] -= 5;
        b[k + 1] += 5;
      }
      c.wood.push(o);
      c.group.add(o.m);
    }
    fresh = true;
  };
  F.drop = c => {
    for (const o of c.wood || []) {
      c.group.remove(o.m);
      o.n = 0;
      pools[o.cap].push(o);
    }
    c.wood = null;
  };
  /* how much of each list is worth drawing from here */
  const count = () => {
    for (const c of RT.world.chunks.values()) {
      const x = c.group.position.x,
        z = c.group.position.z;
      for (const o of c.wood || []) {
        const b = o.b,
          H = o.h.array;
        o.far = RT.fromView(x + b[0], x + b[1], z + b[4], z + b[5]);
        const least = lasts(Math.max(0, o.far - 6) * F.uZ.value);
        let i = 0,
          j = o.n;
        while (i < j) {
          const m = (i + j) >> 1;
          if (H[m * 4 + 3] >= least) i = m + 1;
          else j = m;
        }
        o.g.instanceCount = i;
      }
    }
  };
  /* and which of them lie in the picture */
  const pick = () => {
    for (const c of RT.world.chunks.values()) {
      const x = c.group.position.x,
        z = c.group.position.z;
      for (const o of c.wood || []) {
        const b = o.b;
        o.m.visible = o.g.instanceCount > 0 && RT.inView(x + b[0], x + b[1], z + b[4], z + b[5]);
      }
    }
  };

  /* ---------- the models: whichever trees are closest to the camera right now ---------- */
  let at = new T.Vector3(1e9, 0, 0),
    was = 0;
  const group = new T.Group();
  group.matrixAutoUpdate = false;
  F.start = scene => {
    scene.add(group);
    KINDS.forEach((k, i) => {
      const n = F.near[k],
        [r, cap] = NEAR[k.replace(/\d/, '')],
        herd = (geo, code) => {
          const m = RT.unseen(new T.InstancedMesh(geo, F.nearMat, cap));
          m.instanceMatrix.setUsage(T.DynamicDrawUsage);
          m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
          m.instanceColor.setUsage(T.DynamicDrawUsage);
          geo.setAttribute('iK', new T.InstancedBufferAttribute(new Uint8Array(cap).fill(code), 1));
          m.count = 0;
          m.frustumCulled = m.matrixAutoUpdate = false;
          m.receiveShadow = true;
          m.renderOrder = -4;
          group.add(m);
          return m;
        };
      n.mesh = [herd(n.geo, i + (n.plain ? 0 : 64))];
      if (n.plain) n.mesh.push(herd(n.plain, i + 32));
      n.cap = cap;
      n.r = r;
      F.uR.value[i] = r;
    });
  };
  const best = KINDS.map(() => []);
  RT.seenTrees = (cam, force) => {
    if (!F.ready || !group.parent) return;
    const P = cam.position,
      zoom = RT.wedge.lens;
    if (!force && !fresh && P.distanceToSquared(at) < 5 && Math.abs(zoom / F.uZ.value - 1) < 0.04) return pick();
    const now = performance.now(),
      up = force ? 99 : Math.min(0.25, (now - was) / 1000) * 16;
    was = now;
    at.copy(P);
    fresh = false;
    F.uZ.value = zoom;
    count();
    pick();
    const ox = Math.round(P.x),
      oz = Math.round(P.z);
    for (const b of best) b.length = 0;
    for (const c of RT.world.chunks.values()) {
      const gx = c.group.position.x,
        gz = c.group.position.z;
      for (const o of c.wood || []) {
        if (o.far > 62) continue;
        const A = o.p.array,
          C = o.q.array;
        for (let i = 0, j = 0; i < o.n; i++, j += 4) {
          const dx = A[j] + gx - P.x,
            dz = A[j + 2] + gz - P.z,
            d = dx * dx + dz * dz;
          if (d < 3600) {
            const k = C[j + 3],
              r = F.near[KINDS[k]].r + 2;
            if (d < r * r) best[k].push(d, o, j, gx, gz);
          }
        }
      }
    }
    KINDS.forEach((k, ki) => {
      const n = F.near[k],
        b = best[ki],
        two = n.mesh.length > 1;
      let r = n.r;
      if (b.length / 5 > n.cap) {
        const s = [];
        for (let i = 0; i < b.length; i += 5) s.push(b[i]);
        s.sort((x, y) => x - y);
        r = Math.min(r, Math.sqrt(s[n.cap]));
      }
      r = F.uR.value[ki] = Math.min(r, F.uR.value[ki] + up);
      n.mesh.forEach((m, half) => {
        const from = half ? Math.max(0, r * 0.4 - 3) : 0,
          to = (two && !half ? r * 0.5 : r) + 3;
        let q = 0;
        for (let i = 0; i < b.length && q < n.cap; i += 5) {
          if (b[i] > to * to || b[i] < from * from) continue;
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
        if (q) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      });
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
    const third = [],
      F_ = [];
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
        for (let i = 0; i < 4; i++) {
          N.push(0, 1, 0);
          F_.push(k > 1 ? 1 : 0);
        }
        W.push(x, y + h, x + w, y + h, x + w, y, x, y);
        (k > 1 ? third : I).push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
    I.push(...third); /* the leaves that fold away come last */
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(W, 2));
    g.setAttribute('aF', new T.Float32BufferAttribute(F_, 1));
    g.setIndex(I);
    g.computeBoundingSphere();
    return g;
  };
})();
