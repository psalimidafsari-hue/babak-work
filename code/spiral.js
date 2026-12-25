// The first page's galaxy as a body instead of a picture on a plane. The photo is taken apart beforehand (make-galaxy.cjs):
//   gas      the clouds and the dust, every single star lifted off. It lies on a relief: bright clouds stand high over the
//            disc, dust lanes run deep between them, and the outer arms bend out of the plane as real discs do
//   glow     the old stars' light as if no dust lay in it. It fills the disc above and below the dust, so when the disc
//            tilts the lanes slide over the light behind them
//   bulge    three round glows in real space; the near lanes cross in front of it, the far ones sink behind it
//   stars    the lifted ones turn with the arms; between them run others, on orbits of their own
// The law of its motion is the one of real spirals: the arms are a pattern that turns slowly and never winds up, and the
// stars run through it, all at about the same speed, so the inner ones come round far sooner. A star lights up as it
// enters an arm and goes dim behind it: its light is the photo's own at the place it is passing.
import { clamp, lerp } from './core.js';
import { STAR_FS, kelvin } from './cosmos.js';

export const RC = 0.46; // where the arms turn as fast as the stars (edge of the disc)
export const HZ = 0.013,
  WARP = 0.42; // height of the clouds, bend of the outer arms

const BODY = `
uniform sampler2D uRel;uniform vec3 uE1,uE2,uN;uniform float uSpin;
float bend(vec2 g){return ${WARP}*dot(g,g)*dot(g,vec2(.82,-.57));}
float high(vec2 g,float l){float R=length(g);return (textureLod(uRel,g+.5,l).r-.42)*${HZ}*smoothstep(.01,.08,R)*(1.-smoothstep(.36,.5,R));}
`;
// where the page's small texts stand, and where the portrait ends, the galaxy holds its light back, gas and stars alike:
// uVe the portrait's lower end (middle, half sizes), uVt and uVu two blocks of text (right edge, top, bottom, how much)
export const VEIL = `
uniform vec4 uVe,uVt,uVu;
float calm(vec2 p,vec4 t){return 1.-.93*t.w*(1.-smoothstep(t.x-70.,t.x+190.,p.x))*smoothstep(t.y-150.,t.y-10.,p.y)*(1.-smoothstep(t.z+10.,t.z+150.,p.y));}
float veil(vec2 p){vec2 e=(p-uVe.xy)/uVe.zw;return (1.-.9*exp(-1.6*dot(e,e)))*calm(p,uVt)*calm(p,uVu);}
`;
export function setVeil(gl, U, F) {
  const v = F.vp,
    at = (q, x, y) => {
      const k = 1 / Math.max(q.d, 0.12);
      return [v[0] + (x - v[0]) * k, v[1] + (y + q.dy - v[1]) * k, k];
    };
  const q = F.pt;
  if (F.on && q.w && q.o > 0.01) {
    const [x, y, k] = at(q, q.x + q.w * 0.5, q.y + q.h * 0.96);
    gl.uniform4f(U.uVe, x, y, q.w * 0.62 * k, q.h * 0.2 * k);
  } else gl.uniform4f(U.uVe, -1e5, -1e5, 1, 1);
  [U.uVt, U.uVu].forEach((u, i) => {
    const c = F.on && F.calm && F.calm[i];
    if (!c || c.o < 0.01) {
      gl.uniform4f(u, 0, 0, 0, 0);
      return;
    }
    const a = at(c, c.x, c.y0),
      b = at(c, c.x, c.y1);
    gl.uniform4f(u, a[0], a[1], b[1], c.o);
  });
}
export const SPIRAL_GLSL =
  BODY +
  VEIL +
  `
uniform sampler2D uGlow,uCor;uniform float uCorK;uniform vec3 uBw,uB0,uB1,uB2,uGr;
// the gas at one place; the middle quarter comes from a picture of its own with twice the detail
vec3 gas(vec2 g,vec2 dx,vec2 dy){vec3 a=textureGrad(uTex,g+.5,dx,dy).rgb;if(uCorK<=0.)return a;float k=uCorK*(1.-smoothstep(.215,.243,max(abs(g.x),abs(g.y))));return k<=0.?a:mix(a,textureGrad(uCor,g*2.+.5,dx*2.,dy*2.).rgb,k);}
vec2 pl(vec3 q){return vec2(dot(q,uE1),dot(q,uE2));}
vec3 glowAt(vec2 g){vec2 s=vec2(textureSize(uGlow,0)),q=(g+.5)*s+.5,i=floor(q),f=fract(q);f=f*f*f*(f*(f*6.-15.)+10.);return lin(textureLod(uGlow,(i+f-.5)/s,0.).rgb);}
float erf1(float x){float y=x*x;return sign(x)*sqrt(1.-exp(-y*(1.2732+.147*y)/(1.+.147*y)));}
// light of one round glow (radius a, height .6 a) along the ray from t0 to t1; from straight above it adds up to exp(-r2/a2)
float ball(vec3 o,vec3 d,float a,float t0,float t1){vec3 k=1./vec3(a,a,.6*a);o*=k;d*=k;float A=dot(d,d),q=sqrt(A),b=dot(o,d)/q;
 return exp(-max(dot(o,o)-b*b,0.))*.5*(erf1(q*t1+b)-erf1(q*t0+b))/(q*.6*a);}
vec3 balls(vec3 o,vec3 d,float t0,float t1){return uB0*ball(o,d,uBw.x,t0,t1)+uB1*ball(o,d,uBw.y,t0,t1)+uB2*ball(o,d,uBw.z,t0,t1);}
// grade: the faint gas falls to black, the lit gas keeps its colour
vec3 grade(vec3 L){float k=max(L.r-max(L.g,L.b),0.);L+=k*vec3(-.1,.17,-.03); // (birth clouds: from neon pink toward the site's ember)
 float l=dot(L,vec3(.25,.6,.15));return max(mix(vec3(l),L,uGr.y),0.)*uGr.x*pow(max(l,1e-5)/.18,uGr.z);}
vec4 galaxy(vec2 p,out vec2 G,out float lum){G=vec2(0.);lum=0.;vec3 d=vec3(rot(-uRot)*(p-.5*uRes)/(uRes.y*uFoc),1.),o=uCam-vec3(0.,0.,uZ);
 float s=dot(o,uN)>0.?1.:-1.,dn=dot(d,uN)*s,h0=dot(o,uN)*s;vec2 r0=pl(o),rd=pl(d);mat2 S=rot(uSpin);r0=S*r0;rd=S*rd; // (from here on in the arms' own coordinates)
 vec3 oo=vec3(r0,h0*s),dd=vec3(rd,dn*s);if(dn>-.02)return vec4(grade(balls(oo,dd,0.,60.)),0.);
 float tm=-h0/dn;vec2 g0=r0+rd*tm;vec2 gx=dFdx(g0),gy=dFdy(g0);
 float Hm=.05,ta=max((Hm-h0)/dn,.003),tb=(-Hm-h0)/dn;if(tb<=ta||length(g0)>.62)return vec4(grade(balls(oo,dd,0.,60.)),0.);
 // where the ray meets the relief
 float dt=(tb-ta)/18.,t=ta,f0=1.,f1=1.;
 for(int i=0;i<19;i++){vec2 g=r0+rd*t;f1=h0+t*dn-(high(g,1.)+bend(g)*s);if(f1<0.)break;f0=f1;t+=dt;}
 {float a=t-dt,b=t;for(int i=0;i<3;i++){float m=a+(b-a)*clamp(f0/max(f0-f1,1e-6),.05,.95);vec2 g=r0+rd*m;float f=h0+m*dn-(high(g,1.)+bend(g)*s);if(f<0.){b=m;f1=f;}else{a=m;f0=f;}t=m;}}
 t=max(t,.003);G=r0+rd*t;float R=length(G),m=1.-smoothstep(.385,.495,R+.02*(textureLod(uRel,G+.5,4.).r-.5));if(m<=0.)return vec4(grade(balls(oo,dd,0.,60.)),0.);
 float lb=blurOf(t),fk=exp2(lb)*.8;vec3 c=lin(gas(G,gx*fk,gy*fk)),c2=lin(gas(G,gx*fk*3.,gy*fk*3.)),cb=lin(textureGrad(uTex,G+.5,gx*fk*9.,gy*fk*9.).rgb);
 c=max(c+.75*(c-c2)*(1.-min(lb,1.)),c*.35);c*=mix(finer(uTex,G+.5,1.,uRes.y*uDpr*uFoc/(t*float(textureSize(uTex,0).y)*(1.+uCorK*step(max(abs(G.x),abs(G.y)),.23)))),1.,min(lb,1.));
 vec3 g3=glowAt(G),T=clamp(c/max(g3,vec3(1e-4)),0.,1.),E=max(c-g3,0.);lum=dot(c,vec3(.25,.6,.15));
 // the bulge at this place seen from straight above, and what is left for the disc
 vec3 rr=exp(-R*R/(uBw*uBw)),B=uB0*rr.x+uB1*rr.y+uB2*rr.z;
 float ci=-dn/length(d),a=.32,up=.016/-dn;
 #define DISCL(q) max(glowAt(q)-(uB0*exp(-dot(q,q)/(uBw.x*uBw.x))+uB1*exp(-dot(q,q)/(uBw.y*uBw.y))+uB2*exp(-dot(q,q)/(uBw.z*uBw.z))),0.)
 vec2 q1=r0+rd*(t-up),q2=r0+rd*(t+up*.8),q3=r0+rd*(t+up*2.);
 vec3 Td=pow(clamp((T-a)/(1.-a),0.,1.),vec3(mix(1.,1./ci,.7))),Tb=pow(clamp(T*2.-1.,0.,1.),vec3(mix(1.,1./ci,.7)));
 // light and shade: the side of a cloud that looks at the core is lit by it, the other side is dark
 float e=.0035;vec2 u=G/max(R,1e-3),v=vec2(-u.y,u.x);float sl=(high(G-u*e,2.)-high(G+u*e,2.))/(2.*e)*-1.,sh=clamp(1.-2.*sl*(1.-exp(-R/.05)),.5,1.6);
 vec3 L=(DISCL(q1)*a+(DISCL(q2)*.6+DISCL(q3)*.4)*(1.-a)*Td)*mix(1.,sh,.7)+E*sh;
 L=L*m+balls(oo,dd,0.,t)+balls(oo,dd,t,60.)*mix(vec3(1.),Tb,m);
 return vec4(grade(L),cov(c,cb,lb,m));}
`;
// the running stars, the halo and its star clusters: circles in space, given by two axes (aA, aB)
const VF = `#version 300 es
precision highp float;precision highp sampler2D;in vec3 aA,aB;in vec4 aC,aR; // aR: seed, kind (0 disc, 1 halo, 2 cluster), speed, start
uniform vec2 uRes;uniform float uDpr,uT,uTau,uRot,uFoc,uPRot,uPFoc,uSt,uMaxPS,uK,uSz,uZ,uDir;uniform vec3 uCam,uPCam;uniform sampler2D uTex;
${BODY}${VEIL}
out vec3 vF;out float vSize,vA,vSpk;out vec2 vV;
mat2 rt(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 at(vec2 g,float l){return pow(textureLod(uTex,g+.5,l).rgb,vec3(2.2));}
void none(){gl_PointSize=0.;gl_Position=vec4(2.,2.,2.,1.);vF=vec3(0.);vSize=1.;vA=1.;vSpk=0.;vV=vec2(0.);}
void main(){float ph=aR.w-uDir*aR.z*uTau;vec3 q=aA*cos(ph)+aB*sin(ph);vec3 col=aC.rgb;float lit=1.,wide=0.;
 if(aR.y<.5){vec2 g=rt(uSpin)*q.xy;float R=length(g);vec3 h=at(g,3.6),b=at(rt(-uDir*.05)*g,3.6);float lh=dot(h,vec3(.25,.6,.15)),lb=dot(b,vec3(.25,.6,.15));
  q.z+=bend(g)+high(g,3.);float m=1.-smoothstep(.36,.47,R);
  // in an arm the light is the arm's own; on the way in the new stars set the gas round them glowing
  float birth=smoothstep(.012,.07,lh-lb)*step(.8,aR.x);lit=(.06+2.4*smoothstep(.015,.22,lh)*(.4+lh*3.))*m;
  col=mix(col,h/max(max(h.r,max(h.g,h.b)),1e-4),.6);col=mix(col,vec3(1.,.3,.26),birth*.8);lit*=1.+2.2*birth;wide=birth;}
 vec3 P=uE1*q.x+uE2*q.y+uN*q.z+vec3(0.,0.,uZ),v=P-uCam;if(v.z<.02){none();return;}
 vec2 p=.5*uRes+rt(uRot)*v.xy*(uRes.y*uFoc/v.z);vec3 w=P-uPCam;vec2 pp=w.z>.02?.5*uRes+rt(uPRot)*w.xy*(uRes.y*uPFoc/w.z):p;
 float nr=min(1./v.z,3.),pk=aC.a*lit*uK*mix(1.,nr*nr,.5)*smoothstep(.02,.12,v.z)*(aR.y<.5?veil(p):1.);
 vec2 V=(p-pp)*uDpr*uSt;float L=length(V);if(L>120.)V*=120./L;L=min(L,120.);
 float a=(.56*uDpr+.12)*uSz*(aR.y>1.5?2.1:1.+.9*wide),k=L>1.?pow(1./(1.+L/(2.2*a)),.62):1.;pk=min(pk*k,8.);
 if(pk<.004||p.x<-60.||p.y<-60.||p.x>uRes.x+60.||p.y>uRes.y+60.){none();return;}
 vSpk=0.;float Q=a*sqrt(max(pow(pk/.003,1./2.3)-1.,0.))+1.;vSize=min(2.*Q+2.+L,uMaxPS);vF=col*pk;vA=a;vV=V;gl_PointSize=vSize;
 vec2 c=L>1.?(p+pp)*.5:p;gl_Position=vec4(c.x/uRes.x*2.-1.,1.-c.y/uRes.y*2.,0.,1.);}`;

export function makeSpiral(gl, prog, mob, dir) {
  const PF = prog(VF, STAR_FS);
  let sd = 77;
  const rnd = () => {
      sd = (sd * 16807) % 2147483647;
      return sd / 2147483647;
    },
    ga = () => {
      let u = 0;
      while (!u) u = rnd();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * rnd());
    };
  const pareto = (lo, hi, a) => Math.min(hi, lo * Math.pow(1 - rnd() * 0.99999, -1 / a)),
    f = [];
  const put = (r, inc, node, F, K, kind, sp) => {
    const c = Math.cos(node),
      s = Math.sin(node),
      ci = Math.cos(inc),
      si = Math.sin(inc),
      k = kelvin(K);
    f.push(r * c, r * s, 0, -r * s * ci, r * c * ci, r * si, k[0], k[1], k[2], F, rnd(), kind, sp, rnd() * 6.2832);
  };
  // the speed: flat, as measured in real discs (every star runs equally fast), softer inside the bulge
  const om = (r) => ((RC / Math.max(r, 0.05)) * r) / Math.hypot(r, 0.02);
  const N = mob ? 15000 : 90000;
  for (let i = 0; i < N; i++) {
    const r = 0.012 + 0.45 * Math.pow(rnd(), 0.62),
      t = rnd();
    put(
      r,
      ((0.006 + 0.018 * Math.exp(-r / 0.06)) / Math.max(r, 0.03)) * ga(),
      rnd() * 6.2832,
      pareto(0.05, 2.6, 1.35),
      t < 0.55 ? 8500 + 9000 * rnd() : t < 0.8 ? 5600 + 1500 * rnd() : 3500 + 1200 * rnd(),
      0,
      om(r) * (1 + 0.05 * ga()),
    );
  }
  // the halo: old stars on orbits at every angle, and the round star clusters that hang about a big galaxy
  for (let i = 0; i < (mob ? 500 : 1700); i++) {
    const r = 0.06 + 0.62 * Math.pow(rnd(), 1.3);
    put(
      r,
      Math.acos(2 * rnd() - 1),
      rnd() * 6.2832,
      pareto(0.03, 0.5, 1.3),
      4200 + 1600 * rnd(),
      1,
      om(r) * 0.45 * (rnd() < 0.35 ? -1 : 1),
    );
  }
  for (let i = 0; i < (mob ? 40 : 110); i++) {
    const r = 0.07 + 0.5 * Math.pow(rnd(), 1.2);
    put(
      r,
      Math.acos(2 * rnd() - 1),
      rnd() * 6.2832,
      0.05 + 0.3 * Math.pow(rnd(), 2),
      4600 + 700 * rnd(),
      2,
      om(r) * 0.4 * (rnd() < 0.4 ? -1 : 1),
    );
  }
  const n = f.length / 14,
    b = gl.createBuffer(),
    va = gl.createVertexArray();
  gl.bindVertexArray(va);
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(f), gl.STATIC_DRAW);
  const at = (nm, s, o) => {
    const l = PF.at(nm);
    if (l < 0) return;
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, s, gl.FLOAT, false, 56, o * 4);
  };
  at('aA', 3, 0);
  at('aB', 3, 3);
  at('aC', 4, 6);
  at('aR', 4, 10);
  gl.bindVertexArray(null);
  // units: 0 the gas, 4 its relief
  return {
    prog: PF,
    draw(w, v, o) {
      const U = PF.U,
        q = v.prev || v;
      gl.useProgram(PF.p);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, w.rel);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, w.tex);
      gl.uniform1i(U.uTex, 0);
      gl.uniform1i(U.uRel, 4);
      gl.uniform2f(U.uRes, v.W, v.H);
      gl.uniform1f(U.uDpr, v.DPR);
      gl.uniform1f(U.uT, v.T);
      gl.uniform1f(U.uTau, o.tau);
      gl.uniform1f(U.uSpin, o.spin);
      gl.uniform1f(U.uDir, dir);
      gl.uniform1f(U.uZ, w.Z);
      gl.uniform1f(U.uRot, v.r);
      gl.uniform1f(U.uFoc, v.L);
      gl.uniform1f(U.uPRot, q.r);
      gl.uniform1f(U.uPFoc, q.L);
      gl.uniform1f(U.uSt, v.st);
      gl.uniform1f(U.uMaxPS, v.maxPS);
      gl.uniform3f(U.uCam, v.x, v.y, v.z);
      gl.uniform3f(U.uPCam, q.x, q.y, q.z);
      gl.uniform3fv(U.uE1, o.e1);
      gl.uniform3fv(U.uE2, o.e2);
      gl.uniform3fv(U.uN, o.n);
      gl.uniform1f(U.uK, o.k);
      gl.uniform1f(U.uSz, mob ? 0.9 : 1);
      setVeil(gl, U, o.fly);
      gl.bindVertexArray(va);
      gl.drawArrays(gl.POINTS, 0, n);
      gl.bindVertexArray(null);
    },
  };
}
