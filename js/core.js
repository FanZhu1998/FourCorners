'use strict';
/* core.js: maths, noise, colours and the shared light and haze used by every surface in the world. */
(() => {
  const T = THREE;
  const RT = (window.RT = {});

  /* ---------- maths ---------- */
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, x) => {
    x = clamp((x - a) / (b - a));
    return x * x * (3 - 2 * x);
  };
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  const mod = (a, n) => ((a % n) + n) % n;
  const TAU = Math.PI * 2,
    DEG = Math.PI / 180;
  const rng = seed => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ---------- gradient noise, about -1 to 1 ---------- */
  const P = new Uint8Array(512);
  {
    const r = rng(90210),
      a = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    for (let i = 0; i < 512; i++) P[i] = a[i & 255];
  }
  const grad = (h, x, y) => {
    switch (h & 7) {
      case 0:
        return x + y;
      case 1:
        return x - y;
      case 2:
        return -x + y;
      case 3:
        return -x - y;
      case 4:
        return 1.414 * x;
      case 5:
        return -1.414 * x;
      case 6:
        return 1.414 * y;
      default:
        return -1.414 * y;
    }
  };
  const n2 = (x, y) => {
    let xi = Math.floor(x),
      yi = Math.floor(y);
    const xf = x - xi,
      yf = y - yi;
    xi &= 255;
    yi &= 255;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10),
      v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const A = P[xi] + yi,
      B = P[xi + 1] + yi;
    const a = grad(P[A], xf, yf),
      b = grad(P[B], xf - 1, yf),
      c = grad(P[A + 1], xf, yf - 1),
      d = grad(P[B + 1], xf - 1, yf - 1);
    return (a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v) * 1.02;
  };
  const n1 = x => n2(x, 17.37) * 1.35;
  /* sharp mountain ridges, 0 to about 1 */
  const ridge = (x, y, oct) => {
    let a = 0.55,
      s = 0,
      w = 1;
    for (let i = 0; i < oct; i++) {
      let n = 1 - Math.abs(n2(x, y)) * 1.7;
      n = n < 0 ? 0 : n * n;
      s += n * a * w;
      w = clamp(n * 1.6);
      x = x * 2.03 + 7.1;
      y = y * 2.03 - 3.7;
      a *= 0.5;
    }
    return s;
  };

  /* ---------- colour ---------- */
  const toLin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const srgb = h => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
  const lin = h => srgb(h).map(toLin);
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  /* ---------- one tiling noise picture that every shader reads ---------- */
  const noiseTex = (() => {
    const N = 256,
      data = new Uint8Array(N * N * 4);
    const tn = (x, y, p, s) => {
      const xi = Math.floor(x),
        yi = Math.floor(y),
        xf = x - xi,
        yf = y - yi;
      const h = (i, j) => P[(P[((((i % p) + p) % p) + s) & 255] + (((j % p) + p) % p)) & 255];
      const u = xf * xf * (3 - 2 * xf),
        v = yf * yf * (3 - 2 * yf);
      const a = grad(h(xi, yi), xf, yf),
        b = grad(h(xi + 1, yi), xf - 1, yf),
        c = grad(h(xi, yi + 1), xf, yf - 1),
        d = grad(h(xi + 1, yi + 1), xf - 1, yf - 1);
      return lerp(lerp(a, b, u), lerp(c, d, u), v);
    };
    const r = rng(7);
    for (let y = 0, i = 0; y < N; y++)
      for (let x = 0; x < N; x++, i += 4) {
        const X = x / N,
          Y = y / N;
        let a = 0,
          b = 0,
          c = 0;
        for (let o = 0, f = 5, g = 0.55; o < 4; o++, f *= 2, g *= 0.5) a += tn(X * f, Y * f, f, 11) * g;
        for (let o = 0, f = 9, g = 0.55; o < 4; o++, f *= 2, g *= 0.5) b += tn(X * f, Y * f, f, 83) * g;
        for (let o = 0, f = 36, g = 0.6; o < 2; o++, f *= 2, g *= 0.5) c += tn(X * f, Y * f, f, 151) * g;
        data[i] = clamp(0.5 + a * 0.78) * 255;
        data[i + 1] = clamp(0.5 + b * 0.78) * 255;
        data[i + 2] = clamp(0.5 + c * 0.85) * 255;
        data[i + 3] = r() * 255;
      }
    RT.noiseData = data;
    const t = new T.DataTexture(data, N, N, T.RGBAFormat);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  })();

  /* reads the noise picture the way a shader would: channel 0-3, 0 to 1 */
  const tex = (u, v, ch) => {
    const N = 256,
      D = RT.noiseData;
    u = u * N - 0.5;
    v = v * N - 0.5;
    const x = Math.floor(u),
      y = Math.floor(v),
      a = u - x,
      b = v - y,
      g = (i, j) => D[((((j % N) + N) % N) * N + (((i % N) + N) % N)) * 4 + ch] / 255;
    return lerp(lerp(g(x, y), g(x + 1, y), a), lerp(g(x, y + 1), g(x + 1, y + 1), a), b);
  };

  /* ---------- uniforms shared by the whole world; sky colours are screen colours (sRGB) ---------- */
  const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const U = {
    uTime: { value: 0 },
    uNoise: { value: noiseTex },
    uSun: { value: V3(0, 0.3, -1) },
    uZen: { value: V3() },
    uMid: { value: V3() },
    uHor: { value: V3() },
    uGlow: { value: V3() },
    uFog: { value: new T.Vector4(1 / 4300, 1 / 300, 0, 1) },
    uCloudSh: { value: 0.5 },
    uNight: { value: 0 },
    uHeadP: { value: V3() },
    uHeadD: { value: V3(0, 0, -1) },
    uHeadI: { value: 0 },
    uCarD: { value: 0 },
    uNearEnd: { value: 3000 },
    uHour: { value: 12 },
    uSunUp: { value: 1 }
  };

  const ATMOS = `
uniform vec3 uSun,uZen,uMid,uHor,uGlow; uniform vec4 uFog; uniform sampler2D uNoise;
uniform float uTime,uCloudSh,uNight,uHeadI; uniform vec3 uHeadP,uHeadD;
float rtSs(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
float rtSq(float x){return x*x;}
vec3 rtUnit(vec3 v){return v/max(length(v),1e-12);}
vec3 rtSky(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(uHor,uMid,1.-exp(-h*6.));
  c=mix(c,uZen,smoothstep(.05,.78,h));
  float s=max(dot(d,uSun),0.);
  return c+uGlow*(pow(s,4.)*.26+pow(s,28.)*.34)*(1.-.5*smoothstep(0.,.8,h));
}
vec3 rtHaze(vec3 d){return rtSky(normalize(vec3(d.x,max(d.y,0.)*.4+.012,d.z)));}
vec3 rtTone(vec3 c){c=max(c,0.);vec3 k=max(c-.62,0.);return min(c,.62)+k/(1.+k*1.55);}
vec3 rtFog(vec3 c,vec3 w){
  float d=length(w);vec3 r=w/max(d,.001);
  float lo=exp(-max(w.y+cameraPosition.y-uFog.z,0.)*uFog.y);
  return mix(c,rtHaze(r),(1.-exp(-d*uFog.x*mix(.55,1.,lo)))*uFog.w);
}`;

  const C = T.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogW;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogW = mvPosition.xyz * mat3( viewMatrix );\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\n varying vec3 vFogW;\n' + ATMOS + '\n#endif';
  C.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = rtFog( gl_FragColor.rgb, vFogW );\n#endif';
  /* we always write screen colours, so the same shaders also work when drawing a reflection */
  C.colorspace_fragment = 'gl_FragColor = sRGBTransferOETF( gl_FragColor );';
  C.tonemapping_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = rtTone( gl_FragColor.rgb );\n#endif';
  /* shadows fade out at the edge of the shadow box instead of ending in a line */
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment
    .replace('float shadow = 1.0;', 'float shadow = 1.0; vec3 rtSc = shadowCoord.xyz / shadowCoord.w;')
    .replace(
      /return shadow;\s*\}\s*vec2 cubeToUV/,
      'vec2 rtE = smoothstep( vec2( 0. ), vec2( .14 ), min( rtSc.xy, 1. - rtSc.xy ) ); return mix( 1., shadow, rtE.x * rtE.y );\n}\nvec2 cubeToUV'
    );

  {
    const a = C.shadowmap_pars_fragment,
      i = a.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'),
      j = a.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
    const T9 = [
      [0, 0],
      [-1, -1],
      [0, -1],
      [1, -1],
      [-1, 0],
      [1, 0],
      [-1, 1],
      [0, 1],
      [1, 1]
    ]
      .map(([x, y]) => `texture2DCompare( shadowMap, shadowCoord.xy + vec2( ${x}., ${y}. ) * rtT, shadowCoord.z )`)
      .join(' + ');
    if (i > 0 && j > i)
      C.shadowmap_pars_fragment =
        a.slice(0, i) +
        '#if defined( SHADOWMAP_TYPE_PCF )\n vec2 rtT = shadowRadius / shadowMapSize;\n shadow = ( ' +
        T9 +
        ' ) / 9.0;\n' +
        a.slice(j);
  }

  const LIGHT_EXTRA = `
{ vec3 wp=vFogW+cameraPosition;
  float cs=texture2D(uNoise,(wp.xz+vec2(uTime*7.,uTime*3.))*.00034).r;
  reflectedLight.directDiffuse*=1.-smoothstep(.53,.66,cs)*uCloudSh;
  if(uHeadI>.001){
    vec3 hl=wp-uHeadP; float hd=length(hl); hl/=max(hd,.01);
    float ca=dot(hl,uHeadD),cone=smoothstep(.76,.97,ca)*.66+smoothstep(.94,.997,ca)*.60;
    vec3 wn=inverseTransformDirection(normal,viewMatrix);
    reflectedLight.directDiffuse+=diffuseColor.rgb/(1.+1.9*diffuseColor.rgb)*vec3(1.,.85,.6)*uHeadI*cone*(.3+.7*max(-dot(wn,hl),0.))/(1.+hd*hd*.0009)*smoothstep(.0,5.,hd);
  }
}`;

  /* A lit material with hooks. key must be unique for each different set of hooks. */
  RT.lit = (key, o = {}) => {
    const m = new T.MeshLambertMaterial({
      vertexColors: o.vc !== false,
      color: o.color ?? 0xffffff,
      side: o.side ?? T.FrontSide,
      map: o.map || null,
      transparent: !!o.transparent,
      opacity: o.opacity ?? 1,
      alphaTest: o.alphaTest || 0,
      depthWrite: o.depthWrite !== false,
      polygonOffset: !!o.poly,
      polygonOffsetFactor: o.poly || 0,
      polygonOffsetUnits: o.poly || 0
    });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U, o.uniforms || {});
      let v = sh.vertexShader,
        f = sh.fragmentShader;
      const put = (s, inc, code, before) =>
        s.replace(
          '#include <' + inc + '>',
          before ? code + '\n#include <' + inc + '>' : '#include <' + inc + '>\n' + code
        );
      if (o.vpars) v = put(v, 'fog_pars_vertex', o.vpars);
      if (o.vnormal) v = put(v, 'beginnormal_vertex', o.vnormal);
      if (o.vmain) v = put(v, 'begin_vertex', o.vmain);
      if (o.fpars) f = put(f, 'fog_pars_fragment', o.fpars);
      if (o.fcolor) f = put(f, 'color_fragment', o.fcolor);
      if (o.fnormal) f = put(f, 'normal_fragment_maps', o.fnormal);
      f = put(f, 'lights_fragment_end', LIGHT_EXTRA + (o.flight ? '\n' + o.flight : ''));
      if (o.fend) f = put(f, 'opaque_fragment', o.fend, true);
      sh.vertexShader = v;
      sh.fragmentShader = f;
    };
    m.customProgramCacheKey = () => 'rt-' + key;
    return m;
  };
  /* An unlit material (lamps, neon, sprites) that still sits in the haze. */
  RT.glow = (key, o = {}) => {
    const m = new T.MeshBasicMaterial({
      color: o.color ?? 0xffffff,
      vertexColors: !!o.vc,
      map: o.map || null,
      side: o.side ?? T.FrontSide,
      transparent: !!o.transparent,
      opacity: o.opacity ?? 1,
      blending: o.add ? T.AdditiveBlending : T.NormalBlending,
      depthWrite: o.depthWrite !== false && !o.add
    });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U, o.uniforms || {});
      if (o.vpars)
        sh.vertexShader = sh.vertexShader
          .replace('#include <fog_pars_vertex>', '#include <fog_pars_vertex>\n' + o.vpars)
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vmain || ''));
      if (o.fend)
        sh.fragmentShader = sh.fragmentShader.replace(
          '#include <opaque_fragment>',
          o.fend + '\n#include <opaque_fragment>'
        );
      if (o.add)
        sh.fragmentShader = sh.fragmentShader.replace(
          '#include <fog_fragment>',
          'gl_FragColor.rgb *= exp( - length( vFogW ) * uFog.x * .8 );'
        );
    };
    m.customProgramCacheKey = () => 'rtg-' + key + (o.add ? '+' : '');
    return m;
  };

  /* ---------- pictures ---------- */
  RT.image = src =>
    new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error('Could not load ' + src));
      i.src = src;
    });
  RT.pixels = i => {
    const c = document.createElement('canvas');
    c.width = i.width;
    c.height = i.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, i.width, i.height).data;
    c.width = c.height = 1;
    return d;
  };
  /* colour from one picture and see-through from another: kept apart in the files because pictures lose colour where they are clear */
  RT.withAlpha = (a, l) => {
    const D = new Uint8Array(RT.pixels(a).buffer),
      L = RT.pixels(l);
    for (let i = 3; i < D.length; i += 4) D[i] = L[i - 3];
    const t = new T.DataTexture(D, a.width, a.height, T.RGBAFormat);
    t.generateMipmaps = true;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  };

  /* ---------- builds one coloured mesh out of simple shapes ---------- */
  class Build {
    constructor() {
      this.p = [];
      this.n = [];
      this.c = [];
      this.k = [];
      this.t = [];
    }
    /* col: hex, [r,g,b] linear, or (x,y,z,ny)=>[r,g,b]; o.puff pulls normals out from a centre for soft foliage; k is per-vertex extra data */
    add(g, col, o = {}) {
      g = g.index ? g.toNonIndexed() : g;
      if (o.m) g.applyMatrix4(o.m);
      if (o.flat) {
        g.deleteAttribute('normal');
        g.computeVertexNormals();
      }
      const P = g.attributes.position,
        N = g.attributes.normal,
        Q = o.leaf ? g.attributes.uv : null,
        fn = typeof col === 'function' ? col : null,
        base = fn ? null : Array.isArray(col) ? col : lin(col);
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i),
          y = P.getY(i),
          z = P.getZ(i);
        let a = N.getX(i),
          b = N.getY(i),
          c = N.getZ(i);
        if (o.puff) {
          const q = o.puff,
            s = q[3] ?? 0.7;
          let dx = x - q[0],
            dy = y - q[1],
            dz = z - q[2];
          const l = Math.hypot(dx, dy, dz) || 1;
          a = lerp(a, dx / l, s);
          b = lerp(b, dy / l, s);
          c = lerp(c, dz / l, s);
          const m = Math.hypot(a, b, c) || 1;
          a /= m;
          b /= m;
          c /= m;
        }
        this.p.push(x, y, z);
        this.n.push(a, b, c);
        const q = fn ? fn(x, y, z, b) : base;
        this.c.push(q[0], q[1], q[2]);
        const e = o.k ? (typeof o.k === 'function' ? o.k(x, y, z) : o.k) : [0, 0, 0];
        this.k.push(e[0], e[1], e[2]);
        Q ? this.t.push(o.leaf[0] + Q.getX(i) * 0.5, o.leaf[1] + Q.getY(i) * 0.5) : this.t.push(0.12, 0.12);
      }
      g.dispose();
      return this;
    }
    done(withK, withUv) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      if (withUv) g.setAttribute('uv', new T.Float32BufferAttribute(this.t, 2));
      if (withK) g.setAttribute('aK', new T.Float32BufferAttribute(this.k, 3));
      g.computeBoundingSphere();
      g.computeBoundingBox();
      return g;
    }
  }
  const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
    new T.Matrix4().compose(
      new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
      new T.Vector3(sx, sy, sz)
    );

  Object.assign(RT, {
    T,
    clamp,
    lerp,
    ss,
    damp,
    mod,
    TAU,
    DEG,
    rng,
    n2,
    n1,
    ridge,
    srgb,
    lin,
    toLin,
    mixc,
    noiseTex,
    tex,
    V3,
    U,
    ATMOS,
    Build,
    M4
  });
})();
