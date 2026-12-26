'use strict';
/* land.js: the recorded land. Everything past the first hundred metres or so beside the road was carved beforehand by simulated rivers, ice and rockfall
   and saved as pictures that cover one whole lap (tex/land*.webp). Across the road the pictures are stretched so that nearby ground gets the finest
   detail: v = .5 + .5 asinh(u / 260) / asinh(7300 / 260). Along the road they repeat every lap. */
(() => {
  const { T, clamp, mod, U, LOOP, baseY } = RT;
  const LU = 7300,
    LA = 260,
    LK = Math.asinh(LU / LA);
  const L = (RT.LAND = { U: LU, A: LA, K: LK, H: null, w: 0, h: 0, cover: null, shade: null });
  const V = (L.v = u => 0.5 + (0.5 * Math.asinh(u / LA)) / LK);
  L.u = v => LA * Math.sinh((v - 0.5) * 2 * LK);

  /* height over the smooth base line at trip distance d, u metres right; smooth between the recorded points */
  const cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  RT.landH = (d, u) => {
    const H = L.H;
    if (!H) return 0;
    const W = L.w,
      N = L.h,
      x = (mod(d, LOOP) / LOOP) * W - 0.5,
      y = clamp(V(u) * N - 0.5, 1, N - 2.001),
      i = Math.floor(x),
      j = Math.floor(y),
      f = x - i,
      g = y - j;
    const i0 = (i - 1 + W) % W,
      i1 = (i + W) % W,
      i2 = (i + 1) % W,
      i3 = (i + 2) % W,
      a = (j - 1) * W,
      b = j * W,
      c = a + 2 * W,
      e = Math.min(N - 1, j + 2) * W;
    return cr(
      cr(H[a + i0], H[a + i1], H[a + i2], H[a + i3], f),
      cr(H[b + i0], H[b + i1], H[b + i2], H[b + i3], f),
      cr(H[c + i0], H[c + i1], H[c + i2], H[c + i3], f),
      cr(H[e + i0], H[e + i1], H[e + i2], H[e + i3], f),
      g
    );
  };
  /* the third colour of the first two rows holds how far from the road the hand-drawn ground reaches, left and right, in steps of 5 m */
  RT.readHeights = (q, w, h) => {
    const H = new Float32Array(w * h),
      e = (L.ends = [new Float32Array(w), new Float32Array(w)]);
    for (let k = 0, o = 0; k < H.length; k++, o += 4) H[k] = (q[o] * 256 + q[o + 1]) / 28 - 400;
    for (let k = 0; k < 2 * w; k++) e[k < w ? 0 : 1][k % w] = q[k * 4 + 2] * 5;
    L.w = w;
    L.h = h;
    L.H = H;
  };
  L.edge = (d, s) => {
    const e = L.ends;
    if (!e) return 1150;
    const a = e[s > 0 ? 1 : 0],
      x = (mod(d, LOOP) / LOOP) * L.w - 0.5,
      i = Math.floor(x),
      f = x - i;
    return a[(i + L.w) % L.w] * (1 - f) + a[(i + 1) % L.w] * f;
  };
  /* what grows and lies at a place: o = [woods, snow, share of gold]; when the sun gets there and leaves, and how open the sky is: bytes [dawn, open, dusk] */
  const pick = (m, d, u, o) => {
    if (!m) {
      o[0] = o[1] = o[2] = 0;
      return o;
    }
    const x = Math.min(m.w - 1, Math.floor((mod(d, LOOP) / LOOP) * m.w)),
      y = clamp(Math.floor(V(u) * m.h), 0, m.h - 1),
      i = (y * m.w + x) * 3,
      D = m.d;
    o[0] = D[i];
    o[1] = D[i + 1];
    o[2] = D[i + 2];
    return o;
  };
  RT.landCover = (d, u, o) => pick(L.cover, d, u, o);
  RT.landShade = (d, u, o) => pick(L.shade, d, u, o);
  const small = (img, k) => {
    const p = RT.pixels(img),
      w = img.width / k,
      h = img.height / k,
      D = new Uint8Array(w * h * 3);
    for (let y = 0, o = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * k * img.width + x * k) * 4;
        D[o++] = p[i];
        D[o++] = p[i + 1];
        D[o++] = p[i + 2];
      }
    return { d: D, w, h };
  };

  /* ---------- pictures the shaders read ---------- */
  const uL = (RT.landU = {
    uLR: { value: null },
    uLC: { value: null },
    uLW: { value: null },
    uLS: { value: null },
    uWA: { value: null },
    uWN: { value: null }
  });
  const flat = (img, srgb, an = 4) => {
    const t = new T.Texture(img);
    t.flipY = false;
    t.wrapS = T.RepeatWrapping;
    t.wrapT = T.ClampToEdgeWrapping;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = an;
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  /* three square pictures of whole hillsides of trees, one under the other: conifers, aspens, round desert trees */
  const stack = (a, l, ch = 0) => {
    const D = new Uint8Array(RT.pixels(a).buffer),
      n = a.width;
    if (l) {
      const A = RT.pixels(l);
      for (let i = 3; i < D.length; i += 4) D[i] = A[i - 3 + ch];
    }
    const t = new T.DataArrayTexture(D, n, n, a.height / n);
    t.format = T.RGBAFormat;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  /* four painted rock faces, one under the other: 0 jointed sandstone (128 m), 1 ledgy shale (64 m), 2 pink limestone (48 m), 3 mountain rock (160 m).
   uKA is colour around middle grey and how rough, uKN is slope across, slope up, how open each spot is to the sky, and how far it stands out */
  const uK = (RT.rockU = { uKA: { value: null }, uKN: { value: null } });
  let slopes = null;
  RT.loadLand = async () => {
    const p = n => RT.image('tex/' + n + '.webp');
    const [h, r0, r1, c, w, s, a, i, n, k0, k1, k2] = await Promise.all(
      [
        'landh',
        'land0',
        'land1',
        'landc',
        'landw',
        'lands',
        'woods',
        'woodsa',
        'woodsn',
        'rocks',
        'rocksn',
        'rocksm'
      ].map(p)
    );
    RT.readHeights(RT.pixels(h), h.width, h.height);
    L.cover = small(w, 2);
    L.shade = small(s, 1);
    slopes = [r0, r1];
    uL.uLC.value = flat(c, true);
    uL.uLW.value = flat(w);
    uL.uLS.value = flat(s);
    uL.uWA.value = stack(a, i);
    uL.uWN.value = stack(n);
    uK.uKA.value = stack(k0, k2);
    uK.uKN.value = stack(k1, k2, 1);
  };
  /* the slopes arrive as two halves in a colour coding that survives being packed small; this unpacks them into one two-channel picture on the graphics chip */
  RT.bakeLand = R => {
    if (!slopes) return;
    const max = R.capabilities.maxTextureSize,
      w = Math.min(8192, max),
      h = w / 4,
      old = uL.uLR.value && uL.uLR.value.rt;
    const rt =
      old ||
      new T.WebGLRenderTarget(w, h, {
        format: T.RGFormat,
        type: T.UnsignedByteType,
        depthBuffer: false,
        stencilBuffer: false,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
        magFilter: T.LinearFilter,
        wrapS: T.RepeatWrapping,
        wrapT: T.ClampToEdgeWrapping,
        anisotropy: Math.min(8, R.capabilities.getMaxAnisotropy())
      });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const m = new T.ShaderMaterial({
      uniforms: { t: { value: null } },
      depthTest: false,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      vertexShader: 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader:
        'varying vec2 vU; uniform sampler2D t; void main(){ vec3 c=texture2D(t,vU).rgb*255.; gl_FragColor=vec4(clamp(vec2(c.r-128.,(c.b-c.r)*.9405)/200.+.5,0.,1.),0.,1.); }'
    });
    const q = new T.Mesh(g, m);
    q.frustumCulled = false;
    const S = new T.Scene(),
      C = new T.Camera(),
      auto = R.autoClear;
    S.add(q);
    R.autoClear = false;
    slopes.forEach((im, i) => {
      const t = new T.Texture(im);
      t.flipY = false;
      t.generateMipmaps = false;
      t.minFilter = T.LinearFilter;
      t.needsUpdate = true;
      m.uniforms.t.value = t;
      rt.viewport.set((i * w) / 2, 0, w / 2, h);
      rt.scissor.set((i * w) / 2, 0, w / 2, h);
      rt.scissorTest = true;
      R.setRenderTarget(rt);
      R.render(S, C);
      t.dispose();
    });
    R.setRenderTarget(null);
    R.autoClear = auto;
    rt.viewport.set(0, 0, w, h);
    rt.scissorTest = false;
    g.dispose();
    m.dispose();
    uL.uLR.value = rt.texture;
    rt.texture.rt = rt;
  };

  /* ---------- the bowl of hoodoos at Bryce, its own finer piece of ground (tools: bryce.c) ---------- */
  /* two meshes: the whole bowl, whose points crowd where you stand, and a much finer patch right below the overlook. i runs along the road, j away from the rim.
   box is what the pictures cover: metres along the road from the middle, then metres from the road */
  const B = (RT.BOWL = {
    d: 15930,
    a: 470,
    ready: false,
    parts: [
      {
        NA: 360,
        NB: 220,
        box: [-480, 480, 20, 920],
        along: i => {
          const t = (2 * i) / 360 - 1;
          return 470 * (0.42 * t + 0.58 * t * t * t);
        },
        across: (rim, j) => {
          const v = j / 220,
            r = rim - 1.6;
          return r + (898 - r) * (0.22 * v + 0.78 * Math.pow(v, 2.4));
        },
        u: { uBN: { value: null }, uBS: { value: null } }
      },
      {
        NA: 440,
        NB: 310,
        box: [-120, 120, 24, 204],
        along: i => -118 + (236 * i) / 440,
        across: (rim, j) => rim - 1.6 + (168 * j) / 310,
        u: { uBN: { value: null }, uBS: { value: null } }
      }
    ]
  });
  B.fine = (a, u, rim, e = 0) => Math.abs(a) < 117 - e && u < rim + 164 - e;
  RT.loadBowl = async () => {
    await Promise.all(
      B.parts.map(async (p, k) => {
        const e = k ? '2' : '',
          [h, n, s] = await Promise.all(['bryceh', 'brycen', 'bryces'].map(k => RT.image('tex/' + k + e + '.webp'))),
          q = RT.pixels(h),
          H = new Float32Array(h.width * h.height);
        for (let i = 0, o = 0; i < H.length; i++, o += 4) H[i] = (q[o] * 256 + q[o + 1]) / 150 - 260;
        p.H = H;
        p.u.uBN.value = flat(n);
        p.u.uBS.value = flat(s);
        for (const t of Object.values(p.u)) t.value.wrapS = T.ClampToEdgeWrapping;
      })
    );
    B.ready = true;
  };
  /* height at trip distance d and u metres right, or null outside the bowl */
  const find = (n, f, x) => {
    let lo = 0,
      hi = n;
    while (hi - lo > 1) {
      const c = (lo + hi) >> 1;
      if (f(c) <= x) lo = c;
      else hi = c;
    }
    return lo;
  };
  RT.bowlY = (d, u) => {
    const a = mod(d - B.d + LOOP / 2, LOOP) - LOOP / 2;
    if (!B.ready || a < -B.a + 1 || a > B.a - 1 || u > 890) return null;
    const rim = RT.rimOf(B.d + a);
    if (u < rim - 1) return null;
    const p = B.parts[B.fine(a, u, rim) ? 1 : 0],
      ac = j => p.across(rim, j),
      i = find(p.NA, p.along, a),
      j = find(p.NB, ac, u);
    const f = clamp((a - p.along(i)) / (p.along(i + 1) - p.along(i))),
      g = clamp((u - ac(j)) / (ac(j + 1) - ac(j))),
      W = p.NA + 1,
      k = j * W + i,
      H = p.H;
    return (H[k] * (1 - f) + H[k + 1] * f) * (1 - g) + (H[k + W] * (1 - f) + H[k + W + 1] * f) * g + baseY(B.d);
  };

  /* ---------- shader pieces ---------- */
  /* place in the pictures for a spot in the world u metres from the road */
  RT.stack = stack;
  L.pars = `uniform sampler2D uLR,uLC,uLW,uLS; uniform highp sampler2DArray uWA,uWN; uniform float uHour,uSunUp;
  vec2 rtMap(vec3 wp,float u){ return vec2(-wp.z/${LOOP.toFixed(1)},.5+.5*asinh(u/${LA.toFixed(1)})/${LK.toFixed(6)}); }
  /* 1 in sun, 0 while a mountain stands between here and the sun */
  float rtLit(vec2 h){ h=h*16.+5.; return mix(1.,smoothstep(h.x-.11,h.x+.11,uHour)*(1.-smoothstep(h.y-.11,h.y+.11,uHour)),uSunUp); }`;
})();
