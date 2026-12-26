'use strict';
/* sky.js: sun, moon, stars, clouds and how the light changes through the day. */
(() => {
  const { T, clamp, lerp, ss, mod, DEG, TAU, srgb, U, ATMOS, rng } = RT;

  /* hour, zenith, middle sky, horizon, sun glow, sunlight, strength, sky fill, ground fill, fill strength, cloud light, cloud shade, night */
  const KEYS = [
    [0, 0x050a1e, 0x0e1a3c, 0x26325c, 0x000000, 0xa9c0ff, 1.05, 0x3a4c86, 0x1a1c30, 1.25, 0x323d63, 0x121932, 1],
    [4.7, 0x070d26, 0x172449, 0x333e6c, 0x10060a, 0xa9c0ff, 0.95, 0x3e4f88, 0x1c1c30, 1.25, 0x3a4470, 0x171e3a, 1],
    [5.5, 0x1b2b60, 0x575a96, 0xd98f86, 0x5a2c1e, 0xc7a7c9, 0.25, 0x6a74b4, 0x33283a, 1.45, 0xd79a9c, 0x4c4a7c, 0.5],
    [6.3, 0x4470b4, 0xd6aeb2, 0xffcf9e, 0x7a4a24, 0xffae74, 2.2, 0x9fb1e0, 0x7a5a4c, 1.7, 0xffd0a4, 0x9b86a6, 0.05],
    [7.4, 0x3b79c6, 0xa4cbec, 0xf9e4c8, 0x5c4326, 0xffd09c, 3.0, 0xb0c9f0, 0x8c7458, 1.75, 0xfff0dc, 0xa9b6d2, 0],
    [10, 0x2a6cc0, 0x82b9ea, 0xd8e8ef, 0x2e2a1e, 0xffeed4, 3.5, 0xb4d0f4, 0x92805f, 1.8, 0xffffff, 0xb2c3dc, 0],
    [13, 0x2467bd, 0x78b2e8, 0xd0e4ee, 0x201e18, 0xfff5e6, 3.6, 0xb4d2f6, 0x96805e, 1.85, 0xffffff, 0xb4c5de, 0],
    [15.8, 0x2f6fbd, 0x8fbce4, 0xecdfc6, 0x4a3a20, 0xffe6bc, 3.5, 0xb2c8ee, 0x9a7c58, 1.8, 0xfff8ea, 0xaebad2, 0],
    [17.5, 0x4574b6, 0xbec0c2, 0xffd394, 0x8a5a26, 0xffc47c, 3.3, 0xa4b2dc, 0xa06e4c, 1.7, 0xffe0b0, 0x9c98b4, 0],
    [18.6, 0x3f58a0, 0xd99384, 0xffad62, 0xa84c1c, 0xff9650, 3.3, 0xa696c4, 0x9a5c48, 2.1, 0xffb27a, 0x8a7298, 0.02],
    [19.15, 0x2f3d86, 0xc8697e, 0xff8a4e, 0xa83a18, 0xff7440, 2.0, 0x9a80b8, 0x7c4850, 2.05, 0xff9070, 0x6c5890, 0.12],
    [19.7, 0x1b2761, 0x7e4c86, 0xf0705a, 0x6e2418, 0xd87a88, 0.4, 0x7468ac, 0x4c344e, 1.8, 0xd06a7a, 0x443f74, 0.4],
    [20.4, 0x0c1538, 0x33305f, 0x8a4a6c, 0x26080e, 0x9fb0f0, 0.35, 0x4a5494, 0x262038, 1.35, 0x6a4a72, 0x232650, 0.82],
    [21.3, 0x050a1e, 0x101b3e, 0x2c3460, 0x000000, 0xa9c0ff, 1.0, 0x3a4c86, 0x1a1c30, 1.25, 0x343e66, 0x121932, 1],
    [24, 0x050a1e, 0x0e1a3c, 0x26325c, 0x000000, 0xa9c0ff, 1.05, 0x3a4c86, 0x1a1c30, 1.25, 0x323d63, 0x121932, 1]
  ];
  const K = KEYS.map(k =>
    k.map((v, i) => ((i >= 1 && i <= 5) || i === 7 || i === 8 || i === 10 || i === 11 ? srgb(v) : v))
  );
  const now = (RT.light = {
    hour: 12,
    night: 0,
    sunUp: 1,
    lit: [1, 1, 1],
    shade: [0.7, 0.7, 0.8],
    sun: new T.Vector3(),
    dir: new T.Vector3()
  });
  const mixTo = (a, b, t, o) => {
    for (let i = 0; i < 3; i++) o[i] = lerp(a[i], b[i], t);
    return o;
  };

  const sky = (RT.sky = {});
  /* pictures: clouds.webp = each cloud lit from the right, the left and above; clouds2.webp = lit from the front, from behind, by the whole sky (all six grown and lit in 3D,
   see tools); cloudsa.webp = how solid it is; cirrus.webp = combed ice, rows of puffs, thin veil; galaxy.webp = the Milky Way unrolled; moon.webp */
  const flat = (i, o = {}) => {
    const t = new T.Texture(i);
    t.generateMipmaps = true;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    Object.assign(t, o);
    t.needsUpdate = true;
    return t;
  };
  RT.loadSky = async () => {
    const [a, l, b, h, g, m] = await Promise.all(
      ['clouds', 'cloudsa', 'clouds2', 'cirrus', 'galaxy', 'moon'].map(n => RT.image('tex/' + n + '.webp'))
    );
    const X = (sky.tex = {
      uCloudTex: RT.withAlpha(a, l),
      uCloudTex2: flat(b, { flipY: false }),
      uHighTex: flat(h, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 4 }),
      uGalaxy: flat(g),
      uMoonTex: flat(m)
    });
    if (sky.cu) {
      for (const k in X) sky.cu[k].value = X[k];
      sky.clouds.visible = true;
    }
  };
  RT.makeSky = scene => {
    scene.fog = new T.Fog(0xffffff, 1, 10);
    /* dome */
    const cu = (sky.cu = {
      uCloudL: { value: new T.Vector3() },
      uCloudS: { value: new T.Vector3() },
      uSunDisc: { value: 1 },
      uMoon: { value: new T.Vector3(0.4, 0.5, -0.7).normalize() },
      uCloudDir: { value: new T.Vector3(0, 1, 0) },
      uHigh: { value: new T.Vector3(0.8, 0, 0.4) },
      uLand: { value: new T.Vector3(1, 0, 0) },
      uBounce: { value: new T.Vector3() }
    });
    for (const k of ['uCloudTex', 'uCloudTex2', 'uHighTex', 'uGalaxy', 'uMoonTex'])
      cu[k] = { value: sky.tex ? sky.tex[k] : null };
    const dome = (sky.dome = new T.Mesh(
      new T.SphereGeometry(1, 48, 32),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: Object.assign({}, U, cu),
        vertexShader:
          'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.); gl_Position=p.xyww; }',
        fragmentShader:
          ATMOS +
          `
    varying vec3 vD; uniform vec3 uCloudL,uCloudS,uMoon,uHigh; uniform float uSunDisc; uniform sampler2D uHighTex,uGalaxy,uMoonTex;
    void main(){
      vec3 d=normalize(vD); vec3 c=rtSky(d); float s=max(dot(d,uSun),0.);
      /* the dusky band opposite a low sun */
      float low=1.-smoothstep(.0,.28,abs(uSun.y)); float op=max(-dot(normalize(d.xz+1e-4),normalize(uSun.xz+1e-4)),0.);
      c=mix(c,mix(vec3(.93,.60,.68),vec3(.42,.42,.66),rtSs(.10,.0,d.y)),low*op*op*exp(-rtSq((d.y-.11)/.12))*.5*(1.-uNight));
      /* clear air is not even: faint streaks of dust and damp lie along the horizon */
      { float a=atan(d.x,-d.z); float k=textureLod(uNoise,vec2(a*.32,d.y*2.6),0.).r*.6+textureLod(uNoise,vec2(a*.9+.3,d.y*7.),0.).g*.4; c+=(k-.5)*(uHor-uZen)*.20*exp(-rtSq((d.y-.10)/.13))*(1.-.6*uNight); }
      /* the Milky Way, rising ahead from the left of the road */
      if(uNight>.02&&d.y>-.05){
        /* its bright middle hangs 13 degrees up, a little left of the road; the band climbs to the upper right */
        float lon=atan(dot(d,vec3(.5754,.8077,.1271)),dot(d,vec3(-.1018,.2250,-.9690)))*57.29578-38.; float lat=asin(clamp(dot(d,vec3(.8113,-.5446,-.2117)),-1.,1.))*57.29578; vec2 gq=vec2((lon+85.)/170.,.5-lat/42.5);
        vec3 g=gq.x>0.&&gq.x<1.&&gq.y>0.&&gq.y<1.?textureLod(uGalaxy,gq,0.).rgb:vec3(0.); c+=uNight*uNight*smoothstep(-.02,.22,d.y)*(g*g*vec3(.66,.64,.74)+g*vec3(.02,.025,.05)); }
      /* high cloud, painted on a sheet far overhead: combed ice, rows of small puffs, a torn veil */
      if(d.y>.006){ vec2 p=d.xz/(d.y+.105); float near=rtSs(.006,.15,d.y); vec2 sd=normalize(uSun.xz+1e-4); vec2 pr=vec2(p.x*.80-p.y*.60,p.x*.60+p.y*.80);
        vec4 a=texture2D(uHighTex,pr*vec2(.105,.12)+vec2(uTime*.00022,.13)); vec4 f=texture2D(uHighTex,pr*vec2(.36,.44)+vec2(uTime*.00030,.41)); float ice=a.r*(.42+1.75*f.r)+a.r*a.r*.35; float veil=a.b*(.55+.75*f.b)*.62;
        vec2 q=pr.yx*.315+vec2(-uTime*.00026,.37); float cov=smoothstep(.12,.52,textureLod(uNoise,p*.045+vec2(.21,.67),0.).r); vec2 so=vec2(sd.x*.60+sd.y*.80,sd.x*.80-sd.y*.60)*.0046;
        float g0=0.,g1=0.; if(uHigh.y>.01){ vec2 fr=(textureLod(uNoise,q*4.1,0.).rg-.5)*.006; float tiny=texture2D(uHighTex,q*3.1+vec2(.19,.07)).g; g0=texture2D(uHighTex,q+fr).g; g1=texture2D(uHighTex,q+fr+so,1.).g; g0=clamp(g0*(.86+.30*tiny),0.,1.)*cov; g1*=cov; }
        float glow=pow(s,5.)*.75+pow(s,24.)*.8; vec3 L=uCloudL+uGlow*(.35+glow*1.3);
        vec3 vc=mix(mix(uCloudS,L,.58),L,.55*glow+.25); c=mix(c,vc,clamp(veil*uHigh.z,0.,1.)*.72*near);
        c=mix(c,mix(mix(uCloudS,L,.80),L*1.04,clamp(ice*1.3+glow,0.,1.)),clamp(ice*uHigh.x*1.15,0.,.94)*near);
        float rel=clamp(.60+(g0-g1)*1.10,0.,1.2); vec3 pc=mix(uCloudS*.98,L*1.03,clamp(rel*(1.-.34*g0*g0)+glow*.3,0.,1.)); c=mix(c,pc,smoothstep(.0,.80,g0)*uHigh.y*.90*near); }
      /* sun and moon */
      float disc=smoothstep(.99962,.99978,s)*uSunDisc; c=mix(c,mix(vec3(4.2,2.7,1.5),vec3(5.,4.6,3.9),smoothstep(.03,.4,uSun.y)),disc); c+=vec3(1.,.82,.56)*(pow(s,1400.)*1.5+pow(s,220.)*.36)*uSunDisc*smoothstep(-.05,.02,uSun.y+.03);
      float mo=dot(d,uMoon); vec3 mt=normalize(cross(uMoon,vec3(0.,1.,0.))); vec2 mp=vec2(dot(d,mt),dot(d,cross(mt,uMoon)))*64.; float mr=length(mp);
      if(mo>.9&&uNight>.01){ vec3 mn=vec3(mp,sqrt(max(0.,1.-mr*mr))); float day=smoothstep(-.10,.16,dot(mn,normalize(vec3(-.62,-.10,.52)))); float md=1.-smoothstep(.965,1.02,mr); float al=textureLod(uMoonTex,vec2(mp.x,mp.y)*.5+.5,1.).r;
        c=mix(c,c*.35+vec3(1.,.985,.93)*al*al*1.75*day,md*min(1.,uNight*1.3)); }
      c+=vec3(.55,.62,.85)*(pow(max(mo,0.),900.)*.30*(1.-.75*step(mr,1.))+pow(max(mo,0.),60.)*.09)*uNight;
      c+=(texture2D(uNoise,gl_FragCoord.xy/256.).a-.5)/250.;
      gl_FragColor=vec4(c,0.); /* open sky is marked so the sun can reach past things in front of it */
    }`
      })
    ));
    dome.frustumCulled = false;
    dome.renderOrder = 50;
    dome.matrixAutoUpdate = false;
    scene.add(dome);

    /* stars as points so they stay crisp */
    {
      const r = rng(5),
        n = 2600,
        p = [],
        a = [];
      for (let i = 0; i < n; i++) {
        const y = Math.pow(r(), 0.8),
          t = r() * TAU,
          q = Math.sqrt(1 - y * y);
        p.push(q * Math.cos(t), y, q * Math.sin(t));
        const m = Math.pow(r(), 6);
        a.push(1.0 + m * 3.6, r() * 40, 0.22 + 0.5 * r() + 0.28 * m, r());
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.setAttribute('aS', new T.Float32BufferAttribute(a, 4));
      const m = (sky.starMat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: Object.assign({ uPR: { value: 1 } }, U),
        fog: false,
        vertexShader:
          'attribute vec4 aS; varying float vB; varying float vH; uniform float uTime,uNight,uPR; void main(){ vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.); gl_Position=p.xyww; vB=aS.z*(.78+.22*sin(uTime*(1.+aS.w*2.)+aS.y))*uNight*smoothstep(.0,.16,position.y); vH=aS.w; gl_PointSize=aS.x*uPR; }',
        fragmentShader:
          'varying float vB; varying float vH; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(mix(vec3(.75,.84,1.),vec3(1.,.90,.74),step(.72,vH)),vB*(1.-smoothstep(.12,.5,r))); }'
      }));
      const s = (sky.stars = new T.Points(g, m));
      s.frustumCulled = false;
      s.renderOrder = -9;
      s.matrixAutoUpdate = false;
      scene.add(s);
    }

    /* cumulus: clouds grown and lit in 3D, each kept as six pictures with the light coming from one side at a time. Mixing the six by where the sun stands, seen from the
     cloud, lights them correctly at any hour, bright rims against the sun included. Their flat bases lie on one level about 2 km up, 3 to 60 km away,
     so they shrink and crowd together towards the horizon. Each state has its own sky: iD says how much of a cloud shows in Colorado, Utah and Arizona. */
    {
      const CELL = [
        [0, 0, 1024, 512],
        [1024, 0, 1024, 512],
        [0, 512, 640, 768],
        [640, 512, 640, 768],
        [1280, 512, 768, 384],
        [1280, 896, 768, 384]
      ];
      for (let i = 0; i < 11; i++) CELL.push([512 * (i % 4), 1280 + 256 * (i >> 2), 512, 256]);
      const BANK = 0,
        TOWER = 2,
        BELOW = 4,
        FAIR = 6,
        RAG = 14,
        r = rng(77),
        L = [],
        all = [1, 1, 1],
        co = [1, 0, 0],
        ut = [0, 1, 0],
        az_ = [0, 0, 1];
      /* each cloud tries a few places in its stretch of sky and takes the one where it hides the least of the others */
      const put = (kind, a0, a1, D0, D1, w0, w1, on, alt = 1.9) => {
        const c = CELL[kind],
          low = kind >= BELOW && kind < FAIR ? 0.26 : 0.1;
        let best = null;
        const flip = r() < 0.5 ? -1 : 1,
          sp = r(),
          kk = r();
        for (let t = 0; t < 14; t++) {
          const az = lerp(a0, a1, r()),
            D = lerp(D0, D1, r()),
            w = lerp(w0, w1, r()),
            h = (w * c[3]) / c[2],
            hw = (w / D) * 24,
            y0 = ((alt - low * h) / D) * 57.3,
            y1 = ((alt + (1 - low) * h) / D) * 57.3;
          let bad = r() * 0.05;
          for (const o of L) {
            if (on[0] * o.on[0] + on[1] * o.on[1] + on[2] * o.on[2] < 0.3) continue;
            const da = Math.abs(mod(az - o.az / DEG + 180, 360) - 180),
              ox = Math.max(0, hw + o.hw - da) / Math.min(hw, o.hw),
              oy = Math.max(0, Math.min(y1, o.y1) - Math.max(y0, o.y0)) / Math.min(y1 - y0, o.y1 - o.y0);
            bad +=
              Math.min(2, ox) * Math.min(1, oy) * (Math.min(D, o.D) > 30 ? 0.5 : 1) +
              (Math.abs(y0 - o.y0) < 1.2 ? 0.25 * Math.min(2, ox) : 0);
          }
          if (!best || bad < best.bad)
            best = {
              bad,
              kind,
              az: az * DEG,
              D,
              w,
              h,
              hw,
              y0,
              y1,
              on,
              alt,
              low,
              flip,
              sp: (0.00022 + 0.00022 * sp) * Math.min(1.4, 14 / D),
              k: kk
            };
        }
        L.push(best);
      };
      /* Colorado: heaped banks over the mountains, a growing tower here and there, a few close overhead */
      for (let i = 0; i < 6; i++) {
        const t = i % 3 === 1;
        put(t ? TOWER + ((i >> 1) % 2) : BANK + (i % 2), i * 60 - 12, i * 60 + 44, 18, 31, t ? 7 : 11, t ? 9 : 16, co);
      }
      /* Utah: a couple of banks far off, then small fair-weather clouds lined up along the wind */
      for (let i = 0; i < 3; i++) put(BANK + (i % 2), [-34, 90, 206][i], [-14, 120, 240][i], 26, 33, 11, 14, ut, 2.0);
      /* Arizona: open sky with a few great towers standing far off over the desert */
      for (let i = 0; i < 7; i++)
        put(
          TOWER + (i % 2),
          [-36, 9, 42, 112, 170, 232, 286][i],
          [-24, 21, 58, 130, 196, 256, 310][i],
          31,
          46,
          9.5,
          14,
          az_,
          2.3
        );
      for (let i = 0; i < 7; i++)
        put(
          i % 3 ? FAIR + ((i * 3 + 1) % 8) : BANK + (i % 2),
          [-58, -16, 24, 66, 132, 196, 260][i],
          [-38, 6, 44, 92, 164, 230, 290][i],
          24,
          36,
          i % 3 ? 5 : 13,
          i % 3 ? 7.5 : 17,
          az_,
          2.3
        );
      for (let i = 0; i < 12; i++) put(FAIR + ((i * 5) % 8), i * 30 - 6, i * 30 + 26, 9, 20, 3.0, 5.2, co);
      for (let k = 0; k < 5; k++)
        for (let i = 0; i < 5; i++) {
          const x = (k - 2) * 7.5 + 2.4 * (r() - 0.5),
            z = -20 + i * 9.5 + 5 * r() + (k & 1) * 4,
            D = Math.hypot(x, z),
            q = Math.atan2(x, -z) / DEG;
          if (D < 4.4 || D > 32) continue;
          put(
            (i + k) % 4 === 3 ? RAG + ((i + k * 3) % 3) : FAIR + ((i * 3 + k * 5) % 8),
            q - 7,
            q + 7,
            D * 0.92,
            D * 1.08,
            2.2 + D * 0.04,
            4.1 + D * 0.04,
            ut,
            2.0
          );
        }
      for (let i = 0; i < 6; i++) {
        const b = i % 2;
        put(
          b ? BELOW + ((i >> 1) % 2) : RAG + (i % 3),
          [40, 94, 150, 198, 246, 296][i],
          [70, 130, 186, 234, 284, 324][i],
          3.6,
          5.2,
          b ? 2.7 : 1.3,
          b ? 3.5 : 1.8,
          [1, 0.55, 0]
        );
      }
      for (let i = 0; i < 6; i++) put(RAG + (i % 3), i * 60 - 4, i * 60 + 44, 8, 15, 2.1, 3.3, az_, 2.3);
      /* far rows along the horizon, everywhere */
      for (let i = 0; i < 26; i++)
        put((i * 5) % 3 ? FAIR + ((i * 3) % 8) : BANK + (i % 2), i * 13.85 - 4, i * 13.85 + 12, 34, 60, 6, 13, all);
      L.sort((a, b) => b.D - a.D);
      const g = new T.InstancedBufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.instanceCount = L.length;
      const A = [],
        B = [],
        C = [],
        E = [];
      for (const o of L) {
        const c = CELL[o.kind];
        A.push(o.az, o.D, o.w, o.h);
        B.push(o.flip, o.sp, o.alt, o.k);
        C.push((c[0] + 1) / 2048, (c[1] + 1) / 2048, (c[2] - 2) / 2048, (c[3] - 2) / 2048);
        E.push(o.on[0], o.on[1], o.on[2], o.low);
      }
      [
        ['iA', A],
        ['iB', B],
        ['iC', C],
        ['iD', E]
      ].forEach(([k, v]) => g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(v), 4)));
      const m = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        uniforms: Object.assign({}, U, cu),
        vertexShader: `attribute vec4 iA,iB,iC,iD; varying vec2 vT; varying vec3 vD,vL; varying vec3 vK; uniform float uTime,uNight; uniform vec3 uCloudDir,uLand;
        void main(){ float show=dot(iD.xyz,uLand); float a=iA.x+uTime*iB.y; vec3 f=vec3(sin(a),0.,-cos(a)),r=vec3(cos(a),0.,sin(a)); vec3 mid=f*iA.y+vec3(0.,iB.z+iA.w*(.5-iD.w),0.); vec3 v=normalize(mid),u=cross(r,v);
          vec3 w=mid+r*position.x*iA.z+u*(position.y-.5)*iA.w; w/=iA.y; vD=w; vT=iC.xy+vec2(position.x*iB.x+.5,1.-position.y)*iC.zw; vL=vec3(dot(uCloudDir,r)*iB.x,dot(uCloudDir,u),-dot(uCloudDir,v));
          vK=vec3(1.-exp(-iA.y/46.),clamp(show*1.15-smoothstep(.5,.95,uNight)*(.35+.65*fract(iB.w*7.7)),0.,1.),(position.y-iD.w)/(1.-iD.w)); vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(w*100.,1.); gl_Position=vK.y>.003?p.xyww:vec4(2.,2.,2.,1.); }`,
        fragmentShader:
          ATMOS +
          `varying vec2 vT; varying vec3 vD,vL; varying vec3 vK; uniform sampler2D uCloudTex,uCloudTex2; uniform vec3 uCloudL,uCloudS,uBounce;
        void main(){ vec4 t=texture2D(uCloudTex,vT); if(t.a<.004) discard; vec3 b=texture2D(uCloudTex2,vT).rgb; vec3 d=normalize(vD); vec3 A=t.rgb*t.rgb*1.6,B=b*b*1.6; vec3 q=vL*vL; q/=q.x+q.y+q.z;
          float soft=texture2D(uCloudTex,vT,3.).a; float thin=1.-soft; float a=t.a*mix(smoothstep(1.-vK.y,1.6-vK.y*1.6+.001,soft+.25),1.,vK.y);
          float amb=min(B.b,1.2); float L=q.x*(vL.x>0.?A.r:A.g)+q.y*(vL.y>0.?A.b:.34+.3*B.b)+q.z*(vL.z>0.?B.r:B.g); float s=max(dot(d,uSun),0.);
          /* low sunlight has come further through the air to the base than to the top */
          float lowS=1.-smoothstep(.02,.34,uSun.y); vec3 lit=uCloudL*mix(vec3(1.),mix(vec3(1.02,.80,.66),vec3(1.03,1.06,1.10),smoothstep(-.05,.75,vK.z)),lowS*.75*(1.-uNight));
          vec3 c=lit*L+uCloudS*(.50+.55*amb)*.62; c+=uBounce*(1.-smoothstep(.0,.42,vK.z))*(.55+.45*amb);
          float back=q.z*step(vL.z,0.); c+=(uGlow*1.2+uCloudL*.22)*B.g*back*(pow(s,3.)*.55+1.6*pow(s,14.)); c+=uGlow*(pow(s,5.)*(.20+.55*thin)+.6*pow(s,60.)*thin);
          c=mix(c,.7+(1.-exp(-(c-.7)*2.6))*.32,step(.7,c));
          c=mix(c,rtHaze(d),vK.x*.74*rtSs(.40,.0,d.y)); c=mix(c,rtSky(d),rtSs(.045,.004,d.y)*.55); gl_FragColor=vec4(c,a*smoothstep(.002,.022,d.y)); }`
      });
      const c = (sky.clouds = new T.Mesh(g, m));
      c.frustumCulled = false;
      c.renderOrder = -8;
      c.matrixAutoUpdate = false;
      c.visible = !!cu.uCloudTex.value;
      scene.add(c);
    }

    sky.sun = new T.DirectionalLight(0xffffff, 3);
    sky.hemi = new T.HemisphereLight(0xffffff, 0x888888, 1.6);
    scene.add(sky.sun, sky.sun.target, sky.hemi);
  };

  RT.setShadows = (size, half = 62) => {
    const l = sky.sun;
    l.castShadow = size > 0;
    if (!size) return;
    const c = l.shadow.camera;
    c.left = c.bottom = -half;
    c.right = c.top = half;
    c.near = 1;
    c.far = 520;
    c.updateProjectionMatrix();
    l.shadow.mapSize.set(size, size);
    l.shadow.bias = -0.0009;
    l.shadow.normalBias = 0.05;
    l.shadow.radius = 1.6;
    sky.half = half;
    sky.size = size;
    if (l.shadow.map) {
      l.shadow.map.dispose();
      l.shadow.map = null;
    }
  };

  /* the sky changes with the land: which clouds stand in it, and how much ice, how many rows of puffs and how much veil lie high above */
  const HIGH = [
    [0.85, 0.0, 0.4],
    [1.0, 0.3, 0.22],
    [0.8, 0.85, 0.3]
  ];
  RT.skyOver = d => {
    now.d = d;
    const S = RT.SEG,
      x = mod(d, RT.LOOP);
    let i = x < S[2] ? 0 : x < S[4] ? 1 : 2;
    const e = [S[0], S[2], S[4], S[7]];
    const l = sky.cu.uLand.value,
      w = [0, 0, 0];
    w[i] = 1;
    const n = (i + 1) % 3,
      p = (i + 2) % 3,
      R = 700;
    const a = clamp((x - e[i]) / R),
      b = clamp((e[i + 1] - x) / R);
    if (a < 1) {
      w[i] = 0.5 + 0.5 * a;
      w[p] = 1 - w[i];
    } else if (b < 1) {
      w[i] = 0.5 + 0.5 * b;
      w[n] = 1 - w[i];
    }
    for (let k = 0; k < 3; k++) w[k] = w[k] * w[k] * (3 - 2 * w[k]);
    l.set(w[0], w[1], w[2]);
    const h = sky.cu.uHigh.value;
    h.set(0, 0, 0);
    for (let k = 0; k < 3; k++) {
      h.x += w[k] * HIGH[k][0];
      h.y += w[k] * HIGH[k][1];
      h.z += w[k] * HIGH[k][2];
    }
    const q = 1 - 0.45 * now.night;
    h.multiplyScalar(q);
    h.y *= 1 - 0.55 * now.night;
  };
  const azAt = RT.curve(
    [
      [4, 100],
      [6.2, 130],
      [12.7, 204],
      [16.9, 260],
      [18.3, 293],
      [19.2, 320],
      [21, 350]
    ],
    1e6
  );
  const tmp = [0, 0, 0],
    a = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    rt = new T.Vector3(),
    u2 = new T.Vector3();
  /* hour of day, plus the point the shadows should be sharp around */
  /* the sun comes up behind on the right, passes behind, and goes down ahead on the left. Gives its height in degrees, and the way to it in o */
  const sunAt = (h, o) => {
    const f = (h - 6.2) / 13,
      el = f > -0.12 && f < 1.12 ? Math.sin(Math.PI * f) * 61 : -20,
      az = azAt(clamp(h, 4, 21)) * DEG;
    o.set(Math.sin(az) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az) * Math.cos(el * DEG));
    return el;
  };
  /* when and from which side a car that stands here looks its best: with the sun on its nose and on the side you see, and no mountain in the way */
  RT.bestLight = (d, phi) => {
    const sn = Math.sin(phi),
      cs = Math.cos(phi),
      lit = [0, 0, 0],
      best = { hour: 15, side: -1 };
    let top = -9;
    RT.landShade(d, 0, lit);
    for (let h = 8; h < 17.9; h += 0.3) {
      sunAt(h, a);
      const nose = Math.min(a.x * sn - a.z * cs, 0.55),
        dark = h < lit[0] / 16 + 5.3 || h > lit[2] / 16 + 4.7 ? 2 : 0;
      for (const side of [-1, 1]) {
        const k = Math.min(side * (a.x * cs + a.z * sn), 0.75) + 0.9 * nose - dark - 0.06 * side;
        if (k > top) {
          top = k;
          best.hour = h;
          best.side = side;
        }
      }
    }
    return best;
  };
  RT.setHour = (hour, focus) => {
    const h = mod(hour, 24);
    let i = 0;
    while (i < K.length - 2 && h >= K[i + 1][0]) i++;
    const p = K[i],
      q = K[i + 1],
      t = clamp((h - p[0]) / (q[0] - p[0]));
    const v3 = (n, o) => {
      mixTo(p[n], q[n], t, tmp);
      o.set(tmp[0], tmp[1], tmp[2]);
    };
    v3(1, U.uZen.value);
    v3(2, U.uMid.value);
    v3(3, U.uHor.value);
    v3(4, U.uGlow.value);
    v3(10, sky.cu.uCloudL.value);
    v3(11, sky.cu.uCloudS.value);
    now.hour = h;
    now.night = U.uNight.value = lerp(p[12], q[12], t);
    const el = sunAt(h, a);
    U.uSun.value.copy(a);
    now.sun.copy(a);
    now.sunUp = U.uSunUp.value = ss(-3, 2, el);
    U.uHour.value = h;
    sky.cu.uSunDisc.value = ss(-1.6, -0.2, el);
    RT.skyOver(focus ? -focus.z : now.d || 0);
    /* moonlight takes over once the sun is well down */
    const moon = el < -3.2 || el === -20;
    if (moon) a.copy(sky.cu.uMoon.value);
    else {
      const m = Math.sin(5.5 * DEG);
      if (a.y < m) {
        a.y = m;
        a.normalize();
      }
    }
    now.dir.copy(a);
    const I = lerp(p[6], q[6], t);
    mixTo(p[5], q[5], t, tmp);
    sky.sun.color.setRGB(tmp[0], tmp[1], tmp[2], T.SRGBColorSpace);
    sky.sun.intensity = I;
    mixTo(p[7], q[7], t, tmp);
    sky.hemi.color.setRGB(tmp[0], tmp[1], tmp[2], T.SRGBColorSpace);
    mixTo(p[8], q[8], t, tmp);
    sky.hemi.groundColor.setRGB(tmp[0], tmp[1], tmp[2], T.SRGBColorSpace);
    sky.hemi.intensity = lerp(p[9], q[9], t);
    U.uCloudSh.value = 0.62 * (1 - now.night) * ss(4, 22, el);
    /* what the ground throws back up onto the flat bases: warm over red rock, green-grey over forest */
    {
      const l = sky.cu.uLand.value,
        k = 0.17 * now.sunUp * (1 - now.night) * ss(-2, 30, el);
      sky.cu.uBounce.value.set(
        (0.46 * l.x + 0.95 * l.y + 0.9 * l.z) * k,
        (0.48 * l.x + 0.62 * l.y + 0.58 * l.z) * k,
        (0.4 * l.x + 0.44 * l.y + 0.42 * l.z) * k
      );
    }
    now.warm = [sky.sun.color.r ** 0.4545, sky.sun.color.g ** 0.4545, sky.sun.color.b ** 0.4545];
    now.dusk = ss(15, 1, Math.abs(el - 2)) * now.sunUp;
    mixTo(p[10], q[10], t, now.lit);
    mixTo(p[11], q[11], t, now.shade);
    U.uCloudT.value.set(now.lit[0], now.lit[1], now.lit[2]);
    /* light coming back up off the ground, for shiny things to mirror */
    if (RT.dustNow) {
      const s = sky.sun,
        k = (Math.max(a.y, 0) * I * 0.24 + 0.1 * sky.hemi.intensity) * (1 - 0.6 * now.night);
      U.uGround.value.set(
        RT.dustNow[0] * s.color.r * k * 1.1,
        RT.dustNow[1] * s.color.g * k * 1.1,
        RT.dustNow[2] * s.color.b * k * 1.1
      );
    }
    if (focus) {
      // hold the shadow map to its own pixel grid so edges do not crawl
      const s = sky.sun;
      if (sky.size) {
        rt.crossVectors(up, a).normalize();
        u2.crossVectors(a, rt);
        const g = (2 * sky.half) / sky.size,
          x = Math.round(focus.dot(rt) / g) * g,
          y = Math.round(focus.dot(u2) / g) * g,
          z = focus.dot(a);
        s.target.position.set(0, 0, 0).addScaledVector(rt, x).addScaledVector(u2, y).addScaledVector(a, z);
      } else s.target.position.copy(focus);
      s.position.copy(s.target.position).addScaledVector(a, 260);
      s.target.updateMatrixWorld();
    }
    sky.cu.uCloudDir.value.copy(now.sun).lerp(sky.cu.uMoon.value, now.night).normalize();
    /* everything else that follows the light: glitter on water, wet road, what shiny things see around them */
    RT.stepWet(RT.car ? RT.car.d : 0);
    RT.tickWater();
    RT.stepAround();
  };
})();
