'use strict';
/* air.js: small things in the air. Aspen leaves that lift as the car passes, flakes at the pass, dust that catches a low sun,
   tumbleweeds, headlight beams and shooting stars. */
(() => {
  const { T, clamp, ss, mod, rng, U, TAU, lin, Build, SPEC } = RT;
  const A = {
    uC: { value: new T.Vector3() },
    uCar: { value: new T.Vector3() },
    uH: { value: new T.Vector3(0, 0, -1) },
    uV: { value: 0 },
    uIn: { value: 0 },
    uSunC: { value: new T.Vector3(1, 1, 1) },
    uAmb: { value: new T.Vector3(0.5, 0.5, 0.5) },
    uPR: { value: 1 }
  };
  let leaves, flakes, motes, weeds, beams, star;
  const r = rng(31),
    WN = 3,
    wd = [],
    M = new T.Matrix4(),
    Q = new T.Quaternion(),
    Q2 = new T.Quaternion(),
    P = new T.Vector3(),
    S = new T.Vector3(),
    AX = new T.Vector3();

  /* everything floats in a box around the camera that wraps, so it never runs out. The car pushes the air: things lift and part behind it, and none get inside */
  const DRIFT =
    'uniform vec3 uC,uCar,uH; uniform float uTime,uV,uIn; vec3 drift(vec3 p,vec3 B,float k){ p=mod(p-uC+.5*B,B)+uC-.5*B; vec3 q=p-uCar; float al=dot(q.xz,uH.xz),lt=dot(q.xz,vec2(-uH.z,uH.x)); float w=exp(-(al+5.5)*(al+5.5)/42.25-lt*lt/10.24)*uV; p.y+=w*k*1.9; p.xz+=vec2(-uH.z,uH.x)*sign(lt)*w*k*1.4; float bx=step(abs(lt),1.05)*step(abs(al),2.5)*step(q.y,2.1)*step(-.2,q.y); gIn=bx; return p; }';

  RT.makeAir = sc => {
    {
      const n = 260,
        g = new T.InstancedBufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      const a = [];
      for (let i = 0; i < n; i++) a.push(r(), r(), r(), r());
      g.setAttribute('aS', new T.InstancedBufferAttribute(new Float32Array(a), 4));
      const m = new T.ShaderMaterial({
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        uniforms: Object.assign({}, U, A),
        vertexShader: `attribute vec4 aS; varying vec2 vU; varying float vR,vL,vB; uniform vec3 uSun; float gIn=0.; ${DRIFT}
      void main(){ vec3 B=vec3(58.,17.,80.); float R=aS.w,t=uTime; vec3 p=aS.xyz*B; p.y-=t*(.65+.55*R); p.x+=t*1.5+sin(t*1.3+R*40.)*.9; p.z+=t*.4+cos(t*1.05+R*70.)*.8; p=drift(p,B,.35+.65*fract(R*17.)); float s=(.075+.055*fract(R*9.7))*(1.-gIn)*(.42+.58*smoothstep(3.,14.,distance(p,cameraPosition)));
        float a1=t*(1.6+2.6*R)+R*80.,a2=t*(1.1+1.9*fract(R*5.3))+R*31.; vec3 X=vec3(cos(a1),sin(a1)*.6,sin(a1)*.8),N0=vec3(sin(a2)*.7,cos(a2),.45); vec3 Z=normalize(cross(X,N0)),Y=cross(Z,X); vec3 w=p+(X*position.x+Y*position.y)*s; vU=position.xy; vR=fract(R*7.7); vL=abs(dot(Z,uSun)); vec4 mv=viewMatrix*vec4(w,1.); vB=pow(max(dot(normalize(w-cameraPosition),uSun),0.),2.); if(-mv.z<2.6) mv.xyz*=0.; gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `varying vec2 vU; varying float vR,vL,vB; uniform vec3 uSunC,uAmb,uGlow; void main(){ /* a round aspen leaf: fine teeth, a small tip, a stalk and pale veins */
        float a=atan(vU.y,vU.x),r=length(vU),d=r*(1.13-.15*cos(a)+.014*cos(a*25.))-.05*exp(-a*a*26.); float y=abs(vU.y),f=max(fwidth(d),.01); float al=1.-smoothstep(1.-f,1.+f*.3,d); al=max(al,(1.-smoothstep(.02,.035+f,y))*step(vU.x,-.6)*step(r,.99)); if(al<.02) discard;
        vec3 c=mix(vec3(.98,.77,.15),vec3(.94,.52,.12),smoothstep(.45,1.,vR)); c=mix(c,vec3(.72,.40,.10),smoothstep(.62,1.02,d)*.55*vR); float v=abs(fract((vU.x-y*.95)*2.6+.5)-.5)/2.6; c*=1.+.20*(1.-smoothstep(.0,.05,y))+.13*(1.-smoothstep(.0,.045,v))*smoothstep(.05,.12,y)-.05; gl_FragColor=vec4(c*(uAmb+uSunC*(.20+.60*vL))*.86+uGlow*vB*.5,al); }`
      });
      leaves = RT.unseen(new T.Mesh(g, m));
      leaves.n = n;
      leaves.frustumCulled = false;
      leaves.matrixAutoUpdate = false;
      leaves.visible = false;
      sc.add(leaves);
    }
    const points = (n, B, vs, fs, add) => {
      const g = new T.BufferGeometry(),
        a = [],
        z = [];
      for (let i = 0; i < n; i++) {
        a.push(r(), r(), r(), r());
        z.push(0, 0, 0);
      }
      g.setAttribute('position', new T.Float32BufferAttribute(z, 3));
      g.setAttribute('aS', new T.Float32BufferAttribute(a, 4));
      const m = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: add ? T.AdditiveBlending : T.NormalBlending,
        uniforms: Object.assign({ uK: { value: 0 } }, U, A),
        vertexShader: `attribute vec4 aS; varying float vA; uniform float uPR,uK; uniform vec3 uSun; float gIn=0.; ${DRIFT} void main(){ float R=aS.w,t=uTime; vec3 B=vec3(${B}); vec3 p=aS.xyz*B; ${vs} }`,
        fragmentShader:
          'varying float vA; uniform vec3 uSunC,uAmb,uGlow; void main(){ float q=length(gl_PointCoord-.5)*2.; ' +
          fs +
          ' }'
      });
      const p = RT.unseen(new T.Points(g, m));
      p.n = n;
      p.frustumCulled = false;
      p.matrixAutoUpdate = false;
      p.visible = false;
      p.renderOrder = 4;
      sc.add(p);
      return p;
    };
    flakes = points(
      1500,
      '30.,14.,40.',
      'p.y-=t*(.7+.6*R); p.x+=t*2.1+sin(t*.9+R*50.)*.8; p.z+=t*.6+cos(t*.8+R*33.)*.7; p=drift(p,B,.5); vec4 mv=viewMatrix*vec4(p,1.); float z=-mv.z; gl_Position=projectionMatrix*mv; gl_PointSize=clamp((34.+30.*R)/max(z,.6),1.5,8.)*uPR; vA=uK*(1.-gIn)*(1.-smoothstep(12.,27.,z))*smoothstep(1.,3.,z)*(.55+.45*R);',
      'gl_FragColor=vec4(min(uAmb*1.05+uSunC*.55,1.),vA*(1.-smoothstep(.35,1.,q)));'
    );
    motes = points(
      520,
      '26.,10.,34.',
      'p.y+=sin(t*.35+R*60.)*.7+t*.05; p.x+=t*.45+sin(t*.5+R*21.)*.6; p.z+=cos(t*.42+R*47.)*.6; p=drift(p,B,.8); vec4 mv=viewMatrix*vec4(p,1.); float z=-mv.z; gl_Position=projectionMatrix*mv; gl_PointSize=clamp((15.+13.*R)/max(z,.6),1.,4.5)*uPR; float f=max(dot(normalize(p-cameraPosition),uSun),0.); vA=uK*(1.-gIn)*(1.-smoothstep(10.,23.,z))*smoothstep(1.2,3.,z)*(.10+.9*pow(f,5.))*(.6+.4*sin(t*(1.+R)+R*90.));',
      'gl_FragColor=vec4(uSunC*.55+uGlow*.8,vA*(1.-smoothstep(.1,1.,q)));',
      true
    );
    /* tumbleweed: a loose ball of curved twigs */
    {
      const b = new Build(),
        q = rng(8);
      for (let i = 0; i < 90; i++) {
        const a = q() * TAU,
          e = Math.acos(2 * q() - 1),
          tw = q() * TAU,
          R0 = 0.3 + 0.17 * q(),
          n = new T.Vector3(Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)),
          t = new T.Vector3(Math.cos(tw), Math.sin(tw), 0.3).cross(n).normalize(),
          s = new T.Vector3().crossVectors(n, t),
          w = 0.008,
          L = 0.5 + 0.8 * q(),
          p = [],
          idx = [];
        for (let k = 0; k <= 4; k++) {
          const f = (k / 4 - 0.5) * L * 2,
            c = n
              .clone()
              .multiplyScalar(Math.cos(f))
              .addScaledVector(t, Math.sin(f))
              .multiplyScalar(R0 * (1 + 0.14 * Math.sin(f * 3 + i)));
          for (const g of [-1, 1]) p.push(c.x + s.x * w * g, c.y + s.y * w * g, c.z + s.z * w * g);
          if (k < 4) {
            const j = k * 2;
            idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
          }
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        b.add(g, RT.mixc(lin(0x8d7350), lin(0xc2a878), q()), { puff: [0, 0, 0, 0.8] });
      }
      weeds = new T.InstancedMesh(b.done(), RT.lit('weed', { side: T.DoubleSide }), WN);
      weeds.frustumCulled = false;
      weeds.visible = false;
      sc.add(weeds);
      RT.casts(weeds, { tile: 2 });
      for (let i = 0; i < WN; i++) wd.push({ d: -1e9, u: 0, v: 0, a: 0, s: 1 });
    }
    /* headlight beams: seen from the side as faint cones of lit air */
    {
      const n = 18,
        L = 24,
        p = [],
        uv = [],
        ix = [];
      for (let k = 0; k <= 6; k++)
        for (let i = 0; i <= n; i++) {
          const f = k / 6,
            a = (i / n) * TAU,
            z = 0.1 + f * L,
            R0 = 0.07 + f;
          p.push(Math.cos(a) * (R0 * 3.1), Math.sin(a) * (0.07 + f * 0.95) - f * 0.55, -z);
          uv.push(f, 0);
        }
      for (let k = 0; k < 6; k++)
        for (let i = 0; i < n; i++) {
          const a = k * (n + 1) + i;
          ix.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
        }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(ix);
      g.computeVertexNormals();
      const m = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        uniforms: { uK: { value: 0 } },
        vertexShader:
          'varying float vF; varying vec3 vN,vV; void main(){ vF=uv.x; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=mv.xyz; gl_Position=projectionMatrix*mv; }',
        fragmentShader:
          'varying float vF; varying vec3 vN,vV; uniform float uK; void main(){ float e=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(vec3(1.,.86,.62)*uK*pow(max(1.-vF,0.),2.2)*smoothstep(.0,.05,vF)*e*e,1.); }'
      });
      beams = new T.Group();
      for (const s of [-1, 1]) {
        const o = RT.unseen(new T.Mesh(g, m));
        o.s = s;
        o.frustumCulled = false;
        o.renderOrder = 5;
        beams.add(o);
      }
      beams.mat = m;
      beams.visible = false;
      sc.add(beams);
    }
    {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(12), 3));
      g.setAttribute('uv', new T.Float32BufferAttribute([0, -1, 0, 1, 1, 1, 1, -1], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      const m = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        uniforms: { uK: { value: 0 } },
        vertexShader:
          'varying vec2 vT; void main(){ vT=uv; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.); gl_Position=p.xyww; }',
        fragmentShader:
          'varying vec2 vT; uniform float uK; void main(){ float a=pow(max(vT.x,0.),2.5)*max(1.-vT.y*vT.y,0.); gl_FragColor=vec4(vec3(.82,.90,1.)*a*uK,1.); }'
      });
      star = new T.Mesh(g, m);
      star.frustumCulled = false;
      star.renderOrder = -7;
      star.visible = false;
      star.wait = 4;
      sc.add(star);
    }
  };
  const a0 = new T.Vector3(),
    a1 = new T.Vector3(),
    sd = new T.Vector3();
  RT.stepAir = (dt, cam, c, night, pr) => {
    if (!leaves) return;
    const L = RT.light,
      s = RT.sky.sun,
      h = RT.sky.hemi,
      k = 1 - 0.82 * night,
      f = cam.getWorldDirection(AX);
    A.uC.value.set(cam.position.x + f.x * 16, cam.position.y - 1.5, cam.position.z + f.z * 16);
    A.uCar.value.set(c.x, c.y, -c.d);
    A.uH.value.set(Math.sin(c.phi), 0, -Math.cos(c.phi));
    A.uV.value = clamp(c.v / 24, 0, 1.3);
    A.uPR.value = pr;
    const q = clamp(s.intensity / 3.4),
      w = L.warm || [1, 1, 1];
    A.uSunC.value.set(w[0] * q * 0.75, w[1] * q * 0.75, w[2] * q * 0.75);
    A.uAmb.value.set(
      h.color.r ** 0.45 * 0.46 * k + 0.05,
      h.color.g ** 0.45 * 0.46 * k + 0.05,
      h.color.b ** 0.45 * 0.46 * k + 0.06
    );
    const calm = RT.inTunnel ? 0 : 1,
      as = RT.weight(c.d, 0) * calm,
      al = RT.weight(c.d, 1) * calm;
    leaves.geometry.instanceCount = Math.floor(leaves.n * as);
    leaves.visible = as > 0.02;
    const hi = al * ss(150, 240, RT.baseY(c.d));
    flakes.visible = hi > 0.02;
    flakes.material.uniforms.uK.value = hi * (0.9 - 0.35 * night);
    const low = ss(0.55, 0.1, Math.abs(U.uSun.value.y)) * L.sunUp;
    motes.visible = calm * low * (1 - al) > 0.02;
    motes.material.uniforms.uK.value = low * (1 - al) * 0.85;
    /* tumbleweeds roll across the open desert now and then */
    const open = Math.max(RT.weight(c.d, 5), RT.weight(c.d, 6) * 0.8, RT.weight(c.d, 4) * 0.5);
    weeds.visible = open > 0.3;
    if (weeds.visible)
      wd.forEach((o, i) => {
        if (o.d < c.d - 45 || o.d > c.d + 700 || Math.abs(o.u) > 90) {
          if (r() < dt * 0.16 * open) {
            o.sd = r() < 0.75 ? -1 : 1;
            o.d = c.d + 170 + 260 * r();
            o.u = o.sd * (30 + 34 * r());
            o.v = (2.6 + 2.6 * r()) * -o.sd;
            o.s = 0.75 + 0.7 * r();
            o.w = (r() - 0.5) * 1.6;
          } else if (o.d < c.d - 45) o.d = -1e9;
        }
        if (o.d < c.d - 60) {
          M.makeScale(0, 0, 0);
          weeds.setMatrixAt(i, M);
          return;
        }
        const g = 0.55 + 0.45 * Math.sin(U.uTime.value * 0.7 + i * 2);
        let v = o.v * g;
        const gap = o.d - c.d,
          du = c.u - o.u;
        if (Math.abs(gap) < 7 && Math.abs(du) < 5) {
          v -= Math.sign(du) * c.v * 0.32 * (1 - Math.abs(du) / 5);
          o.d += c.v * 0.35 * dt * (gap > 0 ? 1 : 0);
        }
        o.u += v * dt;
        o.d += o.w * dt;
        o.a -= (v * dt) / (0.42 * o.s);
        const hop = Math.abs(Math.sin(o.a * 0.55 + i)) * 0.22 * g,
          x = RT.worldX(o.d, o.u),
          y = RT.groundAt(o.d, o.u);
        P.set(x, y + 0.4 * o.s + hop, -o.d);
        Q.setFromAxisAngle(AX.set(0, 0, 1), o.a);
        Q2.setFromAxisAngle(AX.set(1, 0, 0), i * 2 + o.a * 0.3);
        Q.multiply(Q2);
        M.compose(P, Q, S.setScalar(o.s));
        weeds.setMatrixAt(i, M);
      });
    if (weeds.visible) weeds.instanceMatrix.needsUpdate = true;
    /* beams follow the lamps */
    const on = c.lights * ss(0.15, 0.75, night) * (c.view === 1 && !RT.camState.vista ? 0.35 : 1);
    {
      /* where the air itself is lit (fx.js) the beams are part of it. Phones that leave that out get two cones of thin glow instead */
      const l = RT.fx.lamps[0],
        d = U.uHeadD.value;
      l.p.set(U.uHeadP.value.x, U.uHeadP.value.y, U.uHeadP.value.z, on * 2.6);
      l.d.set(d.x, d.y, d.z, 0.9);
    }
    beams.visible = on > 0.02 && RT.fx.level < 2;
    if (beams.visible) {
      const m = c.model,
        e = SPEC[c.type].head;
      m.g.updateMatrixWorld();
      for (const b of beams.children) {
        b.position.set(b.s * e[0], e[1], e[2]).applyMatrix4(m.body.matrixWorld);
        b.quaternion.copy(m.g.quaternion);
      }
      beams.mat.uniforms.uK.value = on * 0.2;
    }
    /* a shooting star every so often once it is properly dark */
    if (star.t > 0) {
      star.t -= dt;
      const e = 1 - star.t / star.T,
        u = e * star.len,
        tail = Math.max(0, u - 0.16);
      const at = (v, o) => o.copy(star.a).addScaledVector(star.b, v).normalize();
      at(tail, a0);
      at(u, a1);
      sd.crossVectors(a0, a1).normalize().multiplyScalar(0.0016);
      const p = star.geometry.attributes.position;
      p.setXYZ(0, a0.x - sd.x, a0.y - sd.y, a0.z - sd.z);
      p.setXYZ(1, a0.x + sd.x, a0.y + sd.y, a0.z + sd.z);
      p.setXYZ(2, a1.x + sd.x, a1.y + sd.y, a1.z + sd.z);
      p.setXYZ(3, a1.x - sd.x, a1.y - sd.y, a1.z - sd.z);
      p.needsUpdate = true;
      star.material.uniforms.uK.value = Math.sin(Math.PI * clamp(e * 1.05)) * night;
      star.visible = star.t > 0;
    } else {
      star.visible = false;
      if (night > 0.7 && (star.wait -= dt) < 0) {
        star.wait = 7 + 13 * r();
        const y = Math.atan2(f.x, -f.z) + (r() - 0.5) * 1.0,
          el = 0.34 + 0.42 * r(),
          g = r() < 0.5 ? -1 : 1;
        star.a = new T.Vector3(Math.sin(y) * Math.cos(el), Math.sin(el), -Math.cos(y) * Math.cos(el));
        star.b = new T.Vector3(Math.cos(y) * g, -0.35 - 0.3 * r(), Math.sin(y) * g).normalize();
        star.len = 0.3 + 0.25 * r();
        star.t = star.T = 0.55 + 0.4 * r();
      }
    }
  };
  /* nothing in the air, for a still picture */
  RT.clearAir = () => {
    for (const o of [leaves, flakes, motes, weeds, beams, star]) o.visible = false;
  };
  RT.airTest = () => ({ leaves, flakes, motes, weeds, beams, star, wd });
})();
