'use strict';
/* fx.js: the last steps of every frame. The world is drawn into a picture that keeps real brightness: a headlight in it can be fifty times brighter than white paper.
   Then sun and lamps light up the air itself, very bright things glow and streak like in a film lens, and the whole picture is graded and printed onto the screen like film. */
(() => {
  const { T, U, clamp, ss, lerp, ATMOS } = RT;
  /* level: 3 everything, 2 the same with fewer steps, 1 glow and colour, 0 only colour. k: the world is drawn at this share of the screen's own dots, across and down, and sharpened on the way to the screen (pace.js) */
  const FX = (RT.fx = { level: 3, top: 3, hdr: false, eye: 1, k: 1 });

  const flatV = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
  /* vRay is the line of sight through each dot, one metre deep */
  const rayV =
    'varying vec2 vU; varying vec3 vRay; uniform mat4 uPi,uVi; void main(){ vU=position.xy*.5+.5; vec4 p=uPi*vec4(position.xy,1.,1.); vec3 v=p.xyz/p.w; vRay=mat3(uVi)*(v/-v.z); gl_Position=vec4(position.xy,0.,1.); }';
  const pass = (frag, uni, vert) =>
    new T.ShaderMaterial({
      vertexShader: vert || flatV,
      fragmentShader: 'varying vec2 vU; uniform mediump sampler2D tA; uniform vec2 uPx;\n' + frag,
      uniforms: Object.assign({ tA: { value: null }, uPx: { value: new T.Vector2() } }, uni || {}),
      depthTest: false,
      depthWrite: false,
      blending: T.NoBlending,
      toneMapped: false,
      fog: false
    });
  const V2 = (a = 0, b = 0) => ({ value: new T.Vector2(a, b) }),
    V3 = (a = 0, b = 0, c = 0) => ({ value: new T.Vector3(a, b, c) }),
    V4 = (a = 0, b = 0, c = 0, d = 0) => ({ value: new T.Vector4(a, b, c, d) }),
    F1 = (v = 0) => ({ value: v });

  let R,
    main,
    air = [],
    ray = [],
    down = [],
    up = [],
    streak = [],
    film,
    mats,
    airs,
    lasts,
    scene,
    cam,
    tri,
    w = 0,
    h = 0;

  /* ---------- light in the air ---------- */
  /* lamps that show in the air: where they are, how strong, which way they point and how wide (cosine). car.js and trains.js fill them in */
  const LAMPS = 3;
  FX.lamps = Array.from({ length: LAMPS }, () => ({
    p: new T.Vector4(),
    d: new T.Vector4(0, 0, -1, 0.9)
  }));
  const seen = {
    tD: { value: null },
    uPi: { value: new T.Matrix4() },
    uVi: { value: new T.Matrix4() },
    uNF: V2(0.3, 12000)
  };
  /* metres straight ahead, from what the depth picture holds. Without the word highp some phones would round it off */
  const DEPTH =
    'uniform highp sampler2D tD; uniform vec2 uNF; float rtFar(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); }\n';
  const AIR =
    () => `${ATMOS} varying vec3 vRay; ${DEPTH} ${RT.shadows.glsl()} uniform vec4 uAir,uMist; uniform vec3 uLit; uniform float uShafts; uniform vec4 uLP[${LAMPS}],uLD[${LAMPS}]; uniform float uLampOn;
  /* 1 where the sun gets to, 0 behind a tree, a cliff or the car */
  float rtSunAt(vec3 p){ if(uShK.w<.5) return 1.; vec3 s=(uShM*vec4(p,1.)).xyz; vec2 e=smoothstep(vec2(0.),vec2(.1),min(s.xy,1.-s.xy)); float k=e.x*e.y; if(k<=0.) return 1.; return mix(1.,rtHid(uShA,vec3(s.xy,s.z-.0012)),k); }
  /* Neighbours look at different depths, so the noise has to be read at a fixed sharpness (textureLod), or squares of dots would show.
     how thick the air is: clear haze everywhere, and mist that lies low and drifts in torn sheets */
  float rtThick(vec3 p){ float h=p.y-uMist.x; float n=textureLod(uNoise,p.xz*.0105+uTime*vec2(.0035,.0012),1.).g*.62+textureLod(uNoise,p.xz*.034+vec2(p.y*.012-uTime*.004,uTime*.003),1.5).r*.38; return uAir.x*exp(-max(h,0.)*.012)+uAir.y*exp(h>0.?-h*uAir.z:h*.09)*rtSs(.34,.66,n+uMist.y)*(.2+1.5*n); }
  void main(){
    float z=texture2D(tD,vU).r,sky=step(.99999,z),far=sky>.5?9000.:rtFar(z); float len=length(vRay); vec3 d=vRay/len; float D=far*len;
    /* neighbours start at different depths, nine to a square, and the next pass evens them out */
    vec2 g=mod(floor(gl_FragCoord.xy),3.); float j=(mod((g.x+g.y*3.)*4.,9.)+.5)/9.;
    float mu=max(dot(d,uLit),0.),m2=mu*mu,ph=.26+.42*m2+.95*m2*m2*m2+1.1*pow(mu,40.);
    float end=min(D,uAir.w),T=1.,sun=0.,lamp=0.,t0=0.;
    /* by day the mist keeps a little away from the camera, so what is close stays crisp and the rest fades behind it */
    for(int i=0;i<STEPS;i++){ float a=(float(i)+j)/float(STEPS),t=end*a*sqrt(a),b=float(i+1)/float(STEPS),t1=end*b*sqrt(b),dt=t1-t0; t0=t1; vec3 p=cameraPosition+d*t; float k=rtThick(p)*max(uLampOn,mix(.3,1.,rtSs(5.,48.,t))),e=exp(-k*dt),s=T*(1.-e);
      sun+=s*rtSunAt(p);
      if(uLampOn>0.) for(int q=0;q<${LAMPS};q++) if(uLP[q].w>0.){ vec3 l=p-uLP[q].xyz; float r=length(l); l/=max(r,.05); float c=dot(l,uLD[q].xyz); lamp+=s*uLP[q].w*smoothstep(uLD[q].w,mix(uLD[q].w,1.,.75),c)*(.30+1.5*pow(max(-dot(l,d),0.),6.))/(.6+r*r*.012); }
      T*=e; }
    /* far out the shadows of the clouds hang in the haze as shafts. This only moves light about, so the haze keeps its brightness */
    float shaft=0.; if(uShafts>.001&&D>140.){ float lim=min(D,7000.),a0=log2(140.),a1=log2(lim),sum=0.; for(int i=0;i<FARS;i++){ float t=exp2(mix(a0,a1,(float(i)+j)/float(FARS))); vec3 p=cameraPosition+d*t; float hi=p.y-uFog.z; vec2 q=p.xz-uLit.xz/max(uLit.y,.10)*hi; float c=1.-smoothstep(.50,.62,textureLod(uNoise,(q+vec2(uTime*7.,uTime*3.))*.00034,1.).r); float wt=t*exp(-t/2600.)*exp(-max(hi,0.)/620.); shaft+=(c-.72)*wt; sum+=wt; } shaft=shaft/max(sum,1.)*rtSs(300.,2600.,lim); }
    gl_FragColor=vec4(sun*ph+shaft*uShafts*(.10+.34*m2*m2),1.-T,lamp,sky>.5?60000.:far); }`;

  /* ---------- the look ---------- */
  /* how each state is graded, and what dusk and night do to it: white balance; exposure, contrast, its middle grey and how softly bright things fold in;
     a tint for shadows, one for bright parts; colourfulness of dark, middle and bright; and how black black is */
  const LOOK = {
    co: {
      white: [1.02, 1.0, 0.975],
      tone: [1.05, 1.24, 0.42, 5],
      low: [-0.018, 0.004, 0.02],
      high: [1.035, 1.0, 0.94],
      sat: [0.86, 1.02, 0.92],
      deep: [0.008, 0.011, 0.016]
    },
    ut: {
      white: [1.015, 1.0, 0.98],
      tone: [1.04, 1.24, 0.42, 5],
      low: [-0.022, 0.006, 0.026],
      high: [1.04, 1.0, 0.93],
      sat: [0.84, 0.98, 0.9],
      deep: [0.008, 0.011, 0.016]
    },
    az: {
      white: [1.01, 1.0, 0.985],
      tone: [1.04, 1.26, 0.41, 4.8],
      low: [-0.03, 0.006, 0.038],
      high: [1.045, 1.0, 0.92],
      sat: [0.82, 0.98, 0.9],
      deep: [0.008, 0.011, 0.018]
    },
    dusk: {
      white: [0.99, 1.0, 1.01],
      tone: [1.08, 1.32, 0.4, 4.4],
      low: [-0.044, 0.014, 0.03],
      high: [1.05, 1.0, 0.92],
      sat: [0.7, 0.94, 0.92],
      deep: [0.008, 0.011, 0.02]
    },
    night: {
      white: [0.985, 1.0, 1.02],
      tone: [1.12, 1.2, 0.26, 4.2],
      low: [-0.012, 0.004, 0.014],
      high: [1.03, 1.0, 0.94],
      sat: [0.8, 1.0, 1.02],
      deep: [0.004, 0.008, 0.016]
    }
  };
  FX.LOOK = LOOK;
  /* how many looks at each dot this phone can average for smooth edges, up to the number asked for */
  const smooth = (FX.smooth = want => {
    const gl = R.getContext(),
      can = gl.getInternalformatParameter(gl.RENDERBUFFER, FX.hdr ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES);
    return Math.max(0, ...Array.from(can || []).filter(n => n <= want));
  });
  /* Before the game counts on it: does this phone keep light that is brighter than white, and can it tell how far away things are?
     Draws one square three times as bright as white at a known distance, and looks at what comes back. Without the distance there is no light in the air */
  const trial = () => {
    const near = { magFilter: T.NearestFilter, minFilter: T.NearestFilter },
      put = pass(
        'void main(){ gl_FragColor=vec4(3.,3.,3.,1.); }',
        {},
        'void main(){ gl_Position=vec4(position.xy,.2,1.); }'
      ),
      look = pass(
        `${DEPTH} void main(){ gl_FragColor=vec4(step(abs(texture2D(tA,vU).r-3.),.1),step(abs(texture2D(tD,vU).r-.6),.01),0.,1.); }`,
        seen
      ),
      a = target(8, 8, Object.assign({ depthBuffer: true, samples: smooth(4) }, near)),
      b = target(8, 8, Object.assign({}, near, { type: T.UnsignedByteType })),
      o = new Uint8Array(4);
    put.depthTest = put.depthWrite = true;
    put.depthFunc = T.AlwaysDepth;
    a.depthTexture = new T.DepthTexture(8, 8, T.UnsignedIntType);
    a.depthTexture.minFilter = a.depthTexture.magFilter = T.NearestFilter;
    run(put, null, a);
    seen.tD.value = a.depthTexture;
    run(look, a, b);
    R.readRenderTargetPixels(b, 4, 4, 1, 1, o);
    R.setRenderTarget(null);
    seen.tD.value = null;
    a.depthTexture.dispose();
    for (const x of [a, b, put, look]) x.dispose();
    if (o[1] < 200) FX.top = 1;
    return o[0] > 200;
  };
  const N = 32; /* the graded colours are kept as a cube of 32 x 32 x 32, laid out as a strip */
  const cube = 'vec3 rtCube(vec3 c){ return clamp(c*1.25/(c+1.),0.,1.); }';

  FX.start = r => {
    R = r;
    const gl = R.getContext();
    FX.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    tri = new T.Mesh(g);
    tri.frustumCulled = false;
    tri.matrixAutoUpdate = false;
    scene = new T.Scene();
    scene.add(tri);
    scene.matrixWorldAutoUpdate = false;
    cam = new T.Camera();
    if (FX.hdr) FX.hdr = trial();
    RT.foldHere(!FX.hdr);
    if (!FX.hdr) FX.top = 1;
    mats = {
      air: pass(
        AIR(),
        Object.assign({}, U, seen, {
          uAir: V4(0.0004, 0, 0.1, 110),
          uMist: V4(),
          uLit: V3(0, 1, 0),
          uShafts: F1(0),
          uLP: { value: FX.lamps.map(l => l.p) },
          uLD: { value: FX.lamps.map(l => l.d) },
          uLampOn: F1(0)
        }),
        rayV
      ),
      /* the nine depths of each little square averaged, but only over dots that are about as far away */
      tidy: pass(
        'void main(){ float z=texture2D(tA,vU).a,w=0.; vec3 s=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec4 a=texture2D(tA,vU+vec2(float(x),float(y))*uPx); float k=1./(1.+abs(a.a-z)*12./z); s+=a.rgb*k; w+=k; } gl_FragColor=vec4(s/w,z); }'
      ),
      /* pulls the open sky near the sun outwards along straight lines, so it reaches past ridges, buttes and trees */
      reach0: pass(
        `uniform vec3 uSunP; uniform float uAsp,uLen; void main(){ vec2 st=(uSunP.xy-vU)*uLen/9.,p=vU+st*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); float a=0.,k=1.,t=0.; for(int i=0;i<9;i++){ vec2 d=(p-uSunP.xy)*vec2(uAsp,1.); float r=dot(d,d); a+=step(3e4,texture2D(tA,p).a)*(.55*exp(-r*7.)+.45*exp(-r*70.))*k; t+=k; k*=.93; p+=st; } gl_FragColor=vec4(a/t,0.,0.,1.); }`,
        { uSunP: V3(), uAsp: F1(1), uLen: F1(0.62) }
      ),
      reach1: pass(
        `uniform vec3 uSunP; uniform float uLen; void main(){ vec2 st=(uSunP.xy-vU)*uLen/9.,p=vU+st*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); float a=0.,k=1.,t=0.; for(int i=0;i<9;i++){ a+=texture2D(tA,p).r*k; t+=k; k*=.93; p+=st; } gl_FragColor=vec4(a/t,0.,0.,1.); }`,
        { uSunP: V3(), uLen: F1(0.62 / 8) }
      ),
      /* keep only light brighter than white. Single very bright dots count less, or they would flicker */
      bright: pass(
        `uniform vec2 uTh; vec4 g(vec2 o){ vec3 c=min(max(texture2D(tA,vU+o*uPx).rgb,0.),9.); c*=c; float m=max(c.r,max(c.g,c.b)),k=max(m-uTh.x,0.); k=k*k/(k+uTh.y)/max(m,.0001); c*=k; return vec4(c,1.)/(1.+max(c.r,max(c.g,c.b))*.12); }
      void main(){ vec4 c=g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)); gl_FragColor=vec4(c.rgb/c.a,1.); }`,
        { uTh: V2(1.05, 0.5) }
      ),
      down: pass(
        'void main(){ gl_FragColor=(texture2D(tA,vU)*4.+texture2D(tA,vU+vec2(-1.5,-1.5)*uPx)+texture2D(tA,vU+vec2(1.5,-1.5)*uPx)+texture2D(tA,vU+vec2(-1.5,1.5)*uPx)+texture2D(tA,vU+vec2(1.5,1.5)*uPx))*.125; }'
      ),
      /* the next size down, spread softly, laid over this size */
      up: pass(
        'uniform mediump sampler2D tB; uniform vec2 uMix; void main(){ vec3 c=texture2D(tA,vU).rgb*4.; c+=(texture2D(tA,vU+vec2(uPx.x,0.)).rgb+texture2D(tA,vU-vec2(uPx.x,0.)).rgb+texture2D(tA,vU+vec2(0.,uPx.y)).rgb+texture2D(tA,vU-vec2(0.,uPx.y)).rgb)*2.; c+=texture2D(tA,vU+uPx).rgb+texture2D(tA,vU-uPx).rgb+texture2D(tA,vU+vec2(uPx.x,-uPx.y)).rgb+texture2D(tA,vU+vec2(-uPx.x,uPx.y)).rgb; gl_FragColor=vec4(texture2D(tB,vU).rgb*uMix.x+c/16.*uMix.y,1.); }',
        { tB: { value: null }, uMix: V2(1, 1) }
      ),
      /* a wide film lens smears very bright lamps sideways into thin lines */
      streak: pass(
        'uniform float uStep; void main(){ vec3 c=texture2D(tA,vU).rgb; float t=1.; for(int i=1;i<4;i++){ float o=float(i)*uStep,k=pow(.90,o); c+=(texture2D(tA,vU+vec2(o*uPx.x,0.)).rgb+texture2D(tA,vU-vec2(o*uPx.x,0.)).rgb)*k; t+=2.*k; } gl_FragColor=vec4(c/t,1.); }',
        { uStep: F1(1) }
      ),
      /* works out what every colour turns into. 32 thousand colours a frame instead of a few million dots */
      film: pass(
        `uniform vec3 uWhite,uLow,uHigh,uSat,uDeep; uniform vec4 uTone; float rtLum(vec3 c){ return dot(c,vec3(.25,.65,.10)); }
      void main(){ vec2 p=gl_FragCoord.xy-.5; float b=floor(p.x/${N}.); vec3 s=vec3(p.x-b*${N}.,p.y,b)/${N - 1}.; vec3 c=s/(1.25001-s);
        c*=uWhite*uTone.x; c=uTone.z*pow(max(c,1e-5)/uTone.z,vec3(uTone.y));
        float l=rtLum(c); c=mix(vec3(l),c,mix(mix(uSat.x,uSat.y,smoothstep(.02,.30,l)),uSat.z,smoothstep(.55,1.15,l)));
        c+=uLow*(1.-smoothstep(0.,.62,l))*smoothstep(0.,.10,l); c*=mix(vec3(1.),uHigh,smoothstep(.30,1.05,l));
        c=max(c,0.); c/=pow(1.+pow(c,vec3(uTone.w)),vec3(1./uTone.w)); c=uDeep+(1.-uDeep)*c; gl_FragColor=vec4(c,1.); }`,
        { uWhite: V3(1, 1, 1), uLow: V3(), uHigh: V3(1, 1, 1), uSat: V3(1, 1, 1), uDeep: V3(), uTone: V4(1, 1, 0.4, 5) }
      ),
      last: pass(
        `${DEPTH} ${cube} uniform mediump sampler2D tB,tC,tV,tK,tF; uniform sampler2D uNoise; uniform vec4 uAirPx; uniform float uBloom,uStreak,uTime,uFade,uAsp,uGrain,uCrisp; uniform vec3 uRay,uSunC,uLampC,uMistC;
      /* A picture blown up to more dots goes soft. So each dot is moved away from its four neighbours, more where they are all alike and less where that would leave a halo */
      vec3 rtDot(vec2 p){ vec3 c=min(max(texture2D(tA,p).rgb,0.),9.); return c/(c+1.); }
      vec3 rtCrisp(){ vec3 e=rtDot(vU); if(uCrisp>0.){ vec3 a=rtDot(vU-vec2(0.,uPx.y)),b=rtDot(vU-vec2(uPx.x,0.)),d=rtDot(vU+vec2(uPx.x,0.)),f=rtDot(vU+vec2(0.,uPx.y)),lo=min(e,min(min(a,b),min(d,f))),hi=max(e,max(max(a,b),max(d,f)));
        vec3 k=sqrt(clamp(min(lo,1.-hi)/max(hi,.001),0.,1.))*uCrisp; e=clamp((e-(a+b+d+f)*k)/(1.-4.*k),0.,.9); } return e/(1.-e); }
      vec3 rtFilm(vec3 c){ vec3 s=rtCube(c)*${N - 1}.; float b=min(floor(s.b),${N - 2}.); vec2 q=vec2(s.r+.5+b*${N}.,s.g+.5)/vec2(${N * N}.,${N}.); return mix(texture2D(tF,q).rgb,texture2D(tF,q+vec2(1./${N}.,0.)).rgb,s.b-b); }
      void main(){ vec3 c=rtCrisp(),l=c*c;
      #ifdef LIGHTAIR
        /* the air was worked out small. Blend the four nearest dots, trusting those that are as far away as this one */
        float z=texture2D(tD,vU).r; z=z>.99999?60000.:rtFar(z); vec2 q=vU*uAirPx.xy-.5,f=fract(q),o=(floor(q)+.5)*uAirPx.zw;
        vec4 v0=texture2D(tV,o),v1=texture2D(tV,o+vec2(uAirPx.z,0.)),v2=texture2D(tV,o+vec2(0.,uAirPx.w)),v3=texture2D(tV,o+uAirPx.zw);
        vec4 w=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y)/(.02+abs(vec4(v0.a,v1.a,v2.a,v3.a)-z)/z); w/=w.x+w.y+w.z+w.w;
        vec3 v=v0.rgb*w.x+v1.rgb*w.y+v2.rgb*w.z+v3.rgb*w.w; l=max(l*(1.-v.g)+uMistC*v.g+uSunC*v.r+uLampC*v.b,0.);
      #endif
      #ifdef RAYS
        if(uRay.r>0.) l+=uRay*texture2D(tC,vU).r;
      #endif
      #ifdef GLOW
        l+=texture2D(tB,vU).rgb*uBloom+texture2D(tK,vU).rgb*uStreak;
      #endif
        vec2 e=(vU-.5)*vec2(min(uAsp,1.15),min(1./uAsp,1.15)); float r=dot(e,e); l*=1./((1.+r*.42)*(1.+r*.42));
        c=rtFilm(sqrt(l));
        /* a little grain, most in the middle greys; it also hides the steps between colours */
        float gn=texture2D(uNoise,(gl_FragCoord.xy+floor(mod(uTime*24.,11.))*vec2(37.,59.))/256.).a+texture2D(uNoise,(gl_FragCoord.yx+floor(mod(uTime*24.,7.))*vec2(71.,23.))/256.).a-1.; float lu=dot(c,vec3(.3,.6,.1));
        c+=gn*(uGrain*(.35+2.4*lu*(1.-lu))+.0022);
        gl_FragColor=vec4(c*uFade,1.); }`,
        {
          tB: { value: null },
          tC: { value: null },
          tV: { value: null },
          tK: { value: null },
          tF: { value: null },
          tD: seen.tD,
          uNF: seen.uNF,
          uNoise: U.uNoise,
          uTime: U.uTime,
          uAirPx: V4(),
          uBloom: F1(0.1),
          uStreak: F1(0),
          uAsp: F1(1),
          uFade: F1(1),
          uGrain: F1(0.012),
          uCrisp: F1(0),
          uRay: V3(),
          uSunC: V3(),
          uLampC: V3(1, 0.86, 0.62),
          uMistC: V3()
        }
      )
    };
    /* the two that differ from level to level exist once for each, so that changing over takes no time */
    const as = (m, defines) => {
      const q = m.clone();
      q.uniforms = m.uniforms;
      q.defines = defines;
      return q;
    };
    lasts = [{}, { GLOW: 1 }, { GLOW: 1, LIGHTAIR: 1, RAYS: 1 }].map(d => as(mats.last, d));
    airs = [
      { STEPS: 9, FARS: 4 },
      { STEPS: 16, FARS: 7 }
    ].map(d => as(mats.air, d));
    FX.set(FX.level);
  };
  FX.set = l => {
    l = FX.level = Math.min(l, FX.top);
    if (!mats) return;
    mats.last = lasts[Math.min(l, 2)];
    mats.air = airs[l > 2 ? 1 : 0];
    drop();
  };
  /* all: every step once, also those that only some places need, so that none of them has to be made ready while you drive. Returns the picture that the world is drawn into */
  FX.ready = all => {
    fit();
    if (!all) return main;
    for (const m of Object.values(mats)) if (m !== mats.air && m !== mats.last) run(m, main, film);
    if (FX.level > 1) for (const m of airs) run(m, null, air[0]);
    for (const m of lasts.slice(0, Math.min(FX.top, 2) + 1)) run(m, main, null);
    return main;
  };

  /* ---------- pictures to draw into ---------- */
  const target = (a, b, o) =>
    new T.WebGLRenderTarget(
      Math.max(1, Math.round(a)),
      Math.max(1, Math.round(b)),
      Object.assign(
        {
          depthBuffer: false,
          stencilBuffer: false,
          minFilter: T.LinearFilter,
          magFilter: T.LinearFilter,
          generateMipmaps: false,
          type: FX.hdr ? T.HalfFloatType : T.UnsignedByteType
        },
        o
      )
    );
  const drop = () => {
    for (const t of [main, film, ...air, ...ray, ...down, ...up, ...streak])
      if (t) {
        if (t.depthTexture) t.depthTexture.dispose();
        t.dispose();
      }
    main = film = null;
    air = [];
    ray = [];
    down = [];
    up = [];
    streak = [];
  };
  const S = new T.Vector3(),
    V = new T.Vector3(),
    eye = new T.Vector3();
  const fit = () => {
    R.getDrawingBufferSize(V);
    const a = Math.max(1, Math.round(V.x * FX.k)),
      b = Math.max(1, Math.round(V.y * FX.k));
    if (main && a === w && b === h) return;
    drop();
    w = a;
    h = b;
    const l = FX.level;
    lasts[0].uniforms.uCrisp.value = FX.k > 0.97 ? 0 : lerp(0.17, 0.1, clamp((FX.k - 0.7) / 0.27));
    main = target(w, h, { depthBuffer: true, samples: smooth(w * h > 2.6e6 ? 2 : 4) });
    if (l > 1) {
      main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
      main.depthTexture.minFilter = main.depthTexture.magFilter = T.NearestFilter;
      /* light in the air is soft, so about as many dots as a small old television has are plenty */
      const k = Math.min(0.5, Math.sqrt((l > 2 ? 150e3 : 90e3) / (w * h))),
        o = { minFilter: T.NearestFilter, magFilter: T.NearestFilter };
      air = [target(w * k, h * k, o), target(w * k, h * k, o)];
      ray = [target((w * k) / 1.5, (h * k) / 1.5), target((w * k) / 1.5, (h * k) / 1.5)];
    }
    film = target(N * N, N);
    if (l > 0) {
      for (let i = 0, k = l > 1 ? 2 : 4; i < 7 && Math.min(w, h) / k > 3; i++, k *= 2) {
        down.push(target(w / k, h / k));
        up.push(target(w / k, h / k));
      }
      up.pop().dispose();
      const q = down[Math.min(2, down.length - 1)];
      streak = [target(q.width, q.height), target(q.width, q.height)];
    }
  };
  const run = (m, from, to) => {
    if (from) {
      m.uniforms.tA.value = from.texture;
      m.uniforms.uPx.value.set(1 / from.width, 1 / from.height);
    }
    tri.material = m;
    R.setRenderTarget(to || null);
    /* every dot is new, so the phone need not fetch the old ones */
    if (to && !R.autoClear) R.getContext().invalidateFramebuffer(36160, [36064]);
    R.render(scene, cam);
  };

  /* The world is drawn with several looks at each dot, and those have been averaged by now. Phones paint a picture tile by tile, and unless told that nobody needs the single looks any more, they write all of them out to memory: more than 50 megabytes a frame */
  const settle = (FX.settle = t => {
    if (!t.samples) return;
    const gl = R.getContext(),
      p = R.properties.get(t);
    p.__ignoreDepthValues = !t.depthTexture;
    if (!p.__webglMultisampledFramebuffer) return;
    R.state.bindFramebuffer(gl.READ_FRAMEBUFFER, p.__webglMultisampledFramebuffer);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    R.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  });

  /* ---------- what the air and the look are like here and now ---------- */
  const now = {
    white: [0, 0, 0],
    tone: [0, 0, 0, 0],
    low: [0, 0, 0],
    high: [0, 0, 0],
    sat: [0, 0, 0],
    deep: [0, 0, 0]
  };
  const grade = () => {
    const L = RT.light,
      a = RT.sky.cu.uLand.value,
      n = U.uNight.value,
      dk = clamp((L.dusk || 0) * 1.1) * (1 - n),
      after = ss(0.15, 0.6, n) * ss(1, 0.85, n); /* the purple half hour */
    for (const k in now)
      for (let i = 0; i < now[k].length; i++) {
        let v = LOOK.co[k][i] * a.x + LOOK.ut[k][i] * a.y + LOOK.az[k][i] * a.z;
        v = lerp(v, LOOK.dusk[k][i], dk);
        now[k][i] = lerp(v, LOOK.night[k][i], n);
        if (k === 'sat') now[k][i] *= 1 - 0.22 * after;
      }
    const u = mats.film.uniforms;
    u.uWhite.value.fromArray(now.white);
    u.uLow.value.fromArray(now.low);
    u.uHigh.value.fromArray(now.high);
    u.uSat.value.fromArray(now.sat);
    u.uDeep.value.fromArray(now.deep);
    u.uTone.value.fromArray(now.tone);
    u.uTone.value.x *= FX.eye;
  };
  /* the eye needs a moment to get used to a dark tunnel, and to the daylight after it. A low sun straight ahead makes it squint */
  let then = 0;
  const adapt = view => {
    const t = U.uTime.value,
      dt = t - then;
    then = t;
    const facing = clamp((U.uSun.value.dot(view.getWorldDirection(eye)) - 0.72) / 0.28) * RT.light.sunUp,
      want = RT.inTunnel ? 1.28 : 1 - 0.07 * facing;
    FX.eye = dt > 0 && dt < 0.5 ? lerp(FX.eye, want, 1 - Math.exp(-dt * 1.5)) : want;
  };
  const breathe = view => {
    const L = RT.light,
      sun = RT.sky.sun,
      u = mats.air.uniforms,
      v = mats.last.uniforms,
      n = U.uNight.value,
      hr = L.hour,
      a = RT.sky.cu.uLand.value,
      wet = RT.wetHere || 0,
      clean = RT.camState.garage ? 0.2 : 1; /* nothing between you and the paint in the car picker */
    /* mist lies in the valleys until the sun has been up a while, and hangs over wet road. Dust turns the late light gold */
    const dawn = ss(4.6, 6, hr) * ss(10.6, 7.6, hr),
      gold = ss(15.2, 17.6, hr) * (1 - n);
    u.uAir.value.set(
      0.0002 + 0.00055 * gold * (1 - 0.4 * a.x) + 0.0007 * n + 0.0003 * dawn,
      clean * (0.0098 * dawn * (a.x + 0.3 * a.y + 0.2 * a.z) + 0.0042 * wet * (1 - 0.35 * gold) + 0.0022 * n),
      lerp(0.17, 0.24, wet),
      FX.level > 2 ? 150 : 110
    );
    u.uMist.value.set(U.uFog.value.z - 0.5, 0.06 * dawn + 0.08 * wet + 0.1 * n, 0, 0);
    u.uLit.value.copy(L.dir);
    u.uShafts.value = (1 - n) * U.uCloudSh.value * 1.5 * ss(0.02, 0.2, L.dir.y);
    let on = 0;
    for (const l of FX.lamps) on = Math.max(on, l.p.w);
    u.uLampOn.value = on > 0.01 ? 1 : 0;
    const c = sun.color,
      k = Math.min(sun.intensity / 3.3, 1.05) * lerp(2.1, 0.35, n);
    v.uSunC.value.set(c.r * k, c.g * k, c.b * k);
    /* what mist looks like where only the sky lights it */
    const H = U.uHor.value,
      M = U.uMid.value,
      q = [H.x * H.x + M.x * M.x, H.y * H.y + M.y * M.y, H.z * H.z + M.z * M.z],
      g = q[0] * 0.3 + q[1] * 0.55 + q[2] * 0.15,
      e = 0.75 * ss(0.1, 0.6, n) * ss(1, 0.8, n); /* after sunset it loses the pink of the sky first */
    v.uMistC.value.set(lerp(q[0], g * 0.8, e), lerp(q[1], g, e), lerp(q[2], g * 1.5, e)).multiplyScalar(0.33);
    seen.uPi.value.copy(view.projectionMatrixInverse);
    seen.uVi.value.copy(view.matrixWorld);
    seen.uNF.value.set(view.near, view.far);
    seen.tD.value = main.depthTexture;
  };

  let last = 0;
  FX.render = (world, view) => {
    fit();
    const now = U.uTime.value;
    RT.stepShade(Math.min(0.1, Math.max(0, now - last)));
    last = now;
    const auto = R.autoClear;
    view.layers.enable(1); /* small things that mirrors leave out (mirror.js) */
    R.setRenderTarget(main);
    R.render(world, view);
    settle(main);
    R.autoClear = false;
    const L = RT.light,
      night = U.uNight.value,
      l = FX.level,
      u = mats.last.uniforms;
    if (l > 1) {
      breathe(view);
      eye.setFromMatrixPosition(view.matrixWorld);
      cam.position.copy(eye); /* the full-screen steps ask where the eye is */
      run(mats.air, null, air[0]);
      run(mats.tidy, air[0], air[1]);
      u.tV.value = air[1].texture;
      u.uAirPx.value.set(air[1].width, air[1].height, 1 / air[1].width, 1 / air[1].height);
      /* where the sun is on the picture, and how much it should reach past things */
      S.copy(U.uSun.value);
      V.copy(S).multiplyScalar(1000).add(eye).project(view);
      const ahead = S.dot(view.getWorldDirection(eye)),
        off = Math.max(Math.abs(V.x), Math.abs(V.y)),
        pw = ahead > 0.05 ? ss(1.9, 1.05, off) * ss(0.05, 0.3, ahead) * L.sunUp * (1 - night) : 0;
      if (pw > 0.01) {
        const a = mats.reach0.uniforms,
          b = mats.reach1.uniforms;
        a.uSunP.value.set(V.x * 0.5 + 0.5, V.y * 0.5 + 0.5, 1);
        b.uSunP.value.copy(a.uSunP.value);
        a.uAsp.value = w / h;
        run(mats.reach0, air[1], ray[0]);
        run(mats.reach1, ray[0], ray[1]);
        const c = RT.sky.sun.color,
          k = pw * (0.1 + 0.5 * ss(0.95, 0.12, S.y));
        u.uRay.value.set(c.r * k, c.g * k, c.b * k);
      } else u.uRay.value.set(0, 0, 0);
      u.tC.value = ray[1].texture;
    }
    if (l > 0) {
      mats.bright.uniforms.uTh.value.set(FX.hdr ? 1.05 : 0.7, 0.5);
      run(mats.bright, main, down[0]);
      for (let i = 1; i < down.length; i++) run(mats.down, down[i - 1], down[i]);
      const m = mats.up.uniforms;
      let from = down[down.length - 1];
      for (let i = up.length - 1; i >= 0; i--) {
        m.tB.value = down[i].texture;
        m.uMix.value.set(1, 0.92);
        run(mats.up, from, up[i]);
        from = up[i];
      }
      u.tB.value = from.texture;
      u.uBloom.value = lerp(0.075, 0.12, night);
      const k = lerp(0.12, 0.55, Math.max(night, 0.6 * (L.dusk || 0)));
      u.uStreak.value = k;
      let q = down[Math.min(2, down.length - 1)];
      for (let i = 0; i < 3; i++) {
        mats.streak.uniforms.uStep.value = [1, 4, 13][i];
        run(mats.streak, q, streak[i % 2]);
        q = streak[i % 2];
      }
      u.tK.value = q.texture;
    }
    adapt(view);
    grade();
    run(mats.film, null, film);
    u.tF.value = film.texture;
    u.uAsp.value = w / h;
    run(mats.last, main, null);
    R.autoClear = auto;
  };
  FX.dispose = drop;
})();
