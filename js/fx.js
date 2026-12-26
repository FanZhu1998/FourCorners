'use strict';
/* fx.js: the last step of every frame. The world is drawn into a picture first; then bright things glow, low sun reaches past
   whatever stands in front of it, and the colours are finished before it goes to the screen. */
(() => {
  const { T, U, clamp, ss, ATMOS } = RT;
  const FX = (RT.fx = { level: 2, on: false }); /* 2 everything, 1 glow only, 0 colour only */

  const quadV = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
  const pass = (frag, uni) =>
    new T.ShaderMaterial({
      vertexShader: quadV,
      fragmentShader: 'varying vec2 vU; uniform sampler2D tA; uniform vec2 uPx;\n' + frag,
      uniforms: Object.assign({ tA: { value: null }, uPx: { value: new T.Vector2() } }, uni || {}),
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      fog: false
    });

  const mats0 = { sun: { value: new T.Vector3() } };
  let R,
    main,
    small = [],
    big = [],
    beam = [],
    mats,
    scene,
    cam,
    tri,
    w = 0,
    h = 0;
  const S = new T.Vector3(),
    V = new T.Vector3();
  FX.start = r => {
    R = r;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    tri = new T.Mesh(g);
    tri.frustumCulled = false;
    tri.matrixAutoUpdate = false;
    scene = new T.Scene();
    scene.add(tri);
    scene.matrixWorldAutoUpdate = false;
    cam = new T.Camera();
    mats = {
      /* keep only what is bright; alpha keeps how much open sky is there, for the sun beams */
      bright: pass(
        `uniform float uTh; uniform vec3 uSunP; uniform float uAsp; vec4 g(vec2 o){ vec4 c=texture2D(tA,vU+o*uPx); float m=max(c.r,max(c.g,c.b)); float k=max(m-uTh,0.); k=k*k/(k*k+.02*k+.0004)*k/max(m,.001); return vec4(c.rgb*k,1.-c.a); }
      void main(){ vec4 c=(g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.25; vec2 d=(vU-uSunP.xy)*vec2(uAsp,1.); float r=length(d); c.a*=(.55*exp(-r*r*7.)+.45*exp(-r*r*70.))*uSunP.z; gl_FragColor=c; }`,
        { uTh: { value: 0.8 }, uSunP: { value: new T.Vector3() }, uAsp: { value: 1 } }
      ),
      down: pass(
        'void main(){ gl_FragColor=(texture2D(tA,vU+vec2(-1.,-1.)*uPx)+texture2D(tA,vU+vec2(1.,-1.)*uPx)+texture2D(tA,vU+vec2(-1.,1.)*uPx)+texture2D(tA,vU+vec2(1.,1.)*uPx))*.25; }'
      ),
      /* the next size down, spread softly, laid over this size */
      up: pass(
        'uniform sampler2D tB; uniform vec2 uMix; void main(){ vec3 c=texture2D(tA,vU).rgb*4.; c+=(texture2D(tA,vU+vec2(uPx.x,0.)).rgb+texture2D(tA,vU-vec2(uPx.x,0.)).rgb+texture2D(tA,vU+vec2(0.,uPx.y)).rgb+texture2D(tA,vU-vec2(0.,uPx.y)).rgb)*2.; c+=texture2D(tA,vU+uPx).rgb+texture2D(tA,vU-uPx).rgb+texture2D(tA,vU+vec2(uPx.x,-uPx.y)).rgb+texture2D(tA,vU+vec2(-uPx.x,uPx.y)).rgb; gl_FragColor=vec4(texture2D(tB,vU).rgb*uMix.x+c/16.*uMix.y,1.); }',
        { tB: { value: null }, uMix: { value: new T.Vector2(1, 1) } }
      ),
      /* pulls the open sky near the sun outwards along straight lines */
      beams: pass(
        `uniform vec3 uSunP; uniform float uLen; uniform vec2 uCh; void main(){ vec2 st=(uSunP.xy-vU)*uLen/9.; vec2 p=vU+st*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); float a=0.,k=1.,t=0.; for(int i=0;i<9;i++){ vec4 c=texture2D(tA,p); a+=dot(c.xw,uCh)*k; t+=k; k*=.93; p+=st; } gl_FragColor=vec4(a/t,0.,0.,1.); }`,
        { uSunP: mats0.sun, uLen: { value: 0.5 }, uCh: { value: new T.Vector2(0, 1) } }
      ),
      last: pass(
        `uniform sampler2D tB,tC,uNoise; uniform float uBloom,uAsp,uNight,uTime,uFade; uniform vec3 uRay,uLift,uGain;
      void main(){ vec3 c=texture2D(tA,vU).rgb;
      #ifdef GLOW
        vec3 b=texture2D(tB,vU).rgb*uBloom; c=1.-(1.-min(c,1.))*(1.-clamp(b,0.,.9));
      #endif
      #ifdef BEAMS
        float s=texture2D(tC,vU).r; c=1.-(1.-min(c,1.))*(1.-clamp(uRay*s,0.,.85));
      #endif
        float l=dot(c,vec3(.27,.62,.11)); c=mix(vec3(l),c,1.09); c=mix(c,c*c*(3.-2.*c),.16); c=c*uGain+uLift*(1.-l)*(1.-l);
        vec2 q=(vU-.5)*vec2(min(uAsp,1.),min(1./uAsp,1.)); q=vU-.5; float v=dot(q,q)*2.; c*=1.-.20*v*v-.07*v;
        c+=(texture2D(uNoise,(gl_FragCoord.xy+floor(mod(uTime*31.,7.))*37.)/256.).a-.5)/260.;
        gl_FragColor=vec4(c*uFade,1.); }`,
        {
          tB: { value: null },
          tC: { value: null },
          uNoise: U.uNoise,
          uTime: U.uTime,
          uNight: U.uNight,
          uBloom: { value: 0.5 },
          uAsp: { value: 1 },
          uFade: { value: 1 },
          uRay: { value: new T.Vector3() },
          uLift: { value: new T.Vector3() },
          uGain: { value: new T.Vector3(1, 1, 1) }
        }
      )
    };
    FX.set(FX.level);
  };
  FX.set = l => {
    FX.level = l;
    if (!mats) return;
    mats.last.defines = Object.assign({}, l > 0 ? { GLOW: 1 } : {}, l > 1 ? { BEAMS: 1 } : {});
    mats.last.needsUpdate = true;
  };

  const target = (a, b, o) => {
    const t = new T.WebGLRenderTarget(
      Math.max(1, Math.round(a)),
      Math.max(1, Math.round(b)),
      Object.assign(
        {
          depthBuffer: false,
          stencilBuffer: false,
          minFilter: T.LinearFilter,
          magFilter: T.LinearFilter,
          generateMipmaps: false
        },
        o
      )
    );
    return t;
  };
  const drop = () => {
    for (const t of [main, ...small, ...big, ...beam]) t && t.dispose();
    main = null;
    small = [];
    big = [];
    beam = [];
  };
  const fit = () => {
    R.getDrawingBufferSize(V);
    if (main && V.x === w && V.y === h) return;
    drop();
    w = V.x;
    h = V.y;
    const gl = R.getContext(),
      half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'),
      type = half ? T.HalfFloatType : T.UnsignedByteType;
    main = target(w, h, {
      depthBuffer: true,
      samples: Math.min(w * h > 2.5e6 ? 2 : 4, gl.getParameter(gl.MAX_SAMPLES) || 0)
    });
    for (let i = 0, k = 4; i < 5; i++, k *= 2) {
      small.push(target(w / k, h / k, { type }));
      if (i < 4) big.push(target(w / k, h / k, { type }));
    }
    beam = [target(w / 6, h / 6, { type }), target(w / 6, h / 6, { type })];
  };
  const run = (m, from, to) => {
    m.uniforms.tA.value = from.texture;
    m.uniforms.uPx.value.set(1 / from.width, 1 / from.height);
    tri.material = m;
    R.setRenderTarget(to || null);
    R.render(scene, cam);
  };

  const eye = new T.Vector3();
  FX.render = (world, view) => {
    fit();
    const auto = R.autoClear;
    R.setRenderTarget(main);
    R.render(world, view);
    R.autoClear = false;
    const L = RT.light,
      night = U.uNight.value,
      u = mats.last.uniforms;
    if (FX.level > 0) {
      /* where the sun is on the picture, and how much it should reach past things */
      const s = mats0.sun.value;
      S.copy(U.uSun.value);
      eye.setFromMatrixPosition(view.matrixWorld);
      V.copy(S).multiplyScalar(1000).add(eye).project(view);
      const ahead = S.dot(view.getWorldDirection(eye));
      s.set(V.x * 0.5 + 0.5, V.y * 0.5 + 0.5, 0);
      const off = Math.max(Math.abs(V.x), Math.abs(V.y));
      const pw = ahead > 0.05 ? ss(1.9, 1.05, off) * ss(0.05, 0.3, ahead) * L.sunUp * (1 - night) : 0;
      s.z = 1;
      const rays = FX.level > 1 && pw > 0.01;
      mats.bright.uniforms.uSunP.value.set(s.x, s.y, rays ? 1 : 0);
      mats.bright.uniforms.uAsp.value = w / h;
      mats.bright.uniforms.uTh.value = 0.84 - 0.2 * night;
      run(mats.bright, main, small[0]);
      for (let i = 1; i < 5; i++) run(mats.down, small[i - 1], small[i]);
      const up = mats.up.uniforms;
      let from = small[4];
      const wt = [0.35, 0.75, 1, 1];
      for (let i = 3; i >= 0; i--) {
        up.tB.value = small[i].texture;
        up.uMix.value.set(wt[i], i === 3 ? 1.1 : 1);
        run(mats.up, from, big[i]);
        from = big[i];
      }
      u.tB.value = big[0].texture;
      u.uBloom.value = 0.3 + 0.26 * night;
      if (rays) {
        const b = mats.beams.uniforms;
        b.uCh.value.set(0, 1);
        b.uLen.value = 0.62;
        run(mats.beams, small[1], beam[0]);
        b.uCh.value.set(1, 0);
        b.uLen.value = 0.62 / 8;
        run(mats.beams, beam[0], beam[1]);
        u.tC.value = beam[1].texture;
        const low = ss(0.95, 0.12, S.y),
          c = L.warm || [1, 0.8, 0.55],
          k = pw * (0.16 + 0.52 * low);
        u.uRay.value.set(c[0] * k, c[1] * k, c[2] * k);
      } else {
        u.uRay.value.set(0, 0, 0);
        u.tC.value = beam[1].texture;
      }
    }
    /* shadows lean blue, more so at dusk */
    const dusk = L.dusk || 0;
    u.uLift.value.set(-0.004 + 0.01 * dusk, -0.002, 0.012 + 0.014 * dusk);
    u.uGain.value.set(1.012, 1.004, 0.992);
    u.uAsp.value = w / h;
    run(mats.last, main, null);
    R.autoClear = auto;
  };
  FX.dispose = drop;
})();
