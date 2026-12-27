'use strict';
/* shadows.js: shadows. What stands still (trees, stones, cliffs, buildings, parked cars) is drawn from the sun's side into one large picture. That takes a while, so every frame does only a part of it,
   and when the picture is complete it takes the place of the last one, several times a second: nothing in it changes faster than you drive.
   What moves has a second, small picture that is new in every frame: your own car, the car coming towards you, and trains. */
(() => {
  const { T, U } = RT;
  const HALF = 62 /* metres from the middle of the large picture to its edge */,
    DEEP = 520,
    PARTS = 6,
    TILE = 256,
    LONG = 512;
  const still = new T.Scene(),
    moving = [new T.Scene(), new T.Scene(), new T.Scene()];
  for (const s of [still, ...moving]) s.matrixWorldAutoUpdate = false;
  const S = (RT.shadows = { still, moving, size: 0, focus: new T.Vector3(), hard: true });

  /* ---------- in the shaders ---------- */
  /* four places around each spot, and the phone itself blends each of them out of four dots. The distance is kept in the picture, so a spot is in the shade if something lies closer to the sun */
  S.glsl = () => {
    const kind = S.hard ? 'sampler2DShadow' : 'sampler2D',
      ask = S.hard
        ? 'float rtHid(KIND s,vec3 p){ return texture(s,p); }'
        : 'float rtHid(KIND s,vec3 p){ return step(p.z,texture(s,p.xy).r); }';
    return `uniform highp ${kind} uShA,uShB; uniform highp mat4 uShM,uShC[3]; uniform vec4 uShK; uniform vec2 uShT;
${ask.replace(/KIND/g, 'highp ' + kind)}
float rtSoft(highp ${kind} s,vec3 p,vec2 r){ return (rtHid(s,p+vec3(r.x,r.y*.5,0.))+rtHid(s,p+vec3(-r.x,-r.y*.5,0.))+rtHid(s,p+vec3(-r.x*.5,r.y,0.))+rtHid(s,p+vec3(r.x*.5,-r.y,0.)))*.25; }
/* 1 in the sun, 0 in the shade. p is the place in the world, n which way the surface looks there. Shadows fade out towards the edge of the large picture instead of ending in a line */
float gOwn=1.; /* 0 for the inside of the car, where the windows say how much sun comes in */
float rtShade(vec3 p,vec3 n){
  float k=1.; vec3 q; vec2 e;
  if(uShK.w>.5){ q=(uShM*vec4(p+n*.07,1.)).xyz; e=smoothstep(vec2(0.),vec2(.14),min(q.xy,1.-q.xy)); float f=e.x*e.y; if(f>0.) k=mix(1.,rtSoft(uShA,vec3(q.xy,q.z-.00022),vec2(uShT.x)),f); }
  if(uShK.x*gOwn>.5){ q=(uShC[0]*vec4(p+n*.02,1.)).xyz; if(all(lessThan(abs(q.xy-.5),vec2(.48)))&&q.z>0.) k=min(k,rtSoft(uShB,vec3(q.x*.25+.5,q.y*.5,min(q.z-.002,.999)),vec2(.5,1.)*uShT.y)); }
  if(uShK.y>.5){ q=(uShC[1]*vec4(p+n*.03,1.)).xyz; if(all(lessThan(abs(q.xy-.5),vec2(.48)))&&q.z>0.) k=min(k,rtSoft(uShB,vec3(q.x*.25+.75,q.y*.5,min(q.z-.002,.999)),vec2(.5,1.)*uShT.y)); }
  if(uShK.z>.5){ q=(uShC[2]*vec4(p+n*.10,1.)).xyz; if(all(lessThan(abs(q.xy-.5),vec2(.49)))&&q.z>0.) k=min(k,rtSoft(uShB,vec3(q.xy*vec2(.5,1.),q.z-.0006),vec2(.5,1.)*uShT.y)); }
  return k; }`;
  };

  /* ---------- who throws a shadow ---------- */
  const flat = side =>
    new T.ShaderMaterial({
      side,
      colorWrite: false,
      vertexShader:
        'void main(){ vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\n p=instanceMatrix*p;\n#endif\n gl_Position=projectionMatrix*modelViewMatrix*p; }',
      fragmentShader: 'void main(){}'
    });
  const back = flat(T.BackSide) /* of solid things the far side, so that they do not speckle themselves */,
    both = flat(T.DoubleSide);
  /* From now on m throws a shadow. geo: a plainer shape to do it with; mat: a material of its own; tile: 0 your car, 1 the next car, 2 trains and the like;
     own: room for this many places of its own instead of those of m; on: a question that says when it counts, instead of whether m shows */
  RT.casts = (m, { geo = m.geometry, mat, tile, own, on } = {}) => {
    const many = m.isInstancedMesh,
      t = many
        ? new T.InstancedMesh(geo, mat || (m.material.side === T.DoubleSide ? both : back), own || 0)
        : new T.Mesh(geo, mat || (m.material.side === T.DoubleSide ? both : back));
    if (many && !own) t.instanceMatrix = m.instanceMatrix;
    t.matrixWorld = m.matrixWorld;
    t.matrixAutoUpdate = t.matrixWorldAutoUpdate = t.visible = false;
    t.frustumCulled = !many && m.frustumCulled;
    t.userData = { m, own, on };
    (tile === undefined ? still : moving[tile]).add(t);
    return t;
  };
  RT.uncast = t => t.removeFromParent();
  const shown = t => {
    const { m, own, on } = t.userData;
    if (m.isInstancedMesh && !own) t.count = m.count;
    if (m.isInstancedMesh && !t.count) return false;
    if (on) return on();
    for (let q = m; q; q = q.parent) {
      if (!q.visible) return false;
      if (q === RT.world.scene) return true;
    }
    return false;
  };

  /* ---------- the two pictures ---------- */
  let R = null,
    big = [],
    small = null,
    part = -1,
    list = [];
  const eye = new T.OrthographicCamera(-HALF, HALF, HALF, -HALF, 1, DEEP),
    near = new T.OrthographicCamera(-1, 1, 1, -1, 1, 60),
    made = new T.Matrix4() /* how the picture in the works will be read */,
    at = new T.Vector3(1e9, 0, 0),
    from = new T.Vector3(),
    dir = new T.Vector3(),
    was = new T.Vector3() /* where the light came from when the picture in the works was begun */,
    A = new T.Vector3(),
    B = new T.Vector3(),
    P = new T.Vector3(),
    UP = new T.Vector3(0, 1, 0);
  const target = (w, h) => {
    const t = new T.WebGLRenderTarget(w, h, { format: T.RedFormat, depthBuffer: true, stencilBuffer: false }),
      d = (t.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType));
    d.minFilter = d.magFilter = S.hard ? T.LinearFilter : T.NearestFilter;
    if (S.hard) d.compareFunction = T.LessEqualCompare;
    t.scissorTest = true;
    return t;
  };
  const wipe = (t, x, y, w, h) => {
    t.viewport.set(x, y, w, h);
    t.scissor.set(x, y, w, h);
    R.setRenderTarget(t);
    R.clear(false, true, false);
  };
  /* points a camera down the sun's light at c, half metres to each side, and puts into o how to read what it sees. grid: dots across, to hold the picture to its own dots, so that edges do not crawl */
  const aim = (cam, c, half, deep, o, grid) => {
    A.crossVectors(UP, dir).normalize();
    B.crossVectors(dir, A);
    const g = grid ? (2 * half) / grid : 0,
      x = c.dot(A),
      y = c.dot(B);
    P.copy(c);
    if (g) P.addScaledVector(A, Math.round(x / g) * g - x).addScaledVector(B, Math.round(y / g) * g - y);
    cam.right = cam.top = half;
    cam.left = cam.bottom = -half;
    cam.far = deep;
    cam.updateProjectionMatrix();
    cam.position.copy(P).addScaledVector(dir, deep / 2);
    cam.up.copy(UP);
    cam.lookAt(P);
    cam.updateMatrixWorld();
    o.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix)
      .multiply(cam.matrixWorldInverse);
  };
  /* size: dots across the large picture, 0 for no shadows at all */
  RT.setShadows = size => {
    if (size === S.size) return;
    S.size = size;
    part = -1;
    U.uShK.value.w = 0;
    for (const t of big) {
      t.depthTexture.dispose();
      t.dispose();
    }
    big = size && R ? [target(size, size), target(size, size)] : [];
    for (const t of big) wipe(t, 0, 0, size, size);
    U.uShA.value = (big[0] || small).depthTexture;
    U.uShT.value.x = 1.1 / (size || 1);
  };
  /* asks the phone whether it can compare distances by itself while it reads a picture. All of them should; if not, the shader does it */
  S.start = r => {
    R = r;
    const keep = R.getRenderTarget(),
      t = target(4, 4),
      o = new T.WebGLRenderTarget(4, 4),
      px = new Uint8Array(4),
      q = new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          depthTest: false,
          uniforms: { s: { value: null } },
          vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
          fragmentShader:
            'uniform highp sampler2DShadow s; void main(){ gl_FragColor=vec4(texture(s,vec3(.5,.5,.9)),1.-texture(s,vec3(.5,.5,.999)),0.,1.); }'
        })
      ),
      w = new T.Scene();
    q.frustumCulled = false;
    w.add(q);
    const gl = R.getContext();
    R.setRenderTarget(t);
    gl.clearDepth(0.95);
    R.state.buffers.depth.setMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.clearDepth(1);
    q.material.uniforms.s.value = t.depthTexture;
    R.setRenderTarget(o);
    R.render(w, new T.Camera());
    R.readRenderTargetPixels(o, 1, 1, 1, 1, px);
    S.hard = px[0] > 200 && px[1] > 200;
    R.setRenderTarget(keep);
    t.depthTexture.dispose();
    for (const x of [t, o, q.geometry, q.material]) x.dispose();
    T.ShaderChunk.shadowmap_pars_fragment = '#ifdef USE_FOG\n' + S.glsl() + '\n#endif';
    small = target(LONG * 2, LONG);
    wipe(small, 0, 0, LONG * 2, LONG);
    U.uShB.value = small.depthTexture;
    U.uShT.value.y = 1.5 / LONG;
  };

  S.sheet = () => small;
  const draw = (scene, cam, t) => {
    R.setRenderTarget(t);
    R.render(scene, cam);
  };
  const begin = () => {
    dir.copy(from);
    was.copy(from);
    at.copy(S.focus);
    aim(eye, at, HALF, DEEP, made, S.size);
    list = [];
    for (const t of still.children) {
      if (shown(t)) list.push(t);
      t.visible = false;
    }
    wipe(big[1], 0, 0, S.size, S.size);
    part = 0;
  };
  const some = n => {
    const a = part,
      b = (part = Math.min(PARTS, part + n));
    list.forEach((t, i) => (t.visible = i % PARTS >= a && i % PARTS < b && shown(t)));
    draw(still, eye, big[1]);
    for (const t of list) t.visible = false;
    if (part < PARTS) return;
    big.reverse();
    U.uShA.value = big[0].depthTexture;
    U.uShM.value.copy(made);
    U.uShK.value.w = 1;
    part = -1;
  };
  /* before every picture. dt: how long the last one took */
  RT.stepShade = dt => {
    if (!R || !S.size) return;
    const auto = R.autoClear,
      keep = R.getRenderTarget(),
      K = U.uShK.value;
    R.autoClear = false;
    from.copy(RT.light.dir);
    /* somewhere else, or the sun is being moved: then all of it at once */
    const jump = !K.w || at.distanceTo(S.focus) > 24 || from.dot(was) < 0.99995;
    if (jump) {
      begin();
      some(PARTS);
    } else {
      if (part < 0) begin();
      some(Math.max(1, Math.min(PARTS, Math.round((dt / 0.12) * PARTS))));
    }
    /* what moves */
    dir.copy(from);
    const me = moving[0].children[0],
      other = moving[1].children.reduce((b, t) => {
        t.visible = false;
        const e = t.matrixWorld.elements,
          d = shown(t) ? Math.hypot(e[12] - S.focus.x, e[14] - S.focus.z) : 1e9;
        return d < 75 && (!b || d < b.d) ? { t, d } : b;
      }, null);
    K.x = K.y = 0;
    if (me && shown(me)) {
      me.visible = true;
      const e = me.matrixWorld.elements;
      aim(near, B.set(e[12], e[13] + 0.8, e[14]).clone(), 3.2, 60, U.uShC.value[0]);
      wipe(small, LONG, 0, TILE, TILE);
      draw(moving[0], near, small);
      K.x = 1;
    }
    if (other) {
      /* whatever hangs on behind it belongs to the same shadow */
      const e = other.t.matrixWorld.elements,
        long = other.t.userData.long || 0;
      for (const t of moving[1].children) t.visible = t === other.t || (long && t.userData.tow === other.t && shown(t));
      aim(
        near,
        B.set(e[12] + e[8] * long * 0.5, e[13] + 0.8, e[14] + e[10] * long * 0.5).clone(),
        3.2 + long * 0.5,
        60,
        U.uShC.value[1]
      );
      wipe(small, LONG + TILE, 0, TILE, TILE);
      draw(moving[1], near, small);
      K.y = 1;
    }
    K.z = 0;
    for (const t of moving[2].children) if ((t.visible = shown(t))) K.z = 1;
    if (K.z) {
      aim(near, S.focus, HALF, DEEP, U.uShC.value[2], LONG);
      wipe(small, 0, 0, LONG, LONG);
      draw(moving[2], near, small);
    }
    R.autoClear = auto;
    R.setRenderTarget(keep);
  };
})();
