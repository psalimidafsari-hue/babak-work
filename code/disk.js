// The young star's disc of the memberships, all code (no picture). Gas and dust circle the star on real orbits: the inner
// ones run faster (speed falls with the distance as in a solar system). The logos are its planets: each keeps its own
// lane free of dust and pulls a wake through the gas on both sides. The gas is torn clouds with thickness,
// drawn in hubble.js (disc()): a short march through the flaring gas, lit by the star over the clouds before each step, from
// the cloud map made here once. On top run the grains, each a point on its own orbit.
import { lerp } from './core.js';

export const R0 = 750; // the orbit of the outer logos (px on the disc plane), the one the disc's own turn is measured at

export function makeDisk(gl, prog, mob) {
  // the gas, seen from above: x = angle (wraps), y = radius 0..1400 px. Torn clouds drawn out by the orbits into trailing arms
  // (never closed rings: that reads as a record), R: broad clouds, G: threads in them, B: knots
  const W = mob ? 1536 : 4096,
    H = mob ? 768 : 1536,
    FT = `#version 300 es
precision highp float;out vec4 o;uniform vec2 uS;
float h(vec3 p){p=fract(p*.3183099+vec3(.11,.17,.23));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
// noise on a cylinder: a = angle (wraps), l = log of the radius, n = clouds round one orbit, w = how much longer than wide,
// c = how far the arms trail (turn per step of l)
float ar(float a,float l,float n,float w,float c,float s){float t=a+c*l;return vn(vec3(vec2(cos(t),sin(t))*n*.16+s,l*n*w*.16+s*1.7));}
float rid(float v){return 1.-abs(2.*v-1.);}
void main(){vec2 q=gl_FragCoord.xy/uS;float a=q.x*6.2831853,r=max(q.y*1400.,40.),l=log(r/150.);
 // eddies bend everything a little, large ones first
 float w1=ar(a,l,9.,1.6,2.2,3.)-.5,w2=ar(a,l,23.,1.8,2.6,11.)-.5,w3=ar(a,l,61.,2.,2.8,23.)-.5;float A=a+.5*w1+.2*w2+.07*w3,L=l+.2*(ar(a,l,8.,1.5,2.,31.)-.5)+.085*(ar(a,l,21.,1.8,2.4,41.)-.5)+.03*w3;
 float b=.42*ar(A,L,11.,3.2,3.4,51.)+.3*ar(A,L,27.,3.4,3.2,61.)+.18*ar(A,L,63.,3.4,3.,71.)+.1*ar(A,L,150.,3.2,2.8,81.);
 float f=.34*rid(ar(A,L,38.,4.2,3.5,91.))+.28*rid(ar(A,L,95.,4.,3.3,101.))+.22*rid(ar(A,L,230.,3.6,3.1,111.))+.16*ar(A,L,560.,3.,3.,121.);
 float k=ar(A,L,60.,1.7,3.,131.)*.6+ar(A,L,150.,1.6,3.,141.)*.4;o=vec4(b,f,k,1.);}`;
  const PT = prog(
    `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`,
    FT,
  );
  let tex, vg;
  // drawn once, when its programs are ready
  function make() {
    tex = gl.createTexture();
    const fb = gl.createFramebuffer(),
      qb = gl.createBuffer(),
      va = gl.createVertexArray();
    gl.bindVertexArray(va);
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const l = PT.at('a');
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND);
    gl.useProgram(PT.p);
    gl.uniform2f(PT.U.uS, W, H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    gl.bindVertexArray(null);
    gl.generateMipmap(gl.TEXTURE_2D);
    [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.REPEAT],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an)
      gl.texParameterf(
        gl.TEXTURE_2D,
        an.TEXTURE_MAX_ANISOTROPY_EXT,
        Math.min(mob ? 4 : 8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)),
      );
    grainField();
    return tex;
  }

  // the grains
  const VS = `#version 300 es
precision highp float;in vec4 aG;in float aR; // radius, angle, height, light; seed
uniform vec2 uRes,uC,uStar,uSrc;uniform float uDpr,uRot,uFoc,uA,uZ,uAng,uT;uniform vec3 uCam;uniform vec4 uPl;out vec3 vF;out float vS;
mat2 rt(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){float r=aG.x,th=aG.y+uAng*pow(r/750.,-1.5);vec2 q=r*vec2(cos(th),sin(th));float w=1.+uPl.w*q.y,cp=cos(uPl.x),sp=sin(uPl.x);
 vec2 ab=vec2(q.x+uPl.y*q.y,uPl.z*q.y)/w;ab.y-=aG.z/w;vec2 d=vec2(ab.x*cp-ab.y*sp,ab.x*sp+ab.y*cp);vec2 X=uC+((uStar+d)/uSrc-.5)*vec2(uA,1.);
 vec3 v=vec3(X-uCam.xy,uZ-uCam.z);vF=vec3(0.);vS=1.;if(v.z<.03){gl_PointSize=0.;gl_Position=vec4(2.,2.,2.,1.);return;}
 float zs=uRes.y*uFoc/v.z;vec2 p=.5*uRes+rt(uRot)*v.xy*zs;float sc=zs/uSrc.y/w;
 float g=.55+.45*sin(uT*(.6+aR*1.7)+aR*90.),sz=clamp(sc*(1.1+1.6*aR*aR),.45,2.4)*uDpr;vS=sz;
 float t=clamp(r/1300.,0.,1.);vec3 c=mix(vec3(1.,.86,.62),vec3(1.,.5,.2),smoothstep(.12,.5,t));c=mix(c,vec3(.75,.32,.14),smoothstep(.5,.95,t));
 vF=c*aG.w*g*min(sc*sc*3.,1.)*(1.4*exp(-r/420.)+.42)*smoothstep(.04,.2,v.z);gl_PointSize=ceil(sz*6.);gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);}`;
  const FS = `#version 300 es
precision highp float;in vec3 vF;in float vS;uniform sampler2D uMask;uniform vec2 uRes;uniform float uDpr,uUse,uK;out vec4 o;
void main(){vec2 d=(gl_PointCoord-.5)*ceil(vS*6.);float k=uK;if(uUse>0.)k*=texture(uMask,gl_FragCoord.xy/(uRes*uDpr)).r;vec3 c=vF*pow(1.+dot(d,d)/(vS*vS*.6),-2.2)*k;o=vec4(c,0.);}`;
  const P = prog(VS, FS);
  let sd = 1234;
  const rnd = () => {
      sd = (sd * 16807) % 2147483647;
      return sd / 2147483647;
    },
    gs = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());
  const N = mob ? 9000 : 30000;
  function grainField() {
    const a = [];
    while (a.length / 5 < N) {
      const r = lerp(165, 1330, Math.pow(rnd(), 0.8)),
        g = Math.min(Math.abs(r - 450) / 30, Math.abs(r - 750) / 40, 1);
      if (rnd() > g * (1 - 0.6 * Math.max(0, (r - 900) / 430))) continue;
      a.push(
        r,
        rnd() * 6.28319,
        gs() * (5 + r * 0.022) * (rnd() < 0.12 ? 2.6 : 1),
        0.1 + 0.9 * Math.pow(rnd(), 5),
        rnd(),
      );
    }
    const vb = gl.createBuffer();
    vg = gl.createVertexArray();
    gl.bindVertexArray(vg);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW);
    const at = (n, s, o) => {
      const q = P.at(n);
      gl.enableVertexAttribArray(q);
      gl.vertexAttribPointer(q, s, gl.FLOAT, false, 20, o * 4);
    };
    at('aG', 4, 0);
    at('aR', 1, 4);
    gl.bindVertexArray(null);
  }
  return {
    make,
    grains(w, v, ang, k, mask) {
      if (k <= 0.001) return;
      const U = P.U,
        m = w.m.plane;
      gl.useProgram(P.p);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1i(U.uMask, 1);
      gl.uniform1f(U.uUse, mask ? 1 : 0);
      gl.uniform1f(U.uK, k);
      gl.uniform2f(U.uRes, v.W, v.H);
      gl.uniform1f(U.uDpr, v.DPR);
      gl.uniform1f(U.uRot, v.r);
      gl.uniform1f(U.uFoc, v.L);
      gl.uniform1f(U.uA, w.A);
      gl.uniform1f(U.uZ, w.Z);
      gl.uniform1f(U.uAng, ang);
      gl.uniform1f(U.uT, v.T);
      gl.uniform3f(U.uCam, v.x, v.y, v.z);
      gl.uniform2f(U.uC, w.C[0], w.C[1]);
      gl.uniform2f(U.uStar, ...m.star);
      gl.uniform2f(U.uSrc, m.w, m.h);
      gl.uniform4f(U.uPl, m.phi, m.k, m.q, m.kappa);
      gl.bindVertexArray(vg);
      gl.drawArrays(gl.POINTS, 0, N);
      gl.bindVertexArray(null);
    },
  };
}

// the gas, for the world shader in hubble.js (uTex = the cloud map above, uSh = the logos on the plane, uP.x = the turn)
export const DISC_GLSL = `
vec3 onPlane(vec2 d){float k=uDPl.y,q=uDPl.z,kap=uDPl.w,c=cos(uDPl.x),s=sin(uDPl.x),a=d.x*c+d.y*s,b=-d.x*s+d.y*c,v=b/(q-kap*b),w=1.+kap*v;return vec3(a*w-k*v,v,w);}
// px: how much of the plane one screen pixel covers. The plane lies flat before the eye, so a pixel covers far more of it in
// depth than across: the picture is read along that long footprint, or its far side would break up into lines
vec3 streak(float r,float th,float px,bool fine){float kp=pow(max(r,90.)/750.,-1.5),P=1.1,c=cos(th),q=sin(th),pt=px/(6.2831853*max(r,60.)),pr=px/1400.,k=1./uDPl.z;vec3 s=vec3(0.);
 vec2 gx=vec2(-q*pt,c*pr),gy=k*vec2(c*pt,q*pr);
 // every radius turns at its own speed; so the arms never wind up, two copies, each sheared only a little, take turns
 for(int i=0;i<2;i++){float f=fract(uP.x/P+float(i)*.5),sh=uP.x+(f-.15)*P*(kp-1.)*.6+float(i)*2.1;vec2 u=vec2((th-sh)/6.2831853,r/1400.);vec3 v=textureGrad(uTex,u,gx,gy).rgb;
  // seen from close by, finer clouds inside the clouds
  if(fine&&px<1.1)v=clamp(v+(textureGrad(uTex,vec2(u.x*4.+.3,abs(fract(u.y*2.3)*2.-1.)*.8+.1),gx*4.,gy*4.).rgb-.5)*.55*smoothstep(1.1,.35,px),0.,1.);s+=v*(1.-abs(2.*f-1.));}return s;}
// a planet keeps its lane free: a dim trough with soft sides, the gas it pushed away banked up beyond them
// (squared by hand: pow() of a negative number is undefined in GLSL ES, NaN on a phone's GPU)
float lane(float r,float R,float w){float x=(r-R)/w,y=(abs(r-R)-w*1.6)/(w*.7);return 1.-.82*exp(-x*x*x*x)+.4*exp(-y*y);}
vec3 heat(float r){float t=r/1300.;vec3 c=mix(vec3(1.,.72,.43),vec3(1.,.43,.13),smoothstep(.1,.34,t));c=mix(c,vec3(.8,.235,.055),smoothstep(.32,.62,t));return mix(c,vec3(.24,.062,.025),smoothstep(.6,1.,t))*(1.25*exp(-r/260.)+.6*exp(-r/800.));}
// where on the disc a pixel looks, and how its clouds run there: all the way through needs to know
vec2 discAt(vec2 p){vec3 q=onPlane(UV(ray(p,uZ))*uDSrc-uDStar);if(q.z<=.05)return vec2(1e4,.5);float r=length(q.xy);return vec2(r,streak(clamp(r,60.,1390.),atan(q.y,q.x),max(uDSrc.y*max(uZ-uCam.z,1e-3)/(uRes.y*uFoc*uDpr),3.),false).r);}
vec4 disc(vec2 p){vec2 d=UV(ray(p,uZ))*uDSrc-uDStar;
 float px=uDSrc.y*max(uZ-uCam.z,1e-3)/(uRes.y*uFoc),pd=px/uDpr;vec2 up=vec2(sin(uDPl.x),-cos(uDPl.x));
 vec3 col=vec3(0.);float al=0.,wk=0.,sh=0.;vec3 q0=onPlane(d);float r0=q0.z>.05?length(q0.xy):1e4;
 // the planets' wakes and shadows, once, on the middle plane
 if(r0>100.&&r0<1500.)for(int i=0;i<12;i++){vec3 S=uSh[i];if(S.z<=0.)continue;float R=length(S.xy);vec2 e=q0.xy-S.xy;float da=atan(S.x*q0.y-S.y*q0.x,dot(S.xy,q0.xy)),x=(r0-R)/R;
  // the wake: ahead of the planet inside its orbit, behind it outside
  float g=(da+x*2.1)*r0/(24.+80.*abs(x));wk+=exp(-g*g)*exp(-abs(r0-R)/170.)*smoothstep(S.z*.6,S.z*1.6,length(e));
  vec2 rd=S.xy/R;float ac=dot(e,vec2(-rd.y,rd.x)),aa=dot(e,rd);sh+=exp(-ac*ac/(S.z*S.z*.5))*smoothstep(-S.z*.2,S.z*.5,aa)*exp(-max(aa,0.)/(S.z*3.));}
 // through the thickness of the gas from the top down. It flares outward, its top is torn into clouds, and each step is
 // lit by the star over the clouds that stand before it
 float jit=h21(gl_FragCoord.xy*.37+fract(uT)*61.),nS=floor(mix(5.,15.,smoothstep(.45,.95,px))); // (close by each step is wide on screen, and the disc is about to open)
 for(float s=0.;s<nS;s++){float t=1.-(s+jit)/nS,hq=clamp(r0,120.,1400.),hh=5.+hq*.034,z=hh*(t*2.4-.7);vec3 q=onPlane(d-up*z/max(q0.z,.3));if(q.z<=.05)continue;float r=length(q.xy);if(r<96.||r>1400.)continue;float th=atan(q.y,q.x);
  vec3 n=streak(r,th,pd,true),n2=streak(r*.965-px*1.5,th,pd*1.7,false);float body=smoothstep(118.,215.,r+60.*(n.r-.5))*(1.-smoothstep(700.,1390.,r+420.*(n.r-.5)));if(body<=0.)continue;
  float ln=lane(r,450.,34.)*lane(r,750.,46.),c0=smoothstep(.3,.72,n.r),dn=(.2+1.15*c0*(.35+1.25*n.g*n.g))*ln*(1.+1.1*wk)+.25*wk;
  // dense clouds reach higher
  float top=hh*(.25+1.25*dn),v=smoothstep(top,top*.35,z)*smoothstep(-hh*1.1,-hh*.2,z);if(v<=0.)continue;
  float bn=(.2+1.15*smoothstep(.3,.72,n2.r)*(.35+1.25*n2.g*n2.g))*ln,up1=clamp((z+hh*.4)/(hh*1.5),0.,1.);
  // light that reaches this step past the cloud before it, scattered forward on the far side and back on the near one
  float lit=mix(.16,1.55,exp(-1.5*max(bn-.35*up1-.12,0.)))*(.45+.8*up1),kn=smoothstep(.6,.85,n.b)*exp(-r/600.);
  vec3 c=heat(r)*(.35+.75*dn)*lit*(1.-.7*clamp(sh,0.,1.))*(1.+.9*kn);
  float a=1.-exp(-dn*v*body*(2.1/nS)*3.2);col+=(1.-al)*a*c*1.5;al+=(1.-al)*a;if(al>.985)break;}
 // the star: a white core, the glowing inner rim, light on the thin gas above the disc, and the two jets along its axis
 float rs=length(d),z=dot(d,up),x=dot(d,vec2(-up.y,up.x));
 vec3 st=vec3(1.,.93,.82)*(3.4*exp(-rs*rs/(2.*17.*17.))+.5*exp(-rs/34.)+.13*exp(-rs/130.))+vec3(1.,.62,.3)*.05*exp(-rs/330.);st+=vec3(1.,.66,.34)*(.16*smoothstep(30.,120.,r0)*(1.-smoothstep(120.,250.,r0)));
 float jl=abs(z),jw=3.+jl*.022,kn=.4+.6*smoothstep(.3,.9,vn(vec2(jl*.011-uT*.35,7.+step(0.,z)*9.)))*(.55+.9*vn(vec2(jl*.04-uT*1.1,x*.12+3.)));
 st+=vec3(.55,.8,1.)*(.2*exp(-x*x/(2.*jw*jw))+.035*exp(-x*x/(18.*jw*jw)))*smoothstep(14.,70.,jl)*exp(-jl/360.)*kn*(z>0.?1.:1.-al);
 col*=1.-.5*smoothstep(0.,.6,uHole.w);return vec4((col*1.15+st)*uP.w,min(al*.95,1.));}
`;
