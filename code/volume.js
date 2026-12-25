// A nebula as a real body instead of a picture on a plane. The picture is taken apart beforehand (make-layers.cjs) into
// its smooth glow and about two thousand pieces, each a whole thread or knot of gas with a depth of its own, one of eight.
// Here the pieces lie on nested sheets round a hollow body, shaped by the outline of that nebula's own gas:
//   'lobes'  the Butterfly: two hollow, open lobes, round about their long axis; four sheets, each running all the way
//            round. Every quarter turn shows the whole picture, its lobes or rims changed over, so no side is stretched
//   'shell'  the Southern Ring and the Crab: a hollow, roughly round shell; eight sheets, four before and four behind
//   'cliff'  Carina: one sheet, its foot near, its ridge further, its sky far behind; it runs on past the picture's sides
// Seen from the front the sheets add up to the picture. As the body turns whole threads slide past each other; none is cut
// or drawn out, so they stay as sharp as the picture. The smooth glow is shared by all sheets, uneven like real gas, and
// hides a little of what lies behind it. Closer than the picture's own detail finer threads are added in its own style.
// On top runs the wind: sparks that leave the middle and travel out along the gas, as the real gas does.
import { clamp, lerp } from './core.js';

// Seen closer than its own pixels a picture is given finer threads: its own, three and eleven times smaller (a nebula looks
// alike at every scale), as light and shade on what is there. u: place on the picture (height 1), a: its aspect,
// mag: screen pixels per picture pixel
export const FINER = `
vec2 fold(vec2 w){return abs(fract(w*.5)*2.-1.);}
float finer(sampler2D t,vec2 u,float a,float mag){if(mag<.75)return 1.;float k=smoothstep(.75,3.,mag),q=1.;mat2 r=mat2(.8,.6,-.6,.8);
 for(int n=0;n<2;n++){float z=n==0?3.3:10.7;vec2 w=fold(r*u*z+vec2(.13,.41)*z)/vec2(a,1.);float l=max(log2(z/mag),1.2); // (never its finest pixels: they hold noise and rests of stars)
  float b=(dot(textureLod(t,w,l).rgb,vec3(.25,.6,.15))+.03)/(dot(textureLod(t,w,6.).rgb,vec3(.25,.6,.15))+.07);q*=mix(1.,clamp(b,.35,2.),k*(n==0?.6:.45*smoothstep(2.5,7.,mag)));}return q;}`;

export function makeVolumes(gl, prog, mob) {
  const COMMON = `#version 300 es
precision highp float;precision highp sampler2D;
uniform vec2 uRes,uC;uniform float uDpr,uT,uRot,uFoc,uA,uZ,uExp,uFlow;uniform vec4 uRef;uniform vec3 uCam;uniform mat3 uM;uniform sampler2D uTex;
mat2 rt(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
vec2 UV(vec2 X){return (X-uC)/vec2(uA,1.)+.5;}
// the gas breathes: long slow waves carry neighbouring threads the same way (never apart)
vec3 breathe(vec3 P){float l=length(P)+1e-4;
 vec3 w=vec3(sin(P.y*9.+uT*.31)+sin(P.z*7.-uT*.23),sin(P.z*8.+uT*.27)+sin(P.x*7.5+uT*.19),sin(P.x*9.-uT*.29)+sin(P.y*6.5+uT*.21));
 return P+(P/l*sin(l*26.-uT*.55)*.0025+w*.002)*uFlow*smoothstep(.02,.2,l);}
// uRef.w = 1: painted as seen from the rest camera uRef.xyz (far parts are laid out larger), so from there it is the photo
vec3 place(vec2 X,float z){float D=uZ-uRef.z;return vec3(mix(X,uRef.xy+(X-uRef.xy)*(D+z)/D,uRef.w),z);}
vec4 clip(vec3 v){vec2 q=rt(uRot)*v.xy*uFoc*2.;return v.z<.012?vec4(0.,0.,2.,1.):vec4(q.x*uRes.y/uRes.x,-q.y,0.,v.z);}
`;
  // ---------- the sheets. uLay: x = where this sheet lies (-1 front .. 1 behind; for the lobes its share of the radius),
  // y = the depth it carries (0..7), z = its number from the front, w = how many sheets there are
  const VS =
    COMMON +
    `in vec2 aU;in float aZ;in vec2 aN;uniform vec4 uLay;out vec2 vU,vB;out vec3 vP;out float vD,vC,vSt;
void main(){float k=uLay.x;vec2 X=uC+(aU-.5)*vec2(uA,1.);
 float up=dot(textureLod(uTex,aU,5.).rgb-textureLod(uTex,aU,6.5).rgb,vec3(.33));
 vec3 P=uM*breathe(place(X,aZ*k-.05*up));vec3 v=P+vec3(0.,0.,uZ)-uCam;vU=aU;vB=vec2(0.);vP=P;vD=v.z;
 vec3 n=normalize(vec3(-aN*5.*k,1.));vC=abs(dot(uM*n,normalize(v)));vSt=smoothstep(.1,.45,1.-n.z);gl_Position=clip(v);}`;
  // the lobes: aU = place along the axis (-1..1) and angle round it, aR = the radius there and its slope
  const VL =
    COMMON +
    `in vec2 aU,aR;uniform vec4 uLay;uniform vec3 uAx;out vec2 vU,vB;out vec3 vP;out float vD,vC,vSt;
void main(){float th=aU.y,s=aU.x*uAx.z,c=cos(th),q=sin(th),R=aR.x*uLay.x;vec2 a=uAx.xy,p=vec2(-a.y,a.x);
 vec3 P=uM*breathe(place(a*s+p*(R*q+.02),-R*c));vec3 v=P+vec3(0.,0.,uZ)-uCam;vP=P;vD=v.z;vU=vec2(s,th);vB=aR;
 vec3 n=normalize(vec3(p*q-a*aR.y,-c));vC=abs(dot(uM*n,normalize(v)));vSt=0.;gl_Position=clip(v);}`;
  const FS = `#version 300 es
precision highp float;precision highp sampler2D;in vec2 vU,vB;in vec3 vP;in float vD,vC,vSt;
uniform sampler2D uTex,uMask,uPa,uPb,uFlo;uniform vec4 uLay;uniform vec2 uRes,uC;uniform float uExp,uDpr,uUse,uOn,uPh,uA,uSr,uT,uFlow,uZ;uniform vec3 uMs,uAx;uniform int uLob;out vec4 o;
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
float lm(vec3 c){return dot(c,vec3(.25,.6,.15));}
float piece(vec2 u,vec2 gx,vec2 gy,int k){vec4 m=k<4?textureGrad(uPa,u,gx,gy):textureGrad(uPb,u,gx,gy);return uLob==1?m[k&3]+m[(k&3)+1]:m[k&3];}
${FINER}
// the smooth glow, read with rounded steps so its few texels never show
vec3 glow(vec2 u){vec2 s=vec2(textureSize(uFlo,0)),q=u*s+.5,i=floor(q),f=fract(q);f=f*f*f*(f*(f*6.-15.)+10.);return lin(textureLod(uFlo,(i+f-.5)/s,0.).rgb);}
// what stands above the glow
vec3 thread(vec2 u,vec2 gx,vec2 gy,vec3 f,float soft){vec3 c=lin(textureGrad(uTex,u,gx*soft,gy*soft).rgb);vec2 s=vec2(textureSize(uTex,0));
 c*=mix(1.,finer(uTex,u*vec2(uA,1.),uA,1./(max(length(gx*s),length(gy*s))+1e-4)),1./soft);return c*max(1.-lm(f)/max(lm(c),1e-4),0.);}
// (the Crab fills its photo: whole on a phone's screen it melts further into the dark, or its sides read as the photo's edge)
// one side of the body, u its place on the picture: threads of this sheet's depth and its share of the smooth glow
vec4 face(vec2 u,vec2 gx,vec2 gy,float soft,float l,out float lf){lf=0.;vec2 ed=min(u,1.-u)*vec2(uA,1.);float ew=${mob ? 'uLob==0&&uSr<=0.?.17:.07' : '.07'},e=smoothstep(0.,ew,ed.x)*smoothstep(0.,ew,ed.y);if(e<=0.)return vec4(0.);
 vec3 f=glow(u);lf=lm(f);float m=piece(u,gx,gy,int(uLay.y+.5));vec3 D=vec3(0.);if(m>.004)D=thread(u,gx,gy,f,soft)*m;
 // on the steep flanks a star of the photo would be drawn out into a splinter: only gas stays there
 if(vSt>0.){float lc=lm(D);D*=mix(1.,min(1.,(lf*1.2+.01)/max(lc,1e-4)),vSt);}
 // the photo's own central star is not gas on the shell: it stands in the middle, as a real point (the wind's first)
 if(uSr>0.)D*=smoothstep(uSr*.6,uSr,l);
 // the glow is shared out unevenly: each sheet carries its own clouds, cut from the picture itself (another place, another
 // turn), so it is gas with threads and holes, not fog; they well up and thin out slowly
 float t=uLay.z*2.4+1.,wv=vn(vec3(u*vec2(uA,1.)*6.,uLay.z*1.7+uT*.035*uFlow));mat2 r=mat2(cos(t),sin(t),-sin(t),cos(t));vec2 w=r*(u-.5)*vec2(uA,1.)*1.9,wt=.27+.46*fold(w*1.6+t*3.1);
 float n=clamp(lm(textureGrad(uTex,wt,r*gx*1.4*soft,r*gy*1.4*soft).rgb)/(lm(textureLod(uTex,wt,6.6).rgb)+.06),0.,2.4);n=mix(n*n*.8,1.,.3)*(.35+1.3*wv);vec3 B=f*n/uLay.w;B=max(mix(vec3(lm(B)),B,1.25),0.)*smoothstep(.03,.6,vD);
 // knots flare and fade, each in its own time
 vec3 c=(D*1.18+B*1.1)*(1.+uFlow*.14*sin(uT*.55+uLay.y*2.4+wv*6.));return vec4(c,.13*smoothstep(.004,.12,lf)*min(.5+.7*n,1.6)*smoothstep(.03,.6,vD)+.35*clamp(lm(D),0.,1.))*e;}
void main(){if(vD<.012)discard;float near=smoothstep(.015,.16,vD),soft=1.+2.5*smoothstep(.09,.02,vD),lf=0.,l;vec4 g=vec4(0.);
 if(uLob==0){l=length((vU-.5)*vec2(uA,1.)+uC);g=face(vU,dFdx(vU),dFdy(vU),soft,l,lf);}
 else{// four sides, a quarter turn each, every one a whole picture with its lobes or its rims changed over: no side is
  // stretched, and where two meet they melt into each other
  l=length(vec2(vU.x,vB.x*uLay.x));vec2 dx=dFdx(vU),dy=dFdy(vU),p=vec2(-uAx.y,uAx.x),as=vec2(uA,1.);float q=vU.y/1.5707963,j0=floor(q+.5),h=q-j0;
  for(int i=0;i<2;i++){float j=i==0?j0:j0+(h>0.?1.:-1.),d=(q-j)*1.5707963,w=1.-smoothstep(.43,.57,abs(q-j));if(w<=.003)continue;int J=int(mod(j+4.,4.));float sa=(J&1)==1?-1.:1.,R=vB.x*uLay.x*1.3*(J>=2?-1.:1.),Rs=vB.y*uLay.x*1.3*(J>=2?-1.:1.),f1;
   vec2 us=(uAx.xy*sa+p*Rs*sin(d))/as,ut=p*R*cos(d)/as;g+=w*face((uAx.xy*vU.x*sa+p*(R*sin(d)+.02)-uC)/as+.5,us*dx.x+ut*dx.y,us*dy.x+ut*dy.y,soft,l,f1);lf+=w*f1;}}
 // seen edge-on a sheet fades: no hard outline, the body ends like gas. The far side is dimmer and warmer
 float sd=smoothstep(.04,uLob==1?.55:.42,vC);
 vec3 c=g.rgb*mix(vec3(1.06),vec3(.8,.66,.57),smoothstep(-.2,.2,vP.z))*pow(1.-.13*smoothstep(.004,.12,lf),-.55*uLay.z);
 // light fronts leave the hidden star and run out through the gas
 // (squared by hand: pow() of a negative number is undefined in GLSL ES, and a phone's GPU makes it NaN, which the lens
 // spreads into black holes over the world)
 {float q=(l-uPh*.62)/.05;c*=1.+.35*exp(-q*q)*(1.-uPh);}
 // the visitor's light: the mouse warms the gas under it
 vec2 mp=vec2(gl_FragCoord.x/uDpr,uRes.y-gl_FragCoord.y/uDpr)-uMs.xy;c*=1.+uMs.z*.35*exp(-dot(mp,mp)/(.06*uRes.y*uRes.y));
 float k=sd*near*uOn;if(uUse>0.)k*=texture(uMask,gl_FragCoord.xy/(uRes*uDpr)).r;c*=uExp*k;
 o=vec4(c,clamp(g.a*k,0.,1.));}`;
  // ---------- the cliffs: one sheet in relief
  const VK =
    COMMON +
    `in vec2 aU;in float aZ;in float aE;out vec2 vU;out float vD,vE;
void main(){vec3 v=place(uC+(aU-.5)*vec2(uA,1.),aZ)+vec3(0.,0.,uZ)-uCam;vU=aU;vD=v.z;vE=aE;gl_Position=clip(v);}`;
  const FK = `#version 300 es
precision highp float;in vec2 vU;in float vD,vE;uniform sampler2D uTex,uMask;uniform vec2 uRes;uniform float uExp,uDpr,uUse,uOn,uA,uT,uFlow;uniform vec3 uMs;out vec4 o;${FINER}
// the near part of the cliffs has a picture of its own with more detail (make-tile.cjs); corA: how far it is used here
uniform sampler2D uCor;uniform float uCorK;uniform vec4 uCr;
float corA(vec2 u){vec2 d=min(u-uCr.xy,uCr.zw-u)/.03;d.y=u.y>.5?1.:d.y;return uCorK*clamp(min(d.x,d.y),0.,1.);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float lum(vec3 c){return dot(c,vec3(.25,.6,.15));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
void main(){if(vD<.02)discard;float near=smoothstep(.02,.26,vD),lb=clamp(log2(.11/vD)*1.3,0.,4.);
 // past its sides the picture goes on, turned over, larger and sloping down (so it never reads as a mirror), and sinks
 // into the dark
 float ov=max(-vU.x,vU.x-1.);ov=max(ov,0.);vec2 u=ov>0.?vec2(vU.x<0.?ov*.58:1.-ov*.58,vU.y-.42*ov-(vU.y-.45)*min(ov,.4)*.9):vU,px=fwidth(vU)*vec2(textureSize(uTex,0));float ck=corA(u);vec3 ep=texture(uTex,u,lb-.5).rgb,eq=texture(uCor,(u-uCr.xy)/(uCr.zw-uCr.xy),lb-.5).rgb;px*=1.+.7*ck;vec3 e=lin(mix(ep,eq,ck))*mix(finer(uTex,u*vec2(uA,1.),uA,1./(px.y+1e-4)),1.,min(lb,1.));
 // hot gas boils off the ridge: wisps climb out of the edge into the sky, bend with a slow wind and thin out. Their
 // threads are the picture's own gas, carried upward
 float a=vU.x*uA,rd=smoothstep(.1,.36,vU.y)*(1.-smoothstep(.4,.6,vU.y));if(rd>0.){vec2 q=vec2(a*1.5+.09*sin(vU.y*13.+uT*.11)+.05*vn(vec2(a*7.,vU.y*9.+uT*.1)),vU.y*.8+uT*.011);
  float n=vn(vec2(a*6.,vU.y*4.+uT*.09))*.6+vn(vec2(a*14.+3.,vU.y*9.+uT*.17))*.4,w=lum(textureLod(uTex,vec2(fold(q*.9).x,.55+.4*fold(q*1.3+.4).y),2.4).rgb)*.7+lum(textureLod(uTex,vec2(fold(q*2.1+.3).x,.55+.4*fold(q*2.7).y),2.4).rgb)*.5;
  vec3 up=lin(textureLod(uTex,u+vec2(.012*(n-.5),.045+.05*n),4.5).rgb);up=mix(vec3(dot(up,vec3(.3,.5,.2))),up,.35)*vec3(.5,.9,1.2);
  e+=(up*.8+vec3(.006,.022,.036))*rd*smoothstep(.4,.8,n)*w*w*3.;}
 vec2 mp=vec2(gl_FragCoord.x/uDpr,uRes.y-gl_FragCoord.y/uDpr)-uMs.xy;e*=1.+uMs.z*.35*exp(-dot(mp,mp)/(.06*uRes.y*uRes.y));
 float g=vE*near*uOn;if(uUse>0.)g*=texture(uMask,gl_FragCoord.xy/(uRes*uDpr)).r;e*=uExp*g;
 float cv=smoothstep(.004,.08,dot(lin(textureLod(uTex,u,5.).rgb),vec3(.25,.6,.15)));o=vec4(e,clamp(cv*g,0.,1.));}`;
  // ---------- the wind: sparks on their way out along the gas (its own expansion), each with the colour of its place
  const VW =
    COMMON +
    `in vec2 aU;in float aZ;uniform float uPer,uRise,uPls;out vec3 vC;out float vS;
float h(float n){return fract(sin(n)*43758.5453);}
void none(){gl_PointSize=0.;gl_Position=vec4(2.,2.,2.,1.);}
vec2 toScreen(vec3 v){return .5*uRes+rt(uRot)*v.xy*(uRes.y*uFoc/v.z);}
void main(){float id=float(gl_VertexID),s=h(id*1.17+.3),per=uPer*(.7+.6*h(id*2.31)),t=fract(uT/per+s);vec3 P=place(uC+(aU-.5)*vec2(uA,1.),aZ);
 if(uRise>0.){P.y-=t*uRise*(.4+.8*s);P.x+=.02*sin(uT*.2+s*40.)+.03*t*(s-.5);P.z-=.05*t;}
 else P*=.12+1.02*pow(t,.8);
 // the first point of the Crab's wind is its heart: the pulsar, beating
 if(uPls>0.&&gl_VertexID==0){vec3 v=vec3(0.,0.,uZ)-uCam;vC=vec3(0.);vS=1.;if(v.z<.05){none();return;}vec2 p=toScreen(v);vS=(1.7+1.1*uPls)*uDpr*clamp(.9/v.z,.6,2.);vC=vec3(.8,.9,1.)*(.5+1.3*uPls)*smoothstep(.05,.2,v.z);
  gl_PointSize=ceil(vS*7.);gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);return;}
 P+=.006*vec3(sin(uT*.5+s*50.),cos(uT*.43+s*70.),sin(uT*.37+s*90.));
 P=uM*P;vec3 v=P+vec3(0.,0.,uZ)-uCam;vC=vec3(0.);vS=1.;if(v.z<.05){none();return;}vec2 p=toScreen(v);
 vec3 b=lin(textureLod(uTex,aU,4.).rgb);float l=dot(b,vec3(.25,.6,.15));b/=max(max(b.r,max(b.g,b.b)),.02);
 float a=smoothstep(.01,.09,l)*smoothstep(0.,.18,t)*(1.-smoothstep(.55,1.,t))*pow(h(id*3.7),2.),r=(.38+.42*h(id*5.1))*uDpr*clamp(.9/v.z,.6,2.2);vS=r;if(a<.01){none();return;}
 vC=mix(b,vec3(1.),.2)*a*(uRise>0.?.2:.42)*smoothstep(.05,.2,v.z);gl_PointSize=ceil(r*7.);gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);}`;
  const FW = `#version 300 es
precision highp float;in vec3 vC;in float vS;uniform sampler2D uMask;uniform vec2 uRes;uniform float uExp,uDpr,uUse,uOn;out vec4 o;
void main(){vec2 d=(gl_PointCoord-.5)*ceil(vS*7.);float k=uOn*uExp;if(uUse>0.)k*=texture(uMask,gl_FragCoord.xy/(uRes*uDpr)).r;vec3 c=vC*pow(1.+dot(d,d)/(vS*vS),-2.2)*k;o=vec4(c,0.);}`;
  // which thread has which depth: one grey step a depth in the file, here one soft mask a depth (they always add up to one),
  // so two pieces that meet at a bright bridge overlap a little and no crack opens between them
  const FM = `#version 300 es
precision highp float;uniform sampler2D uPce;uniform float uK;out vec4 o;
void main(){ivec2 c=ivec2(gl_FragCoord.xy),m=textureSize(uPce,0)-1;vec4 s=vec4(0.);float w=0.;for(int y=-4;y<=4;y++)for(int x=-4;x<=4;x++){float g=exp(-float(x*x+y*y)/7.);int k=int(texelFetch(uPce,clamp(c+ivec2(x,y),ivec2(0),m),0).r*8.)-int(uK);w+=g;if(k>=0&&k<4)s[k]+=g;}o=s/w;}`;
  const PM = prog(
    `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`,
    FM,
  );
  function masks(w) {
    const W = w.lay.w,
      H = w.lay.h,
      fb = gl.createFramebuffer(),
      q = gl.createBuffer(),
      v = gl.createVertexArray();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, q);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const l = PM.at('a');
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    const out = [0, 4].map((k) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.viewport(0, 0, W, H);
      gl.disable(gl.BLEND);
      gl.useProgram(PM.p);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, w.lay.t);
      gl.uniform1i(PM.U.uPce, 2);
      gl.uniform1f(PM.U.uK, k);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE4);
      gl.generateMipmap(gl.TEXTURE_2D);
      [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ].forEach(([p, x]) => gl.texParameteri(gl.TEXTURE_2D, p, x));
      return t;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    gl.deleteTexture(w.lay.t);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
    return out;
  }
  const PS = prog(VS, FS),
    PL = prog(VL, FS),
    PK = prog(VK, FK),
    PW = prog(VW, FW);

  let sd = 97;
  const rnd = () => {
    sd = (sd * 16807) % 2147483647;
    return sd / 2147483647;
  };
  const lut = (() => {
    const g = new Float32Array(4096);
    for (let i = 0; i < 4096; i++) g[i] = rnd();
    return g;
  })();
  const vn = (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      f = x - i,
      k = y - j,
      u = f * f * (3 - 2 * f),
      v = k * k * (3 - 2 * k),
      a = (p, q) => lut[((p & 63) << 6) + (q & 63)];
    return lerp(lerp(a(i, j), a(i + 1, j), u), lerp(a(i, j + 1), a(i + 1, j + 1), u), v);
  };
  const ss = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const grid = (nx, ny) => {
    const ib = [],
      W = nx + 1;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * W + i,
          b = a + 1,
          c = a + W,
          d = c + 1;
        ib.push(a, b, c, b, d, c);
      }
    return new Uint32Array(ib);
  };
  function vao(P, data, stride, types, ib) {
    const v = gl.createVertexArray(),
      b = gl.createBuffer();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [nm, s, o] of types) {
      const l = P.at(nm);
      if (l < 0) continue;
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, s, gl.FLOAT, false, stride * 4, o * 4);
    }
    if (ib) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ib, gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    return v;
  }

  // spec: {law, depth, rise, wind, star}; w.m.shape: the outline of the gas (make-layers.cjs)
  // bm: the picture, read only for the cliffs' relief
  // (built in short slices, so the page keeps moving meanwhile)
  async function build(w, bm, spec) {
    let t0 = performance.now();
    const rest = async () => {
      if (performance.now() - t0 > 5) {
        await new Promise((r) => setTimeout(r));
        t0 = performance.now();
      }
    };
    const V = { spec };
    if (w.lay) w.pcs = masks(w);
    const S = w.m.shape,
      A = w.A;
    let hAt;
    if (spec.law === 'lobes') {
      // (two open funnels, wider than the gas: where the body ends is up to the light in the picture, not to the sheet)
      const R = (s) => 0.085 + 0.6 * Math.sqrt(s * s + 0.004);
      const nx = mob ? 72 : 260,
        ny = mob ? 48 : 180,
        vb = [];
      for (let j = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++) {
          const s = (i / nx) * 2 - 1;
          vb.push(s, (j / ny) * 2 * Math.PI, R(s), (R(s + 0.02) - R(s - 0.02)) / (0.04 * S.s));
        }
      const ib = grid(nx, ny);
      V.n = ib.length;
      V.va = vao(
        PL,
        new Float32Array(vb),
        4,
        [
          ['aU', 2, 0],
          ['aR', 2, 2],
        ],
        ib,
      );
      const ax = (S.axis * Math.PI) / 180;
      V.ax = [Math.cos(ax), Math.sin(ax), S.s];
      hAt = (x, y) => {
        const s = x * V.ax[0] + y * V.ax[1],
          b = -x * V.ax[1] + y * V.ax[0] - 0.02,
          r = R(s / S.s);
        return r * Math.sqrt(Math.max(1 - (b / r) ** 2, 0.04));
      };
    } else if (spec.law === 'shell') {
      const NB = S.out.length,
        at = (a, x, y) => {
          const q = (Math.atan2(y, x) / 6.28319 + 0.5) * NB,
            k = Math.floor(q);
          return lerp(a[k % NB], a[(k + 1) % NB], q - k);
        },
        mean = (a) => a.reduce((s, v) => s + v, 0) / a.length,
        mo = mean(S.out),
        mr = S.rim ? mean(S.rim) : 0;
      // (every direction meets in the middle: one height there, or the sheet creases)
      hAt = (x, y) => {
        const r = Math.hypot(x, y),
          Ro = lerp(mo, at(S.out, x, y), ss(0.1, 0.8, r / mo));
        let h;
        // the ring: a hollow egg, its bright rim where it curves away, and round it a thick, ragged halo of cooler gas
        if (S.rim) {
          const Ri = lerp(mr, at(S.rim, x, y), ss(0.1, 0.8, r / mr)),
            q = r / Ri;
          h =
            Ri * spec.depth * Math.sqrt(Math.max(1 - q * q, 0)) +
            0.17 * ss(0.95, 1.7, q) * Math.sqrt(Math.max(1 - (r / (Ro * 1.3)) ** 2, 0));
        } else h = Ro * spec.depth * Math.sqrt(Math.max(1 - (r / (Ro * 1.06)) ** 2, 0));
        return 0.014 + h * (0.94 + 0.18 * (vn(x * 6 + 42, y * 6 + 46) - 0.5));
      };
      const ny = mob ? 64 : 220,
        nx = Math.round(ny * A),
        W1 = nx + 1,
        H = new Float32Array(W1 * (ny + 1)),
        vb = new Float32Array(W1 * (ny + 1) * 5);
      for (let j = 0, k = 0; j <= ny; j++) {
        await rest();
        for (let i = 0; i <= nx; i++, k++) H[k] = hAt(w.C[0] + (i / nx - 0.5) * A, w.C[1] + (j / ny - 0.5));
      }
      for (let j = 0, k = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++, k++) {
          const l = i ? k - 1 : k,
            r = i < nx ? k + 1 : k,
            u = j ? k - W1 : k,
            d = j < ny ? k + W1 : k;
          vb.set([i / nx, j / ny, H[k], ((H[r] - H[l]) * ny) / 10, ((H[d] - H[u]) * ny) / 10], k * 5);
        }
      await rest();
      const ib = grid(nx, ny);
      V.n = ib.length;
      V.va = vao(
        PS,
        vb,
        5,
        [
          ['aU', 2, 0],
          ['aZ', 1, 2],
          ['aN', 2, 3],
        ],
        ib,
      );
    } else {
      const gy = mob ? 300 : 500,
        gx = Math.round(gy * A),
        cv =
          typeof OffscreenCanvas !== 'undefined'
            ? new OffscreenCanvas(gx, gy)
            : Object.assign(document.createElement('canvas'), { width: gx, height: gy }),
        g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(bm, 0, 0, gx, gy);
      const px = g.getImageData(0, 0, gx, gy).data;
      // the broad light: the picture's brightness averaged over a window (sums of sums, so it costs nothing per point)
      const l2 = new Float32Array(256).map((_, i) => Math.pow(i / 255, 2.2)),
        I = new Float64Array((gx + 1) * (gy + 1)),
        R = Math.round(gy * 0.045);
      for (let j = 0, o = 0; j < gy; j++) {
        await rest();
        let q = 0;
        for (let i = 0; i < gx; i++, o += 4) {
          q += Math.min(0.25 * l2[px[o]] + 0.6 * l2[px[o + 1]] + 0.15 * l2[px[o + 2]], 0.35);
          I[(j + 1) * (gx + 1) + i + 1] = I[j * (gx + 1) + i + 1] + q;
        }
      }
      const broad = (u, v) => {
        const i = (u < 0 ? -u * 0.58 : u > 1 ? 1 - (u - 1) * 0.58 : u) * gx,
          j = v * gy,
          a = clamp(Math.round(i - R), 0, gx - 1),
          b = clamp(Math.round(i + R), a + 1, gx),
          c = clamp(Math.round(j - R), 0, gy - 1),
          d = clamp(Math.round(j + R), c + 1, gy),
          q = (x, y) => I[y * (gx + 1) + x];
        return (q(b, d) - q(a, d) - q(b, c) + q(a, c)) / ((b - a) * (d - c));
      };
      hAt = (x, y) => {
        const v = y + w.pass[1];
        return lerp(0.62, -0.02, ss(0.16, 0.42, v)) - 0.34 * Math.pow(clamp((v - 0.42) / 0.58, 0, 1), 1.25);
      };
      // the relief follows the broad light (never single stars, they would be drawn out into splinters)
      const SIDE = 0.45,
        ny = mob ? 92 : 340,
        nx = Math.round(ny * A * (1 + 2 * SIDE)),
        vb = new Float32Array((nx + 1) * (ny + 1) * 4);
      for (let j = 0, k = 0; j <= ny; j++) {
        await rest();
        for (let i = 0; i <= nx; i++, k += 4) {
          const u = (i / nx) * (1 + 2 * SIDE) - SIDE,
            v = j / ny,
            x = w.C[0] + (u - 0.5) * A,
            y = w.C[1] + (v - 0.5);
          const ex = (Math.min(u, 1 - u) + SIDE) * A,
            e =
              ss(0.12, 0.8, ex + 0.3 * (vn(x * 5 + 7, y * 5 + 3) - 0.5) + 0.12 * (vn(x * 13 + 7, y * 13 + 3) - 0.5)) *
              ss(0, 0.16, v + 0.06 * (vn(x * 11, y * 11) - 0.5)) *
              ss(0, 0.03, 1 - v);
          vb.set(
            [u, v, hAt(x, y) - 0.045 * (vn(x * 7 + 3, y * 7 + 9) - 0.5) - 0.2 * broad(u, v) * ss(0.36, 0.55, v), e],
            k,
          );
        }
      }
      await rest();
      const ib = grid(nx, ny);
      V.n = ib.length;
      V.va = vao(
        PK,
        vb,
        4,
        [
          ['aU', 2, 0],
          ['aZ', 1, 2],
          ['aE', 1, 3],
        ],
        ib,
      );
    }
    // the wind's starting places (how bright each spark is depends on the gas there, see VW)
    const wb = [],
      cl = spec.law === 'cliff';
    for (let k = 0; k < (mob ? 1600 : 5200); k++) {
      const u = 0.04 + 0.92 * rnd(),
        v = cl ? 0.36 + 0.26 * rnd() : 0.04 + 0.92 * rnd(),
        x = w.C[0] + (u - 0.5) * A,
        y = w.C[1] + (v - 0.5),
        h = hAt(x, y);
      wb.push(u, v, cl ? h : h * (rnd() < 0.5 ? -1 : 1) * (0.7 + 0.35 * rnd()));
    }
    V.nw = wb.length / 3;
    V.wind = vao(PW, new Float32Array(wb), 3, [
      ['aU', 2, 0],
      ['aZ', 1, 2],
    ]);
    w.vol = V;
  }

  // v: view (W,H,DPR,T,x,y,z,r,L,lin); o: {M (3x3 column-major turn), exp, on, mask (0/1), ph (light front 0..1), flow, ms: mouse x, y, light, pls: the pulsar's beat}
  function draw(w, v, o) {
    const V = w.vol;
    if (!V) return;
    const set = (P) => {
      const U = P.U;
      gl.useProgram(P.p);
      gl.uniform1i(U.uTex, 0);
      gl.uniform1i(U.uMask, 1);
      gl.uniform1i(U.uPa, 2);
      gl.uniform1i(U.uPb, 4);
      gl.uniform1i(U.uFlo, 3);
      gl.uniform2f(U.uRes, v.W, v.H);
      gl.uniform1f(U.uDpr, v.DPR);
      gl.uniform1f(U.uT, v.T);
      gl.uniform1f(U.uRot, v.r);
      gl.uniform1f(U.uFoc, v.L);
      gl.uniform1f(U.uA, w.A);
      gl.uniform1f(U.uZ, w.Z);
      gl.uniform2f(U.uC, w.C[0], w.C[1]);
      gl.uniform1f(U.uExp, o.exp);
      gl.uniform1f(U.uFlow, o.flow === undefined ? 1 : o.flow);
      gl.uniform3f(U.uCam, v.x, v.y, v.z);
      gl.uniformMatrix3fv(U.uM, false, o.M);
      gl.uniform4f(U.uRef, ...(o.ref || [0, 0, -1, 0]));
      gl.uniform1f(U.uUse, o.mask ? 1 : 0);
      gl.uniform1f(U.uOn, o.on);
      gl.uniform3f(U.uMs, ...(o.ms || [0, 0, 0]));
      gl.uniform1f(U.uPh, o.ph || 0);
      gl.uniform1f(U.uSr, V.spec.star || 0);
      return U;
    };
    [
      [0, w.tex],
      [2, w.pcs && w.pcs[0]],
      [4, w.pcs && w.pcs[1]],
      [3, w.flo && w.flo.t],
    ].forEach(([u, t]) => {
      gl.activeTexture(gl.TEXTURE0 + u);
      gl.bindTexture(gl.TEXTURE_2D, t || null);
    });
    gl.activeTexture(gl.TEXTURE0);
    // from the far side to the near one, so each sheet dims a little what lies behind it
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const sheet = () => gl.drawElements(gl.TRIANGLES, V.n, gl.UNSIGNED_INT, 0);
    if (V.spec.law === 'cliff') {
      const U = set(PK);
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, w.cor || w.tex);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(U.uCor, 5);
      gl.uniform1f(U.uCorK, w.cor ? w.corK : 0);
      gl.uniform4f(U.uCr, ...(w.m.core || [0, 0, 1, 1]));
      gl.bindVertexArray(V.va);
      sheet();
    } else if (V.spec.law === 'shell') {
      const U = set(PS);
      gl.uniform1i(U.uLob, 0);
      gl.bindVertexArray(V.va);
      for (let k = 7; k >= 0; k--) {
        gl.uniform4f(U.uLay, (k + 0.5) / 4 - 1, k, k, 8);
        sheet();
      }
    } else {
      const U = set(PL),
        R = [1, 0.87, 0.74, 0.58];
      gl.uniform1i(U.uLob, 1);
      gl.uniform3f(U.uAx, ...V.ax);
      gl.bindVertexArray(V.va);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      for (let k = 0; k < 4; k++) {
        gl.uniform4f(U.uLay, R[k], k * 2, 7 - k, 8);
        sheet();
      }
      gl.cullFace(gl.FRONT);
      for (let k = 3; k >= 0; k--) {
        gl.uniform4f(U.uLay, R[k], k * 2, k, 8);
        sheet();
      }
      gl.disable(gl.CULL_FACE);
    }
    if (v.T > 0 || o.pls) {
      const U = set(PW);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1f(U.uPer, V.spec.wind || 26);
      gl.uniform1f(U.uRise, V.spec.rise || 0);
      gl.uniform1f(U.uPls, o.pls || 0);
      gl.bindVertexArray(V.wind);
      gl.drawArrays(gl.POINTS, 0, v.T > 0 ? V.nw : 1);
    } // (with reduced motion only the star in the middle)
    gl.bindVertexArray(null);
  }
  return { build, draw };
}

// a turn by a about the axis (x,y,z) (unit), column-major; mul(a,b): first b, then a
export function turn(a, x, y, z) {
  const c = Math.cos(a),
    s = Math.sin(a),
    t = 1 - c;
  return new Float32Array([
    c + t * x * x,
    t * x * y + s * z,
    t * x * z - s * y,
    t * x * y - s * z,
    c + t * y * y,
    t * y * z + s * x,
    t * x * z + s * y,
    t * y * z - s * x,
    c + t * z * z,
  ]);
}
export function mul(a, b) {
  const o = new Float32Array(9);
  for (let c = 0; c < 3; c++)
    for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[r + 3] * b[c * 3 + 1] + a[r + 6] * b[c * 3 + 2];
  return o;
}
