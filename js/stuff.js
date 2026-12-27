'use strict';
/* stuff.js: what things are made of. Twelve squares of leather, cloth, walnut and so on, each with its colour, shape, roughness and shade (tex/stuff*.webp), laid on cars,
   cabins, trains and buildings. Also what paint, glass and chrome see around them while the road goes by. */
(() => {
  const { T, U, lerp, lin, mod } = RT;

  /* ---------- the twelve squares ---------- */
  /* uStuffA is colour (.5 leaves it alone) and how rough; uStuffN is slope across, slope up, how open to the sky, and how metallic */
  const S = (RT.stuffU = { uStuffA: { value: null }, uStuffN: { value: null } });
  const KIND = {
    leather: 1,
    cloth: 2,
    walnut: 3,
    carpet: 4,
    paint: 5,
    steel: 6,
    rubber: 7,
    boards: 8,
    sheet: 9,
    plaster: 10,
    wall: 11,
    enamel: 12
  };
  RT.STUFFS = KIND;
  RT.loadStuff = async () => {
    const [c, n, m] = await Promise.all(['stuff', 'stuffn', 'stuffm'].map(k => RT.image('tex/' + k + '.webp')));
    S.uStuffA.value = RT.stack(c, m);
    S.uStuffN.value = RT.stack(n, m, 1);
    S.uStuffN.value.anisotropy = S.uStuffA.value.anisotropy = 4;
  };
  /* the models name their materials (tools/blender); this says which square each of them wears. The rest stay plain */
  const wear = {
    paint:
      'paint roof white cooler rim plate plate2 red kayak solar i_cream i_ivory i_enamel i_navy i_turq i_blue i_gold i_red i_green',
    steel: 'chrome steel brass skin seam mirror tire rod bright flute i_chrome i_steel i_brass',
    leather: 'leather pad i_pad i_leather i_leather2 i_soft paint_l',
    cloth: 'canvas canvas2 olive strap blanket cream curtain cloth tent i_liner i_cloth i_s1 i_s2 i_s3 i_s4 i_s5',
    walnut: 'i_wood i_wood2 i_pine',
    carpet: 'i_carpet',
    rubber: 'black rubber dark inside dash i_black i_dial i_rubber i_cactus',
    boards: 'wood deck',
    sheet: 'rust',
    plaster: 'i_paper i_clay coal'
  };
  const WEAR = {},
    RAIL =
      'black boiler smoke iron red tuscan tuscanD cream teal orange sand grey gun side box hopper tankw yellow'.split(
        ' '
      );
  for (const k in wear) for (const m of wear[k].split(' ')) WEAR[m] = KIND[k];
  RT.wears = (name, model) =>
    /steam|liner|freight/.test(model) && RAIL.includes(name) ? KIND.enamel : WEAR[name] || 0;

  /* k is the number above (0 plain), p and n the spot and the way it faces in the thing's own space, in metres; mt 1 for metal; sh how polished the maker meant it to be.
     c is dyed, gRo, gMt and gAo are set, and gBn is how the surface leans here. rtLay lays any square on at a place of your own choosing */
  RT.STUFF = `uniform highp sampler2DArray uStuffA,uStuffN; vec3 gBn=vec3(0.); float gFk=0.;
const float rtSize[12]=float[12](.24,.05,.5,.12,.4,.3,.09,2.,2.,3.,2.4,2.6);
vec2 rtFlat(vec3 q,vec3 n){ n=abs(n); return n.x>n.y&&n.x>n.z?q.zy:n.y>n.z?q.xz:q.xy; }
vec4 rtLay(float k,vec2 q,float bump,inout vec3 c){
  vec4 a=texture(uStuffA,vec3(q.x,-q.y,k)),b=texture(uStuffN,vec3(q.x,-q.y,k)); c*=a.rgb*2.;
  /* which way across and up run on this surface, as seen from the eye */
  vec3 N=normalize(vNormal),e0=dFdx(vViewPosition),e1=dFdy(vViewPosition); vec2 u0=dFdx(q),u1=dFdy(q); vec3 p1=cross(e1,N),p0=cross(N,e0),X=-(p1*u0.x+p0*u1.x),Y=-(p1*u0.y+p0*u1.y); float m=max(dot(X,X),dot(Y,Y));
  if(m>0.) gBn+=(X*(b.x*2.-1.)+Y*(b.y*2.-1.))*inversesqrt(m)*bump*sign(dot(N,vViewPosition)+1e-6);
  gAo*=b.z; return vec4(a.a,b.w,a.g,b.z); }
void rtMade(float k,vec3 p,vec3 n,float mt,float sh,inout vec3 c){
  gMt=mt; if(k<.5){ gRo=mt>.5?mix(.55,.08,sh):mix(.88,.10,sh); return; }
  int i=int(k-.5+.01); vec4 a=rtLay(float(i),rtFlat(p,n)/rtSize[i],i==4?.022:i==5?.17:1.,c);
  if(i==5) gRo=mix(.52,.07,sh)+(a.x-.30)*mix(.8,.22,sh);
  else if(i==4||i==11){ gRo=mix(.82,.05,sh)+(a.x-.12)*mix(.5,.9,sh); gFk=i==4?step(.8,sh)*smoothstep(.55,.30,dot(c,vec3(.3,.6,.1))):0.; }
  else if(i==2) gRo=mix(.85,a.x,min(sh*1.4,1.)); else gRo=a.x;
  gRo=clamp(gRo,.04,1.); }`;

  /* ---------- what stands beside the road ---------- */
  /* for each kind of country: ground, how many trees and how many of them gold, how high the hills reach */
  const LAND = [
      [0x9a8c3c, 1, 0.8, 0.2],
      [0x7f8558, 0.75, 0.1, 0.26],
      [0xb5633a, 0.1, 0, 0.3],
      [0xa97a50, 0.55, 0, 0.12],
      [0xc4835a, 0, 0, 0.05],
      [0xc4602f, 0, 0, 0.09],
      [0xb08a58, 0.12, 0, 0.12]
    ].map(([c, ...a]) => [...lin(c), ...a]),
    WOOD = lin(0x34431f),
    GOLD = lin(0xd29a22);
  Object.assign(U, {
    uRoad: { value: new T.Vector4(0, -1, 0, 0) } /* which way the road runs (x, z), how far along it we are */,
    uTrees: { value: new T.Vector4() } /* how many trees, how many gold, how high the hills */,
    uLandC: { value: new T.Vector3() },
    uWoodC: { value: new T.Vector3() },
    uGoldC: { value: new T.Vector3() }
  });
  RT.stepAround = () => {
    const c = RT.car,
      D = RT.dustNow;
    if (!c || !D) return;
    const b = RT.biome(c.d),
      g = U.uGround.value,
      L = [g.x / D[0], g.y / D[1], g.z / D[2]],
      q = LAND[b.a].map((v, i) => lerp(v, LAND[b.b][i], b.t));
    U.uLandC.value.set(q[0] * L[0], q[1] * L[1], q[2] * L[2]);
    U.uWoodC.value.set(WOOD[0] * L[0], WOOD[1] * L[1], WOOD[2] * L[2]);
    U.uGoldC.value.set(GOLD[0] * L[0], GOLD[1] * L[1], GOLD[2] * L[2]);
    U.uTrees.value.set(q[3], q[4], q[5], 0);
    U.uRoad.value.set(Math.sin(c.phi || 0), -Math.cos(c.phi || 0), mod(c.d, 1000), 0);
  };
  /* what a shiny thing sees in direction d: sky and clouds, hills along the horizon, the trees beside the road sliding past, and the lit ground below. ro blurs it */
  RT.ENV = `uniform vec4 uRoad,uTrees; uniform vec3 uLandC,uWoodC,uGoldC;
vec3 rtEnv(vec3 d,float ro){ float bl=ro*ro; vec3 s=rtSky(normalize(vec3(d.x,abs(d.y)+.02+bl*.5,d.z))); s*=s;
  float cl=smoothstep(.46,.74,texture2D(uNoise,d.xz/(abs(d.y)+.35)*.09).r)*smoothstep(.08,.35,d.y)*(1.-bl); s=mix(s,uCloudT*uCloudT*1.05,cl*.30*(1.-uNight));
  float r=dot(d.xz,vec2(-uRoad.y,uRoad.x)),f=dot(d.xz,uRoad.xy),w=.010+bl*.55,e=texture2D(uNoise,vec2(atan(d.z,d.x)*.7958,.31)).r,hz=uTrees.z*(.30+1.5*max(e-.36,0.)); vec3 hc=rtHaze(d); hc=mix(uLandC*(.7+.6*e),hc*hc,.42);
  vec3 c=mix(s,hc,smoothstep(hz+w,hz-w,d.y));
  if(uTrees.x>.02){ float t=13./max(abs(r),.16),a=uRoad.z+f*t,sd=r>0.?.13:.63; vec4 n=texture2D(uNoise,vec2(a*.021,sd)),m=texture2D(uNoise,vec2(a*.063,sd+.2)); float H=15.*smoothstep(1.-uTrees.x,1.30-uTrees.x*.8,n.g+.14)*(.55+.6*m.b)/length(vec2(13.,f*t)); w=.05+H*.22+bl*.5;
    vec3 tc=mix(uWoodC,mix(uGoldC,uLandC,.3),smoothstep(.72-uTrees.y*.5,.90-uTrees.y*.5,texture2D(uNoise,vec2(a*.031,sd+.41)).r)*min(1.,uTrees.y*2.))*(.75+.5*m.r); c=mix(c,tc,smoothstep(H+w,H-w,d.y)*(.86-bl*.4)); }
  /* below: the verge, then the road and the thing's own shade right underneath */
  vec3 low=mix(uLandC,uGround,.5)*mix(1.,.42,rtSs(-.25,-.9,d.y)); return mix(low,c,smoothstep(-.02-bl*.5,.02+bl*.5,d.y)); }
/* bare metal takes on the colours around it, but a little less than they are */
vec3 rtSheen(vec3 c){ return mix(c,vec3(dot(c,vec3(.3,.6,.1))),.42*gMt); }`;
})();
