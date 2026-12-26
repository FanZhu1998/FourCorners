'use strict';
/* vehicles.js: paint, glass and lamps, and how the modelled cars are put together. The shapes themselves are in models/. */
(() => {
  const { T, clamp, lerp, ss, lin, TAU, U, Build } = RT;

  /* ---------- paint, glass and chrome ---------- */
  const cu = { uTail: { value: 0 }, uBrake: { value: 0 }, uLamp: { value: 0 }, uIn: { value: 0 } };
  /* what a shiny thing sees around it: sky above, a dark ragged horizon, and the lit ground below */
  const ENV = `uniform vec3 uGround;
vec3 rtEnv(vec3 d){ float e=texture2D(uNoise,vec2(atan(d.z,d.x)*.7958,.31)).r; vec3 s=rtSky(normalize(vec3(d.x,abs(d.y)+.02,d.z))); float hz=.03+.10*max(e-.42,0.)*2.; vec3 low=mix(uHor*uHor*.34,uGround,rtSs(.0,-.35,d.y)); vec3 c=mix(low,s*s,smoothstep(hz-.10,hz+.13,d.y));
  float cl=smoothstep(.46,.74,texture2D(uNoise,d.xz/(abs(d.y)+.35)*.09).r)*smoothstep(.08,.35,d.y); return mix(c,uCloudT*uCloudT*1.05,cl*.30*(1.-uNight)); }`;
  U.uGround = { value: new T.Vector3(0.3, 0.2, 0.12) };
  U.uCloudT = { value: new T.Vector3(1, 1, 1) };
  /* aK: x = 1 tail lamp, 2 head lamp, 3 turn lamp, 4 always lit; y = shine, over 1 for metal; z = baked shade */
  const paintMat = (key, uni) =>
    RT.lit(key, {
      uniforms: uni,
      vpars: 'attribute vec3 aK; varying vec3 vK;',
      vmain: 'vK=aK;',
      fpars: 'varying vec3 vK; uniform float uTail,uBrake,uLamp,uIn; uniform vec3 uCloudT;' + ENV,
      flight: 'reflectedLight.indirectDiffuse*=vK.z*vK.z*(1.3-.3*vK.z); reflectedLight.directDiffuse*=.35+.65*vK.z;',
      fend: `{ vec3 vd=normalize(vFogW),wn=inverseTransformDirection(normal,viewMatrix),rf=reflect(vd,wn); float mt=step(1.001,vK.y),sh=vK.y-mt,nv=clamp(-dot(vd,wn),0.,1.); float f0=mix(.045,.62,mt),fr=f0+(1.-f0)*pow(1.-nv,5.)*mix(.75,1.,mt); vec3 env=rtEnv(rf); float oc=mix(1.,vK.z*vK.z,.85);
    outgoingLight=mix(outgoingLight,outgoingLight*.25,mt*sh); outgoingLight+=env*fr*sh*oc*mix(vec3(1.35),diffuseColor.rgb*1.5,mt);
    outgoingLight+=vec3(1.,.95,.88)*(pow(max(dot(rf,uSun),0.),170.)*mix(1.0,1.8,mt)+pow(max(dot(rf,uSun),0.),22.)*.13)*sh*oc*(1.-uNight)*smoothstep(-.02,.05,uSun.y);
    outgoingLight*=1.-.38*uNight*uIn; /* from inside, a bonnet as bright as the night sky would dazzle */
    float gk=vK.x; if(gk>.5&&gk<1.5) outgoingLight=mix(outgoingLight,vec3(.62,.02,.01),.35)+vec3(1.,.07,.02)*(uTail*.7+uBrake*2.2);
    else if(gk>1.5&&gk<2.5) outgoingLight+=vec3(1.,.93,.78)*(uLamp*2.4+.06); else if(gk>2.5&&gk<3.5) outgoingLight+=vec3(1.,.42,.04)*(uTail*.35); else if(gk>3.5) outgoingLight+=diffuseColor.rgb*mix(vec3(.25),vec3(.52,.44,.30),uLamp); }`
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
        `{ vec3 vd=normalize(vFogW),wn=inverseTransformDirection(normal,viewMatrix),rf=reflect(vd,wn); float nv=clamp(-dot(vd,wn),0.,1.),fr=.07+.93*pow(1.-nv,4.); vec3 env=rtEnv(rf); float sp=pow(max(dot(rf,uSun),0.),700.)*4.*(1.-uNight); diffuseColor.a=clamp(.46+fr*.75+sp,0.,1.); outgoingLight=vec3(.012,.018,.022)+(env*fr*1.25+vec3(1.,.93,.8)*sp)/diffuseColor.a; }\n#include <opaque_fragment>`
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
  const mats = {},
    wheels = {};
  const matFor = (key, uni) => mats[key] || (mats[key] = [paintMat(key, uni), glassMat(key, uni)]);
  RT.buildCar = (type, paint, roof, uni) => {
    const own = !uni || uni === cu,
      key = own ? 'car' : 'carb',
      [mat, glass] = matFor(key, uni || cu),
      S = SPEC[type],
      file = type,
      g = new T.Group(),
      body = new T.Group(),
      dye = { paint, roof };
    const m = new T.Mesh(RT.modelGeo(file, 'body', dye), mat);
    m.castShadow = m.receiveShadow = true;
    if (own) {
      const n = sortSeen(m.geometry, S.cut);
      m.onBeforeRender = () => {
        if (m.inside) m.geometry.setDrawRange(0, n);
      };
      m.onAfterRender = () => m.geometry.setDrawRange(0, Infinity);
    }
    const gl = new T.Mesh(RT.modelGeo(file, 'glass'), glass);
    gl.renderOrder = 1;
    body.add(m, gl);
    /* parts nobody in the driver's seat should see: the plain insides that show through the glass, and the windscreen's frame */ const inner =
      [gl];
    for (const n of ['fill', 'ws'])
      if (RT.models[file].groups[n]) {
        const o = new T.Mesh(RT.modelGeo(file, n, dye), mat);
        o.castShadow = o.receiveShadow = true;
        body.add(o);
        inner.push(o);
      }
    g.add(body);
    const wg = wheels[file] || (wheels[file] = RT.modelGeo(file, 'wheel')),
      W = [];
    for (const z of S.ax)
      for (const s of [-1, 1]) {
        const h = new T.Group(),
          spin = new T.Group(),
          w = new T.Mesh(wg, mat);
        w.castShadow = true;
        if (s < 0) w.rotation.y = Math.PI;
        spin.add(w);
        h.position.set(s * S.tr, S.wheel, z);
        h.add(spin);
        g.add(h);
        W.push(h);
      }
    const blob = new T.Mesh(new T.PlaneGeometry(2.7, S.L * 1.14).rotateX(-Math.PI / 2), blobMat);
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
    return { g, body, inner, mesh: m, glass: gl, wheels: W, tails, heads, blob, S, type };
  };
  /* a silver trailer for the traffic; it follows whatever tows it */
  RT.makeTrailer = uni => {
    const o = new T.Group(),
      m = new T.Mesh(RT.modelGeo('trailer', 'body'), matFor('carb', uni)[0]);
    m.castShadow = m.receiveShadow = true;
    m.position.z = 6.75;
    o.add(m);
    const b = new T.Mesh(new T.PlaneGeometry(3.3, 7.2).rotateX(-Math.PI / 2), blobMat);
    b.position.set(0, 0.03, 6.75);
    b.renderOrder = 2;
    o.add(b);
    return o;
  };
  Object.assign(RT, { SPEC, cu, halo, glowTex, blobMat, paintMat, ENV });
})();
