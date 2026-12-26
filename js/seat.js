'use strict';
/* seat.js: the view from the driver's seat. The shapes are in models/*-in.json. This file gives them leather, wood and cloth, lets the sun in through the
   windows and nowhere else, and works the dials, the mirrors and the few things that swing or lean on the dashboard. */
(() => {
  const { T, clamp, lerp, ss, damp, lin, TAU, U, cu, Build } = RT;

  /* everything the shader needs to know about the car, in the car's own space: x right, y up, z back */
  const su = {
    uCarI: { value: new T.Matrix4() },
    uSunL: { value: new T.Vector3(0, 1, 0) },
    uWa: { value: new T.Vector3() },
    uWb: { value: new T.Vector3() },
    uSA: { value: new T.Vector4() },
    uSZ: { value: new T.Vector4() },
    uSk: { value: 0 },
    uBk: { value: new T.Vector4() },
    uWc: { value: new T.Vector4() },
    uWn: { value: new T.Vector3(0, 0, 1) },
    uRd: { value: new T.Vector4() },
    uDay: { value: 1 },
    uGl: { value: new T.Vector3() },
    uMc: { value: [0, 1, 2].map(() => new T.Vector4()) },
    uMn: { value: [0, 1, 2].map(() => new T.Vector3(0, 0, 1)) },
    uRest: { value: new T.Vector4() },
    uSide: { value: new T.Vector4() },
    uLand: { value: new T.Vector3() },
    uWood: { value: new T.Vector3() },
    uGold: { value: new T.Vector3() },
    uTr: { value: new T.Vector2() },
    uLamp: cu.uLamp
  };
  const PARS = `varying vec3 vK,vLp,vPp,vPn; varying float vV; uniform mat4 uCarI; uniform vec3 uSunL,uWa,uWb,uWn,uGl; uniform vec4 uSA,uSZ,uBk,uWc,uRd,uMc[3],uRest,uSide; uniform vec3 uMn[3],uLand,uWood,uGold; uniform vec2 uTr; uniform float uSk,uDay,uLamp; float gLit; vec3 gBump;
float rtEdge(float d,float s){ return smoothstep(-s,s,d); }
float rtBack(vec3 p,vec3 d,float s){ if(d.z<.02) return 0.; float t=(uBk.x-p.z)/d.z; vec3 h=p+d*t; return t>0.?rtEdge(min(min(h.y-uBk.y,uBk.z-h.y),uBk.w-abs(h.x)),s):0.; }
float rtSide(vec3 p,vec3 d,float s){ float sx=d.x<0.?-1.:1.,k=(uSA.w-uSA.y)/(uSA.z-uSA.x),q=sx*d.x-k*d.y; if(q<.02) return 0.; float t=(uSA.y+k*(p.y-uSA.x)-sx*p.x)/q; if(t<-.03) return 0.; vec3 h=p+d*t; return rtEdge(min(min(h.y-uSA.x,uSA.z-h.y),max(min(h.z-uSZ.x-(h.y-uSA.x)*uSk,uSZ.y-h.z),min(h.z-uSZ.z,uSZ.w-h.z))),s); }
float rtFront(vec3 p,vec3 d,float s){ vec2 g=uWb.xy-uWa.xy; float L=length(g); vec3 n=vec3(0.,-g.y,g.x)/L; float k=dot(d,n); if(k>-.02) return 0.; float t=dot(vec3(0.,uWa.xy)-p,n)/k; if(t<0.) return 0.; vec3 h=p+d*t; float v=(h.y-uWa.x)/(uWb.x-uWa.x); return rtEdge(min(min(v,1.-v)*L,mix(uWa.z,uWb.z,v)-abs(h.x)),s); }
/* does a straight line from p along d leave through glass? */
float rtOut(vec3 p,vec3 d,float s){ return max(rtFront(p,d,s),max(rtSide(p,d,s),rtBack(p,d,s))); }
/* the road behind, for the mirrors: the lane you are in, the land beside it and the hills */
vec3 rtRear(vec3 P,vec3 r){ vec3 c; float a=atan(r.x,r.z); if(r.y<-.004){ float t=(P.y-uRd.x)/-r.y; vec3 g=(uCarI*vec4(P+r*t,1.)).xyz; float u=g.x+uRd.y-uRd.z*g.z*g.z*.5,w=max(fwidth(u),.02),s=uRd.w-g.z; vec4 n=texture2D(uNoise,vec2(u*.05,s*.04)),m=texture2D(uNoise,vec2(u*.011,s*.006)); float e=dot(uGround,vec3(.36)); vec3 rd=vec3(.80,.79,.82)*e*(.86+.2*n.r);
    rd=mix(rd,vec3(1.25)*e*1.9,1.-smoothstep(.06,.06+w,abs(abs(u)-3.62))); rd=mix(rd,vec3(2.1,1.3,.2)*e,(1.-smoothstep(.07,.07+w,abs(u)))*step(mod(s,12.),3.4+w*2.)); c=mix(rd,uLand*(.62+.75*m.g+.3*n.b),smoothstep(-w,w,abs(u)-4.5-(n.g-.5))); vec3 hz=rtHaze(r); c=mix(c,hz*hz,1.-exp(-t/700.)); }
  else { vec3 k=rtSky(r); c=k*k; float cl=smoothstep(.46,.74,texture2D(uNoise,r.xz/(abs(r.y)+.35)*.09).r); c=mix(c,uCloudT*uCloudT,cl*.45*(1.-uNight)*smoothstep(.02,.2,r.y)); }
  float h=.018+.10*texture2D(uNoise,vec2(a*.32,.83)).r*texture2D(uNoise,vec2(a*1.3,.21)).g*2.; vec3 hz=rtHaze(r); c=mix(c,mix(hz*hz,uLand*.8,.42),smoothstep(h+.004,h-.004,r.y)*step(-.004,r.y));
  if(uTr.x>.01){ vec3 q=mat3(uCarI)*r; float b=abs(atan(q.x,q.z)-uRd.z*30.),tn=texture2D(uNoise,vec2(a*2.3,.47)).b,ts=texture2D(uNoise,vec2(a*7.,.13)).b; h=uTr.x*(.012+.075*tn+.30*rtSs(.10,1.1,b))*(.55+.9*ts)*rtSs(.015,.10,b); vec3 tc=mix(uWood,uGold,smoothstep(.5-uTr.y*.3,.62-uTr.y*.3,texture2D(uNoise,vec2(a*3.1,r.y*4.+.3)).g)*min(1.,uTr.y*4.))*(.6+.8*texture2D(uNoise,vec2(a*9.,r.y*9.)).a); c=mix(c,tc,smoothstep(h+.004,h-.004,r.y)*step(-.010,r.y)); }
  return c; }
/* a mirror: which way it is turned comes from the model, and it bulges a little so more of the road fits in */
vec3 rtGlass(vec3 P,vec3 vd,vec3 room){ bool door=abs(vLp.x)>.62; vec4 mc=door?(vLp.x<0.?uMc[1]:uMc[2]):uMc[0]; vec3 mn=door?(vLp.x<0.?uMn[1]:uMn[2]):uMn[0]; mat3 M=mat3(uCarI); vec3 rl=reflect(M*vd,normalize(mn+(vLp-mc.xyz)*mc.w)),c=rtRear(P,rl*M); float s=vLp.x<0.?-1.:1.;
  if(door){ float q=-s*rl.x,t=(s*vLp.x-uSide.w)/max(q,1e-4); vec3 h=vLp+rl*t; float on=step(.002,q)*smoothstep(uBk.x+.02,uBk.x-.02,h.z)*smoothstep(1.62,1.58,h.y); c=mix(c,mix(uSide.rgb*uDay*1.15,vec3(.02)+.35*rtSky(vec3(0.,.5,.86)),smoothstep(uSA.x-.01,uSA.x+.01,h.y)),on); }
  else { vec3 h=vLp+rl*(uRest.z-vLp.z)/max(rl.z,.05); vec2 b=abs(vec2(abs(h.x)-uRest.x,h.y-uRest.y))-vec2(uRest.w,.07)+.04; float on=max(smoothstep(.006,-.006,length(max(b,0.))-.04),smoothstep(.006,-.006,abs(abs(h.x)-uRest.x)-.075)*step(h.y,uRest.y)); float tz=(uBk.x-vLp.z)/max(rl.z,.05); vec3 bk=vLp+rl*tz; float w=rtEdge(min(min(bk.y-uBk.y,uBk.z+.17-bk.y),uBk.w-abs(bk.x)),.012); c=mix(room*.45,c,w*(1.-on)); c=mix(c,room*vec3(.42,.27,.17),on*.8); }
  return c*vec3(.88,.93,.96); }
vec2 rtFlat(vec3 q,vec3 n){ n=abs(n); return n.x>n.y&&n.x>n.z?q.zy:n.y>n.z?q.xz:q.xy; }`;
  /* what things are made of. vK.x: 3 a dial with a lamp behind it, 4 a lamp, 5 leather, 6 cloth, 7 wood, 8 carpet, 9 looking glass */
  const STUFF =
    polar => `{ gBump=vec3(0.); vec2 q=rtFlat(vPp,vPn); float kd=vK.x,near=1.-smoothstep(.9,2.6,length(vFogW)); vec4 L=texture2D(uNoise,q*1.7+.3);
  if(kd>4.5&&kd<5.5){ vec2 g=q*3.6; float a=texture2D(uNoise,g).a,b=texture2D(uNoise,g+vec2(.0032,0.)).a,c=texture2D(uNoise,g+vec2(0.,.0032)).a; diffuseColor.rgb*=(.84+.32*L.g)*(1.+(a-.5)*.16*near); gBump=vec3(a-b,a-c,0.)*.19*near; }
  else if(kd>5.5&&kd<6.5){ vec2 g=q*176.,f=fract(g)-.5; float w=fwidth(g.x)+fwidth(g.y); diffuseColor.rgb*=(.94+.12*L.r)*(1.-.22*(1.-smoothstep(.10,.20+w*.5,length(f)))*(1.-smoothstep(.2,.9,w))); }
  else if(kd>6.5&&kd<7.5){ ${
    polar
      ? `float a=atan(vPp.x,vPp.y)*.15915,a1=fract(a),r=length(vPp.xy)-uWc.w; if(fwidth(a)>fwidth(a1)) a=a1; /* no seam where the angle starts over */ float n=texture2D(uNoise,vec2(a,r*5.+vPp.z*4.)).r,m=texture2D(uNoise,vec2(a*5.,r*46.+vPp.z*31.)).b,g=.5+.5*sin(r*150.+vPp.z*110.+n*17.); diffuseColor.rgb*=mix(vec3(.46,.40,.36),vec3(1.32,1.24,1.10),clamp(g*.62+m*.55-.08,0.,1.));`
      : `vec2 w=q; if(abs(vPn.y)>.7){ w=q.yx; w.x+=floor(w.y/.1188+.5)*.37; } float n=texture2D(uNoise,vec2(w.x*.42,w.y*2.6)).r,m=texture2D(uNoise,vec2(w.x*1.9,w.y*44.)).b,l=texture2D(uNoise,vec2(w.x*.8,w.y*13.)).g,g=.5+.5*sin(w.y*175.+n*15.); diffuseColor.rgb*=mix(vec3(.58,.50,.44),vec3(1.26,1.20,1.10),clamp(g*.34+m*.42+l*.42-.10,0.,1.));`
  } }
  else if(kd>7.5&&kd<8.5) diffuseColor.rgb*=.55+.9*texture2D(uNoise,q*5.).a*near+.45*(1.-near); }`;
  const LIGHT = `{ gLit=rtOut(vLp,uSunL,.014); float k=dot(uSunL,uWn); if(abs(k)>.06){ float t=dot(uWc.xyz-vLp,uWn)/k; if(t>.035&&t<1.1){ vec3 h=vLp+uSunL*t-uWc.xyz; gLit*=1.-.88*(1.-smoothstep(.008,.020+t*.012,abs(length(h)-uWc.w))); } }
  reflectedLight.directDiffuse*=gLit*1.75; { vec3 wn=inverseTransformDirection(normal,viewMatrix); float ao=pow(vK.z,.62); reflectedLight.indirectDiffuse*=ao*(.62+2.9*vV);
  /* the bright road and bonnet light the roof and pillars from below */
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*mix(uGround,vec3(dot(uGround,vec3(.34))),.6)*max(0.,.40-wn.y*.60)*ao*(.62+2.2*vV)*uDay; }
  /* a little of what the sun puts on the seats and doors comes back to everything */
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.86,.68)*uDay*vK.z*.085; }`;
  const END = `{ vec3 vd=normalize(vFogW),wn=inverseTransformDirection(normal,viewMatrix),rf=reflect(vd,wn),rl=mat3(uCarI)*rf; float kd=vK.x,mt=step(1.001,vK.y),sh=vK.y-mt,nv=clamp(-dot(vd,wn),0.,1.); vec3 room=mix(vec3(.035,.028,.023),vec3(.34,.31,.25),rtSs(-.25,.6,rl.y))*uDay;
  if(kd>8.5) outgoingLight=rtGlass(vFogW+cameraPosition,vd,room);
  else { float w=rtOut(vLp,rl,.05); vec3 env=mix(room,rtEnv(rf),w); float f0=mix(.040,.62,mt),fr=f0+(1.-f0)*pow(1.-nv,5.)*mix(.6,1.,mt),oc=mix(1.,vK.z,.8);
    outgoingLight=mix(outgoingLight,outgoingLight*.25,mt*sh); outgoingLight+=env*fr*sh*oc*mix(vec3(1.2),diffuseColor.rgb*1.5,mt);
    outgoingLight+=vec3(1.,.93,.82)*(pow(max(dot(rf,uSun),0.),220.)*mix(.9,2.2,mt)+pow(max(dot(rf,uSun),0.),20.)*.14)*sh*oc*gLit*(1.-uNight)*smoothstep(-.02,.05,uSun.y);
    if(kd>3.5&&kd<4.5) outgoingLight+=diffuseColor.rgb*mix(.10,1.15,uLamp); else if(kd>2.5&&kd<3.5) outgoingLight+=diffuseColor.rgb*vec3(1.,.72,.42)*uLamp*(.25+1.25*uNight);
    /* the dials throw a warm glow after dark */
    outgoingLight+=diffuseColor.rgb*vec3(1.,.55,.20)*uLamp*uNight*.55*exp(-rtSq(length(vLp-uGl)/.30))*vK.z; } }`;
  /* one material for the cabin, one for the wheel (its grain runs round the rim), and one for each thing with a picture on it. They share three programs between them */
  const made = {};
  const cab = (key, map) => {
    if (made[key]) return made[key];
    const wheel = key === 'wheel',
      m = RT.lit('cab' + (map ? 'pic' : wheel ? 'wheel' : ''), {
        map,
        vc: !map,
        uniforms: Object.assign({}, su, { uCloudT: U.uCloudT }),
        vpars:
          'attribute vec3 aK; attribute float aV; varying vec3 vK,vLp,vPp,vPn; varying float vV; uniform mat4 uCarI;',
        vmain: 'vK=aK; vV=aV; vPp=position; vPn=normal; vLp=(uCarI*modelMatrix*vec4(position,1.)).xyz;',
        fpars: 'uniform vec3 uCloudT;\n' + RT.ENV + '\n' + PARS,
        fcolor: STUFF(wheel),
        fnormal:
          '{ vec3 t=normalize(cross(normal,vec3(.31,.89,.33))); normal=normalize(normal+t*gBump.x+cross(normal,t)*gBump.y); }',
        flight: LIGHT,
        fend: END
      });
    const old =
      m.onBeforeCompile; /* the car's own roof is in the coarse shadow picture too. Here the windows say where the sun gets in, so only look for shade more than 5 m away: trees and cliffs */
    m.onBeforeCompile = sh => {
      old(sh);
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        T.ShaderChunk.lights_fragment_begin.replace(
          'directionalLightShadow.shadowBias',
          '(directionalLightShadow.shadowBias-.0095)'
        )
      );
    };
    return (made[key] = m);
  };

  /* what stands beside the road behind you, for each kind of country: ground, how many trees, how many of them gold */
  const LAND = [
      [0x9a8c3c, 1, 0.8],
      [0x7f8558, 0.75, 0.1],
      [0xb5633a, 0.1, 0],
      [0xa97a50, 0.55, 0],
      [0xc4835a, 0, 0],
      [0xc4602f, 0, 0],
      [0xb08a58, 0.12, 0]
    ].map(([c, a, b]) => [...lin(c), a, b]),
    WOOD = lin(0x34431f),
    GOLD = lin(0xd29a22);

  /* ---------- dials ---------- */
  const INK = '#f3e6c8',
    art = (w, h, f) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      f(c.getContext('2d'), w, h);
      const t = new T.CanvasTexture(c);
      t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 4;
      t.pic = c;
      return t;
    };
  const face = f =>
    art(512, 512, (x, w) => {
      x.fillStyle = '#0d0e10';
      x.fillRect(0, 0, w, w);
      const g = x.createRadialGradient(256, 200, 20, 256, 256, 256);
      g.addColorStop(0, '#23252a');
      g.addColorStop(1, '#0b0c0e');
      x.fillStyle = g;
      x.fillRect(0, 0, w, w);
      x.translate(256, 256);
      x.strokeStyle = x.fillStyle = INK;
      x.lineCap = 'butt';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      f(x);
    });
  const tickm = (x, a, r0, r1, w) => {
    x.lineWidth = w;
    x.beginPath();
    x.moveTo(Math.sin(a) * r0, -Math.cos(a) * r0);
    x.lineTo(Math.sin(a) * r1, -Math.cos(a) * r1);
    x.stroke();
  };
  const SW = 2.2,
    dials = () =>
      dials.t ||
      (dials.t = [
        face(x => {
          for (let v = 0; v <= 100; v += 5) {
            const a = lerp(-SW, SW, v / 100);
            tickm(x, a, v % 10 ? 222 : 206, 240, v % 10 ? 4 : 9);
            if (v % 20 === 0) {
              x.font = '700 58px Overpass,Arial,sans-serif';
              x.fillText(v, Math.sin(a) * 160, -Math.cos(a) * 160 + 4);
            }
          }
          x.font = '700 27px Overpass,Arial,sans-serif';
          x.fillText('mph', 0, 56);
        }),
        face(x => {
          for (let i = 0; i < 60; i++) tickm(x, (i / 60) * TAU, i % 5 ? 226 : 204, 240, i % 5 ? 3 : 10);
          x.font = '700 64px Overpass,Arial,sans-serif';
          for (const [n, a] of [
            [12, 0],
            [3, 1],
            [6, 2],
            [9, 3]
          ])
            x.fillText(n, Math.sin((a * TAU) / 4) * 158, -Math.cos((a * TAU) / 4) * 158 + 5);
          x.font = '700 21px "National Park",Overpass,sans-serif';
          x.fillText('FOUR CORNERS', 0, 78);
        }),
        face(x => {
          for (let i = 0; i <= 4; i++) tickm(x, lerp(-1.15, 1.15, i / 4), i % 2 ? 190 : 165, 232, 14);
          x.font = '800 92px Overpass,Arial,sans-serif';
          x.fillText('E', -150, 62);
          x.fillText('F', 150, 62);
          x.fillStyle = '#e8622c';
          x.fillRect(-26, 118, 52, 66);
          x.fillRect(30, 132, 12, 42);
        })
      ]);
  /* flat pieces carry the same extra numbers as the modelled ones: kind, shine, shade, sky */
  const extra = (g, k, s, v = 0.3) => {
    const n = g.attributes.position.count,
      a = new Float32Array(n * 3),
      b = new Float32Array(n).fill(v);
    for (let i = 0; i < n; i++) {
      a[i * 3] = k;
      a[i * 3 + 1] = s;
      a[i * 3 + 2] = 1;
    }
    g.setAttribute('aK', new T.BufferAttribute(a, 3));
    g.setAttribute('aV', new T.BufferAttribute(b, 1));
    return g;
  };
  const hand = (l, w, col, back = 0.2, hubr = 0.11) => {
    const s = new T.Shape();
    s.moveTo(-w, -l * back);
    s.lineTo(w, -l * back);
    s.lineTo(w * 0.28, l);
    s.lineTo(-w * 0.28, l);
    const b = new Build();
    b.add(new T.ShapeGeometry(s), col).add(new T.CircleGeometry(l * hubr, 20).translate(0, 0, 0.0006), 0x1b1a19);
    const g = b.done();
    g.deleteAttribute('aK');
    return new T.Mesh(extra(g, 4, 0.1), cab('cabin'));
  };

  /* ---------- a postcard propped up against the glass: the last one you took, or one from the rack ---------- */
  const card = art(320, 220, x => {
    x.fillStyle = '#f7eedb';
    x.fillRect(0, 0, 320, 220);
  });
  let pinned = '';
  RT.pinCard = url => {
    if (!url || url === pinned) return;
    pinned = url;
    const i = new Image();
    i.onload = () => {
      const x = card.pic.getContext('2d'),
        w = 296,
        h = 196,
        k = Math.max(w / i.width, h / i.height),
        sw = w / k,
        sh = h / k,
        own = /^data/.test(url);
      x.fillStyle = '#f7eedb';
      x.fillRect(0, 0, 320, 220);
      x.drawImage(i, (i.width - sw) / 2, Math.max(0, (i.height - sh) * (own ? 0.42 : 0.7)), sw, sh, 12, 12, w, h);
      card.needsUpdate = true;
    };
    i.src = url;
  };

  /* ---------- putting it together ---------- */
  RT.makeCabin = (type, paint, roof) => {
    const g = new T.Group(),
      name = type + '-in',
      out = { g, tick() {} };
    if (!RT.models[name]) return out;
    const H = RT.models[name].head,
      pq = lin(paint),
      dye = { paint, roof, paint_l: pq.map((v, i) => v * 0.62 + 0.012) },
      part = (n, to, m) => {
        const q = RT.modelGeo(name, n, dye);
        if (!q.attributes.aV)
          q.setAttribute('aV', new T.BufferAttribute(new Float32Array(q.attributes.position.count).fill(0.32), 1));
        const o = new T.Mesh(q, m);
        o.receiveShadow = true;
        o.frustumCulled = false;
        to.add(o);
        return o;
      };
    part('in', g, cab('cabin'));
    const sw = new T.Group();
    sw.position.set(H.sw[0], H.sw[1], H.sw[2]);
    sw.rotation.x = -H.sw[3];
    g.add(sw);
    const wheel = part('sw', sw, cab('wheel')),
      ch = new T.Group();
    ch.position.set(...H.charm);
    g.add(ch);
    part('charm', ch, cab('cabin'));
    const hands = [];
    H.dials.forEach((q, i) => {
      const o = new T.Group();
      o.position.set(q[0], q[1], q[2]);
      o.rotation.x = -H.gt;
      const d = new T.Mesh(extra(new T.CircleGeometry(q[3], 48), 3, 0.12), cab('dial' + i, dials()[i]));
      d.receiveShadow = true;
      o.add(d);
      const add = (h, z) => {
        const s = new T.Group();
        s.position.z = z;
        s.add(h);
        o.add(s);
        hands.push(s);
        return s;
      };
      if (i === 0) add(hand(q[3] * 0.84, q[3] * 0.045, 0xf0572a), 0.0035);
      else if (i === 1) {
        add(hand(q[3] * 0.5, q[3] * 0.062, 0xf3e6c8, 0.16, 0.13), 0.003);
        add(hand(q[3] * 0.8, q[3] * 0.042, 0xf3e6c8, 0.16, 0.1), 0.0044);
      } else add(hand(q[3] * 0.82, q[3] * 0.075, 0xf0572a, 0.1, 0.2), 0.003);
      if (i === 0) {
        const w = q[3] * 0.64,
          k = new T.Mesh(extra(new T.PlaneGeometry(w, w * 0.24), 3, 0.1), cab('odo', odo));
        k.position.set(0, -q[3] * 0.42, 0.001);
        o.add(k);
      }
      g.add(o);
    });
    if (H.card) {
      const [x, y, z, w, tl] = H.card,
        k = new T.Mesh(extra(new T.PlaneGeometry(w, w * 0.6875), 0, 0.06, 0.5), cab('card', card));
      k.position.set(x, y, z);
      k.rotation.set(-tl, -0.1, 0, 'YXZ');
      g.add(k);
      k.receiveShadow = true;
    }
    hands[3].rotation.z = -0.62;
    out.wheel = wheel;
    const inv = su.uCarI.value,
      c0 = new T.Vector3(...H.sw.slice(0, 3)),
      n0 = new T.Vector3(0, Math.sin(H.sw[3]), Math.cos(H.sw[3]));
    out.tick = (c, dt, t, body) => {
      const w = H.ws,
        s = H.side,
        b = H.back;
      su.uWa.value.fromArray(w[0]);
      su.uWb.value.fromArray(w[1]);
      su.uSA.value.set(s[0][0], s[0][1], s[1][0], s[1][1]);
      su.uSZ.value.set(s[2][0], s[2][1], s[3][0], s[3][1]);
      su.uSk.value = s[4] ?? 0.66;
      su.uBk.value.fromArray(b);
      su.uWc.value.set(c0.x, c0.y, c0.z, H.r ?? 0.193);
      su.uWn.value.copy(n0);
      su.uGl.value.set(H.dials[2][0], H.dials[2][1], H.dials[2][2] + 0.06);
      H.glass.forEach((q, i) => {
        su.uMc.value[i].set(q[0], q[1], q[2], q[6]);
        su.uMn.value[i].set(q[3], q[4], q[5]);
      });
      su.uRest.value.fromArray(H.rest);
      const pc = lin(paint);
      su.uSide.value.set(pc[0], pc[1], pc[2], H.flank);
      body.updateWorldMatrix(true, false);
      inv.copy(body.matrixWorld).invert();
      su.uSunL.value.copy(U.uSun.value).transformDirection(inv);
      const m = U.uMid.value,
        h = U.uHor.value;
      su.uDay.value =
        (0.3 * m.x * m.x + 0.6 * m.y * m.y + 0.1 * m.z * m.z) * 0.7 +
        (0.3 * h.x * h.x + 0.6 * h.y * h.y + 0.1 * h.z * h.z) * 0.3;
      su.uRd.value.set(c.y, c.u, -(c.k || 0), c.odo % 12000);
      {
        const b = RT.biome(c.d),
          g = U.uGround.value,
          D = RT.dustNow,
          L = [g.x / D[0], g.y / D[1], g.z / D[2]],
          q = LAND[b.a].map((v, i) => lerp(v, LAND[b.b][i], b.t));
        su.uLand.value.set(q[0] * L[0], q[1] * L[1], q[2] * L[2]);
        su.uWood.value.set(WOOD[0] * L[0], WOOD[1] * L[1], WOOD[2] * L[2]);
        su.uGold.value.set(GOLD[0] * L[0], GOLD[1] * L[1], GOLD[2] * L[2]);
        su.uTr.value.set(q[3], q[4]);
      }
      const turn = -(c.k || 0) * 34 - c.steer * 0.3;
      out.turn = damp(out.turn ?? turn, turn, 9, dt);
      wheel.rotation.z = out.turn;
      hands[0].rotation.z = lerp(SW, -SW, clamp((c.v * 2.23694) / 100));
      const hr = (RT.light.hour ?? 12) % 12;
      hands[1].rotation.z = (-hr / 12) * TAU;
      hands[2].rotation.z = -(hr % 1) * TAU;
      ch.rotation.set(-c.acc * 0.05 + Math.sin(t * 2.1) * 0.015, 0, c.lat * 0.055 + Math.sin(t * 1.7) * 0.03);
      const mi = Math.floor((c.miles || 0) / 160.934);
      if (mi !== odo.v) {
        odo.v = mi;
        const x = odo.pic.getContext('2d');
        x.fillStyle = '#050505';
        x.fillRect(0, 0, 200, 48);
        x.font = '700 36px Overpass,Arial,sans-serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        const n = String(mi % 1e6).padStart(6, '0');
        for (let i = 0; i < 6; i++) {
          x.fillStyle = i === 5 ? '#efe4c8' : '#1b1c1f';
          x.fillRect(3 + i * 33, 3, 29, 42);
          x.fillStyle = i === 5 ? '#17181a' : '#f3e6c8';
          x.fillText(n[i], 17.5 + i * 33, 27);
        }
        odo.needsUpdate = true;
      }
    };
    return out;
  };
  const odo = art(200, 48, () => {});
  odo.v = -1;
})();
