'use strict';
/* vehicles.js: paint, glass and lamps, and how the modelled cars are put together. The shapes themselves are in models/. */
(() => {
  const { T, clamp, ss } = RT;

  /* ---------- paint, glass and chrome ---------- */
  const cu = { uTail: { value: 0 }, uBrake: { value: 0 }, uLamp: { value: 0 }, uIn: { value: 0 } };
  /* aK: x = 1 tail lamp, 2 head lamp, 3 turn lamp, 4 always lit; y = shine, over 1 for metal; z = baked shade. aS: what it is made of (stuff.js) */
  const paintMat = (key, uni) =>
    RT.lit(key, {
      uniforms: Object.assign({}, RT.stuffU, uni),
      vpars: 'attribute vec3 aK; attribute float aS; varying vec3 vK,vPo,vNo; varying float vS;',
      vmain: 'vK=aK; vS=aS; vPo=position; vNo=normal;',
      fpars:
        'varying vec3 vK,vPo,vNo; varying float vS; uniform float uTail,uBrake,uLamp,uIn; ' + RT.ENV + '\n' + RT.STUFF,
      fcolor: 'gAo=vK.z*vK.z; { float mt=step(1.001,vK.y); rtMade(vS,vPo,vNo,mt,vK.y-mt,diffuseColor.rgb); }',
      fnormal: 'normal=normalize(normal+gBn);',
      flight:
        'reflectedLight.indirectDiffuse*=vK.z*vK.z*(1.3-.3*vK.z); reflectedLight.directDiffuse*=.35+.65*vK.z; gSh*=.2+.8*vK.z;',
      around: 'rtSheen(rtEnv(reflect(vd,wn),gRo)*1.15)',
      /* under the clear coat lie metal flakes: a wide soft gleam around the sun, and single sparks close by */
      fend: `{ if(gFk>0.){ float nl=clamp(dot(normal,directLight.direction),0.,1.); vec3 h=normalize(geometryViewDir+directLight.direction); float g=pow(clamp(dot(normal,h),0.,1.),14.),fk=texture2D(uNoise,rtFlat(vPo,vNo)*4.3).a; fk*=fk; fk*=fk; outgoingLight+=directLight.color*nl*gSh*diffuseColor.rgb*gFk*g*(.34+2.4*fk*fk*smoothstep(9.,3.,length(vFogW))); }
    outgoingLight*=1.-.38*uNight*uIn; /* from inside, a bonnet as bright as the night sky would dazzle */
    float gk=vK.x; if(gk>.5&&gk<1.5) outgoingLight=mix(outgoingLight,vec3(.42,.010,.005),.35+.4*uTail)+vec3(1.,.018,.006)*(uTail*1.9+uBrake*9.);
    else if(gk>1.5&&gk<2.5) outgoingLight+=vec3(1.,.88,.68)*(uLamp*15.+.03); else if(gk>2.5&&gk<3.5) outgoingLight+=vec3(1.,.36,.03)*(uTail*.9); else if(gk>3.5) outgoingLight+=diffuseColor.rgb*mix(vec3(.25),vec3(1.1,.85,.52),uLamp); }`
    });
  const glassMat = (key, uni) => {
    const m = paintMat(key + 'glass', uni);
    m.transparent = true;
    m.depthWrite = false;
    m.vertexColors = true;
    const old = m.onBeforeCompile;
    m.onBeforeCompile = sh => {
      old(sh);
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `{ vec3 vd=normalize(vFogW),wn=inverseTransformDirection(normal,viewMatrix),rf=reflect(vd,wn); float nv=clamp(-dot(vd,wn),0.,1.),fr=.07+.93*pow(1.-nv,4.); vec3 env=rtEnv(rf,0.); float sp=pow(max(dot(rf,uSun),0.),900.)*gSh*(1.-uNight); diffuseColor.a=clamp(.46+fr*.75+sp,0.,1.); outgoingLight=vec3(.012,.018,.022)+(env*fr*1.25+directLight.color*sp*7.)/diffuseColor.a; }\n#include <opaque_fragment>`
      );
    };
    return m;
  };

  /* ---------- soft lights and the shadow under the car ---------- */
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d'),
      g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,.55)');
    g.addColorStop(0.5, 'rgba(255,255,255,.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  })();
  const halo = (color, size) => {
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: glowTex,
        color,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        fog: false,
        opacity: 0
      })
    );
    s.scale.setScalar(size);
    return s;
  };
  const contact = (() => {
    const W = 48,
      H = 96,
      d = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const a = Math.abs(((x + 0.5) / W) * 2 - 1),
          b = Math.abs(((y + 0.5) / H) * 2 - 1);
        d[(y * W + x) * 4 + 3] = 255 * ss(1, 0.42, a) * ss(1, 0.66, b);
      }
    const t = new T.DataTexture(d, W, H, T.RGBAFormat);
    t.magFilter = t.minFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  })();
  const blobMat = new T.MeshBasicMaterial({
    map: contact,
    color: 0x000000,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4
  });

  /* seen from the driver's seat, most of the outside is hidden: those triangles go to the back of the list, so they can be left out (the car still throws its whole shadow) */
  const sortSeen = (geo, [lo, hi]) => {
    const p = geo.attributes.position.array,
      a = geo.index.array,
      near = [],
      far = [];
    for (let i = 0; i < a.length; i += 3) {
      const y = (p[a[i] * 3 + 1] + p[a[i + 1] * 3 + 1] + p[a[i + 2] * 3 + 1]) / 3,
        z = (p[a[i] * 3 + 2] + p[a[i + 1] * 3 + 2] + p[a[i + 2] * 3 + 2]) / 3;
      (y > lo && y < hi && z < 1.9 ? near : far).push(a[i], a[i + 1], a[i + 2]);
    }
    geo.setIndex(new T.BufferAttribute(new a.constructor(near.concat(far)), 1));
    return near.length;
  };

  /* ax: front and rear axle, tr: half the track; tail and head: lamp places.
   seat: where the driver's eyes are, and how far up and down the picture reaches at one metre: upright phones, then wide screens */
  const SPEC = {
    wagon: {
      name: 'Trail wagon',
      L: 4.7,
      wheel: 0.385,
      ax: [-1.42, 1.36],
      tr: 0.8,
      tail: [0.757, 0.89, 2.19],
      head: [0.668, 0.845, -2.16],
      roof: 0xf3ead6,
      cut: [0.87, 1.8],
      seat: { eye: [-0.385, 1.44, 0.33], tall: [0.555, 0.39], wide: [0.47, -0.67] }
    },
    camper: {
      name: 'Camper',
      L: 4.9,
      wheel: 0.35,
      ax: [-1.62, 1.42],
      tr: 0.8,
      tail: [0.8, 0.82, 2.36],
      head: [0.64, 0.775, -2.42],
      roof: 0xf3ead6,
      cut: [0.95, 1.93],
      seat: { eye: [-0.385, 1.54, -1.19], tall: [0.5, 0.39], wide: [0.43, -0.71] }
    },
    sedan: {
      name: 'Sedan',
      L: 4.72,
      wheel: 0.335,
      ax: [-1.46, 1.36],
      tr: 0.765,
      tail: [0.66, 0.67, 2.36],
      head: [0.65, 0.612, -2.36],
      roof: 0xf3ead6,
      cut: [0.79, 1.36],
      seat: { eye: [-0.345, 1.115, 0.27], tall: [0.55, 0.385], wide: [0.44, -0.62] }
    }
  };
  const mats = {};
  const matFor = (key, uni) => mats[key] || (mats[key] = [paintMat(key, uni), glassMat(key, uni)]);
  /* Each car comes in up to three sizes of detail: 0, the whole model, only for the car you drive and only from close by; 1, a lighter one for the road;
     2, everything in one plain piece, for far off */
  RT.loadCar = (type, mine) =>
    Promise.all([RT.loadModel(type + '-lite'), mine && type !== 'trailer' && RT.loadModel(type)]);
  const layered = (g, sizes) => {
    const o = { g, sizes, k: -1, inside: false };
    /* inside: from the driver's seat only what can be seen past the dashboard is left */
    o.show = (k, inside = false) => {
      if (k === o.k && inside === o.inside) return;
      o.k = k;
      o.inside = inside;
      sizes.forEach((list, i) => {
        for (const m of list) m.visible = i === k && (!inside || !!m.userData.outside);
      });
    };
    return o;
  };
  /* the plain one, and the shape of its shadow: the same without the windows (the triangles made of 'tint') */
  const far = (file, dye, mat, body, sizes, o) => {
    const m = (o.far = new T.Mesh(RT.modelGeo(file, 'far', dye), mat)),
      { mats: list, groups } = RT.models[file],
      tint = list.findIndex(q => q.name === 'tint'),
      { i: ix, m: made } = groups.far;
    m.receiveShadow = true;
    body.add(m);
    sizes[2].push(m);
    o.dark = new T.BufferGeometry();
    o.dark.setAttribute('position', m.geometry.attributes.position);
    o.dark.setIndex(
      new T.BufferAttribute(
        ix.filter((_, k) => made[ix[k - (k % 3)]] !== tint),
        1
      )
    );
    o.dark.boundingSphere = m.geometry.boundingSphere;
  };
  RT.buildCar = (type, paint, roof, uni) => {
    const own = !uni || uni === cu,
      key = own ? 'car' : 'carb',
      [mat, glass] = matFor(key, uni || cu),
      S = SPEC[type],
      g = new T.Group(),
      body = new T.Group(),
      dye = { paint, roof },
      sizes = [[], [], []],
      W = S.ax.flatMap(z =>
        [-1, 1].map(s => {
          const h = new T.Group();
          h.position.set(s * S.tr, S.wheel, z);
          h.add(new T.Group());
          g.add(h);
          return h;
        })
      );
    g.add(body);
    for (const k of own ? [0, 1] : [1]) {
      const file = k ? type + '-lite' : type,
        put = (m, to = body) => {
          m.renderOrder = own ? -6 : -1;
          sizes[k].push(m);
          to.add(m);
          return m;
        };
      const m = put(new T.Mesh(RT.modelGeo(file, 'body', dye), mat));
      m.receiveShadow = true;
      if (!k) {
        const n = sortSeen(m.geometry, S.cut);
        m.userData.outside = true;
        m.onBeforeRender = () => {
          if (o.inside) m.geometry.setDrawRange(0, n);
        };
        m.onAfterRender = () => m.geometry.setDrawRange(0, Infinity);
      }
      put(new T.Mesh(RT.modelGeo(file, 'glass'), glass)).renderOrder = 1;
      /* the plain insides that show through the glass, and the windscreen's frame. The lighter model has them in one piece with the body */
      for (const n of ['fill', 'ws'])
        if (RT.models[file].groups[n]) put(new T.Mesh(RT.modelGeo(file, n, dye), mat)).receiveShadow = true;
      const wheel = RT.modelGeo(file, 'wheel');
      W.forEach((h, i) => {
        if (!(i % 2)) put(new T.Mesh(wheel, mat), h.children[0]).rotation.y = Math.PI;
        else put(new T.Mesh(wheel, mat), h.children[0]);
      });
    }
    const o = layered(g, sizes);
    far(type + '-lite', dye, mat, body, sizes, o);
    const blob = RT.unseen(new T.Mesh(new T.PlaneGeometry(2.7, S.L * 1.14).rotateX(-Math.PI / 2), blobMat));
    blob.position.y = 0.03;
    blob.renderOrder = 2;
    g.add(blob);
    const lampAt = (p, c, r) =>
      [-1, 1].map(s => {
        const h = halo(c, r);
        h.position.set(s * p[0], p[1], p[2] + Math.sign(p[2]) * 0.06);
        body.add(h);
        return h;
      });
    const tails = lampAt(S.tail, 0xff2a12, 1.2),
      heads = lampAt(S.head, 0xffe9c0, 1.5);
    o.show(1);
    return Object.assign(o, { body, wheels: W, tails, heads, blob, S, type });
  };
  /* a silver trailer for the traffic; it follows whatever tows it */
  RT.makeTrailer = uni => {
    const g = new T.Group(),
      mat = matFor('carb', uni)[0],
      m = new T.Mesh(RT.modelGeo('trailer-lite', 'body'), mat),
      sizes = [[], [m], []];
    m.receiveShadow = true;
    g.position.z = 6.75;
    g.add(m);
    const b = RT.unseen(new T.Mesh(new T.PlaneGeometry(3.3, 7.2).rotateX(-Math.PI / 2), blobMat));
    b.position.y = 0.03;
    b.renderOrder = 2;
    g.add(b);
    const o = layered(g, sizes);
    far('trailer-lite', {}, mat, g, sizes, o);
    o.show(1);
    return o;
  };
  /* before every picture (seen.js): each car in the detail that can be seen from here */
  RT.parked = []; /* cars that stand beside the road: { o, on() } */
  RT.seenCars = cam => {
    const P = cam.position,
      lens = RT.wedge.lens,
      far = o => {
        const e = o.g.matrixWorld.elements;
        return Math.hypot(e[12] - P.x, e[13] - P.y, e[14] - P.z) * lens;
      },
      size = d => (d < 34 ? 1 : 2);
    const me = RT.car.model;
    if (me) {
      const S = RT.camState,
        inside = RT.car.view === 1 && !(S.vista || S.title || S.garage),
        p = me.g.position,
        d = Math.hypot(p.x - P.x, p.y - P.y, p.z - P.z) * lens;
      me.show(inside || S.garage || d < 6.8 ? 0 : size(d), inside);
    }
    for (const o of RT.traffic.cars)
      if (o.on) {
        const k = size(far(o));
        o.show(k);
        if (o.tow) o.tow.show(k);
      }
    for (const q of RT.parked)
      if (q.on()) {
        const d = far(q.o);
        q.o.g.visible = d < 1100;
        q.o.show(size(d));
      }
  };
  Object.assign(RT, { SPEC, cu, halo, glowTex, blobMat, paintMat });
})();
