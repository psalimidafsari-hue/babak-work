// The black space itself. Deep, clean black first; then stars at four real depths, so when the camera moves they slide
// past each other instead of hanging behind the page like wallpaper:
//   sky     far behind everything the real one: 66 000 stars of ESA's Hipparcos catalogue, each at its own place, with its own
//           brightness and colour (sky.bin, make-stars.cjs). Every world stands before the piece of sky where it truly
//           stands: M51 under the handle of the Plough, the Butterfly before the Milky Way's middle in Scorpius, the Crab
//           between the horns of Taurus. Through the hole in a world the next one's sky shows
//   deep    a wide, thin field that drifts slowly
//   near    a box of stars the camera cruises through; it wraps round the camera, so it never ends
//   hero    fewer and larger ones with a body, a glow and spikes: they come up from the bottom of the space, grow, go out of
//           focus close to the lens and pass
// Scrolling is flying: the three fields with depth run toward the reader by TRAVEL for every screen of the page, also where
// the camera rests before a world, and a fast jump draws them out into trails.
// The Milky Way's dust of faint stars and the trace of light between them are drawn, not catalogued, but they lie where the
// real band lies, dark lanes included: far from it, as at M51, the space is plain black. Colours are those of glowing bodies from 2900 to 20000 K. Each star is a pin-point with the tail of a real lens:
// a bright one is larger only because its tail shows, and only the very brightest carry spikes.
import { clamp, lerp } from './core.js';

// colour of a glowing body at K kelvin, linear, washed toward white the way a camera sees it
export function kelvin(K) {
  const t = K / 100;
  let r, g, b;
  r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332);
  g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755);
  b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  const c = [r, g, b].map((v) => Math.pow(clamp(v, 0, 255) / 255, 2.2)),
    m = Math.max(...c);
  return c.map((v) => lerp(v / m, 1, 0.06));
}

export const CRUISE = 0.034,
  TRAVEL = 1.5;
// where each world stands in the sky: right ascension, declination, turn of the picture (degrees), and its own place on the
// screen in screen heights from the middle. The disc is painted after the one round ISO-ChaI 147 in Chamaeleon
export const PLACES = {
  m51: [202.47, 47.2, -107],
  butterfly: [258.44, -37.1, 0],
  disc: [167.4, -76.6, 0],
  ring: [151.76, -40.44, 0],
  crab: [83.63, 22.01, 0],
  carina: [159.3, -58.6, 0],
};
const DOME = [3.2, 2],
  WIDE = 1.45,
  DEEP = [15, 9.4, 10],
  NEAR = [6.4, 4, 3.6],
  HERO = [1, 1, 8];

export const STAR_FS = `#version 300 es
precision highp float;in vec3 vF;in float vSize,vA,vSpk;in vec2 vV;out vec4 o;
mat2 rt(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){vec2 d=(gl_PointCoord-.5)*vSize,q=d;float L2=dot(vV,vV);
 if(L2>1.){float t=clamp(dot(d+.5*vV,vV)/L2,0.,1.);q=d-(-.5*vV+t*vV);}
 float hs=.5*vSize,win=1.-smoothstep(.7,1.,length(d)/hs),i=pow(1.+dot(q,q)/(vA*vA),-2.3)*win;
 if(vSpk>0.){float sp=0.;for(int k=0;k<3;k++){vec2 e=rt(1.5708+float(k)*1.0472)*d;sp+=exp(-abs(e.y)/(.5*vA))*exp(-abs(e.x)/(vSpk*.24));}i+=sp*.03*win;}
 o=vec4(vF*i,1.);}`;

export function makeCosmos(gl, prog, mob, half, ids, off) {
  let sd = 4242;
  const rnd = () => {
    sd = (sd * 16807) % 2147483647;
    return sd / 2147483647;
  };
  // ---------- where the Milky Way's band is crowded: a small map in its own longitude (once round) and latitude (+-40 degrees),
  // the middle at l = 0: wide and bright toward the centre, thin on the far side, split by the Great Rift, with the Coalsack
  const MW = 512,
    MH = 128,
    map = new Float32Array(MW * MH);
  {
    const lat = (nx, ny) => {
      const g = new Float32Array(nx * ny).map(() => rnd());
      return (x, y) => {
        const i = Math.floor(x),
          j = Math.floor(y),
          f = x - i,
          k = y - j,
          u = f * f * f * (f * (f * 6 - 15) + 10),
          v = k * k * k * (k * (k * 6 - 15) + 10),
          a = (p, q) => g[(((q % ny) + ny) % ny) * nx + (((p % nx) + nx) % nx)];
        return lerp(lerp(a(i, j), a(i + 1, j), u), lerp(a(i, j + 1), a(i + 1, j + 1), u), v);
      };
    };
    const oct = (n, m) => {
      const L = [],
        q = 0.25;
      for (let k = 0; k < m; k++) L.push(lat(n << k, Math.max(2, Math.round((n << k) * q))));
      return (x, y) => {
        let s = 0,
          a = 0.5,
          t = 0;
        L.forEach((l, k) => {
          s += a * l(x * (n << k), y * Math.max(2, Math.round((n << k) * q)));
          t += a;
          a *= 0.6;
        });
        return s / t;
      };
    };
    const A = oct(16, 5),
      B = oct(24, 5),
      sm = (a, b, x) => {
        const t = clamp((x - a) / (b - a), 0, 1);
        return t * t * (3 - 2 * t);
      },
      G = (x) => Math.exp(-x * x);
    for (let j = 0; j < MH; j++)
      for (let i = 0; i < MW; i++) {
        const x = (i + 0.5) / MW,
          y = (j + 0.5) / MH,
          l = x * 360 - (x > 0.5 ? 360 : 0),
          b = (y - 0.5) * 80,
          n = A(x, y),
          m = B(x + 0.3, y + 0.2);
        const h = 4.2 + 3.6 * G(l / 38),
          mid = (n - 0.5) * 5 - 0.8,
          d = (b - mid) / h,
          body =
            (0.2 + 0.8 * G(l / 62) + 0.3 * G((l + 73) / 14) + 0.22 * G((l - 78) / 18)) *
              Math.exp(-Math.abs(d) * 1.1) *
              (1 - 0.4 * G(d * 1.6)) +
            0.55 * G(Math.hypot(l, b * 1.15) / 11);
        const rift =
            sm(0.44, 0.6, m) *
            G((b - 1.6 - (l > 0 ? l * 0.05 : 0)) / (2.6 + 1.6 * G(l / 40))) *
            (l > -40 && l < 95 ? 1 : 0.55),
          sack = G(Math.hypot(l + 57, b) / 3.2);
        map[j * MW + i] =
          Math.max(0, body * (1 - 0.93 * Math.min(1, rift)) * (1 - 0.85 * sack) * (0.45 + 1.1 * sm(0.3, 0.72, n))) *
          sm(0, 0.12, y) *
          sm(0, 0.12, 1 - y);
      }
  }
  // directions: v = the picture's right, down and forward in the sky's own axes; g = the Milky Way's axes
  const RD = Math.PI / 180,
    dir = (a, d) => [Math.cos(d * RD) * Math.cos(a * RD), Math.cos(d * RD) * Math.sin(a * RD), Math.sin(d * RD)],
    GAL = [
      [-0.0548756, -0.8734371, -0.483835],
      [0.4941094, -0.4448296, 0.7469822],
      [-0.8676661, -0.1980764, 0.4559838],
    ];
  const places = ids.map((id, i) => {
    const [ra, de, tu] = PLACES[id],
      f = dir(ra, de),
      e = [-Math.sin(ra * RD), Math.cos(ra * RD), 0],
      n = [f[1] * e[2] - f[2] * e[1], f[2] * e[0] - f[0] * e[2], f[0] * e[1] - f[1] * e[0]],
      c = Math.cos(tu * RD),
      s = Math.sin(tu * RD);
    const R = e.map((v, k) => -v * c + n[k] * s),
      D = e.map((v, k) => -n[k] * c - v * s);
    return {
      sky: [...R, ...D, ...f],
      gal: [R, D, f].flatMap((v) => GAL.map((g) => g[0] * v[0] + g[1] * v[1] + g[2] * v[2])),
    };
  });
  const VQ = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
  const FD = `#version 300 es
precision highp float;out vec4 o;uniform sampler2D uB,uMask;uniform vec2 uRes,uOff;uniform float uDpr,uRot,uFoc,uK;uniform mat3 uM;uniform int uMk;
float m(vec2 q){vec2 s=vec2(${MW}.,${MH}.),e=q*s+.5,i=floor(e),f=fract(e);f=f*f*(3.-2.*f);return textureLod(uB,(i+f-.5)/s,0.).r;}
void main(){vec2 p=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr-.5*uRes;float c=cos(uRot),s=sin(uRot);
 vec2 q=(mat2(c,-s,s,c)*p/(uRes.y*mix(1.,uFoc,.5))-uOff)/${WIDE};vec3 g=normalize(uM*vec3(q,1.));vec2 lb=vec2(atan(g.y,g.x)/6.283185,asin(g.z)/1.396263+.5);
 if(lb.y<=0.||lb.y>=1.){o=vec4(0.,0.,0.,1.);return;}
 float a=m(lb),b=m(lb+vec2(.004,.012)),k=uMk==0?1.:texture(uMask,gl_FragCoord.xy/(uRes*uDpr)).r;if(uMk==1)k=1.-k;
 o=vec4(mix(vec3(.6,.74,1.),vec3(1.,.88,.74),clamp((a-b)*1.5+.5,0.,1.))*a*a*uK*k,1.);}`;
  const VS = `#version 300 es
precision highp float;in vec3 aQ;in vec4 aC;in float aR;
uniform vec2 uRes,uZr,uOff,uPOff;uniform float uDpr,uS,uDz,uRot,uFoc,uPRot,uPFoc,uSt,uMaxPS,uNear,uFade;uniform vec3 uCam,uPCam,uBox;uniform int uFar,uMk;uniform mat3 uM;uniform sampler2D uMask;
out vec3 vF;out float vSize,vA,vSpk;out vec2 vV;
mat2 rt(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void none(){gl_PointSize=0.;gl_Position=vec4(2.,2.,2.,1.);vF=vec3(0.);vSize=1.;vA=1.;vSpk=0.;vV=vec2(0.);}
void main(){vec2 p,pp;float fx=1.,cl=1.;
 if(uFar==1){vec3 d=aQ*uM;if(d.z<.2){none();return;}vec2 q=d.xy/d.z*${WIDE},f=vec2(uRes.y*mix(1.,uFoc,.5),uRes.y*mix(1.,uPFoc,.5));p=.5*uRes+rt(uRot)*(q+uOff)*f.x;pp=.5*uRes+rt(uPRot)*(q+uPOff)*f.y;fx=uFade;
  if(uMk>0){float k=textureLod(uMask,vec2(p.x/uRes.x,1.-p.y/uRes.y),0.).r;fx*=uMk==1?1.-k:k;}}
 else{vec3 r=fract(aQ-(uCam+vec3(0.,0.,uS))/uBox),v=vec3((r.xy-.5)*uBox.xy,r.z*uBox.z);float z=uCam.z+v.z;
  if(v.z<.03||z<uZr.x||z>=uZr.y){none();return;}
  float vis=smoothstep(0.,.22,1.-r.z)*smoothstep(.03,.1,v.z)*smoothstep(0.,.06,.5-abs(r.x-.5))*smoothstep(0.,.06,.5-abs(r.y-.5));
  vec3 w=v+(uCam-uPCam)+vec3(0.,0.,uDz);float n=max(v.z/uNear,.14);fx=vis/(n*n);cl=1.+.9*smoothstep(.6,.14,n);
  p=.5*uRes+rt(uRot)*v.xy*(uRes.y*uFoc/v.z);pp=w.z>.02?.5*uRes+rt(uPRot)*w.xy*(uRes.y*uPFoc/w.z):p;}
 float pk=aC.a*fx;
 vec2 V=(p-pp)*uDpr*uSt;float L=length(V);if(L>130.)V*=130./L;L=min(L,130.);
 // light spreads along the trail; the core stays about a pixel wide, only its tail grows with the light
 float a=(.54*uDpr+.14)*cl,k=L>1.?pow(1./(1.+L/(2.2*a)),.62):1.;pk=min(pk*k,22.);
 if(pk<.0025||p.x<-140.||p.y<-140.||p.x>uRes.x+140.||p.y>uRes.y+140.){none();return;}
 vSpk=pk>6.6&&L<2.5?clamp(pk*1.9,14.,56.)*uDpr:0.;
 float R=a*sqrt(max(pow(pk/.0022,1./2.3)-1.,0.))+1.;vSize=min(2.*max(R,vSpk)+2.+L,uMaxPS);
 vF=aC.rgb*pk;vA=a;vV=V;gl_PointSize=vSize;vec2 c=L>1.?(p+pp)*.5:p;gl_Position=vec4(c.x/uRes.x*2.-1.,1.-c.y/uRes.y*2.,0.,1.);}`;
  // far galaxies: real ones, cut out of the pictures' backgrounds (far.webp), tiny, each with its own turn and size
  const VG = `#version 300 es
precision highp float;in vec3 aQ;in vec4 aC;in float aR;uniform vec2 uRes,uPan;uniform float uDpr,uRot,uFoc,uMaxPS;out vec4 vC;out float vT;flat out vec2 vN;
void main(){vec2 D=vec2(${DOME[0].toFixed(1)},${DOME[1].toFixed(1)}),q=(fract(aQ.xy-uPan*1.02/D+.5)-.5)*D;float f=uRes.y*mix(1.,uFoc,.5),c=cos(uRot),s=sin(uRot);vec2 p=.5*uRes+mat2(c,s,-s,c)*q*f;
 vC=aC;vT=aR*6.2832;float n=floor(aQ.z+.5);vN=vec2(mod(n,6.),floor(n/6.));gl_PointSize=min(aC.a*uDpr,uMaxPS);gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);}`;
  const FG = `#version 300 es
precision highp float;in vec4 vC;in float vT;flat in vec2 vN;uniform sampler2D uB;out vec4 o;
void main(){vec2 d=gl_PointCoord-.5;float c=cos(vT),s=sin(vT);d=mat2(c,s,-s,c)*d*1.38;if(max(abs(d.x),abs(d.y))>.49)discard;o=vec4(pow(texture(uB,(vN+d+.5)/vec2(6.,4.)).rgb,vec3(2.2))*vC.rgb,1.);}`;
  // the large ones. aC.a is a star's radius in pixels at a distance of one screen height
  const VH = `#version 300 es
precision highp float;in vec3 aQ;in vec4 aC;in float aR;
uniform vec2 uRes,uZr;uniform float uDpr,uS,uDz,uRot,uFoc,uPRot,uPFoc,uSt,uMaxPS;uniform vec3 uCam,uPCam,uBox;out vec3 vF;out float vSize,vR,vDf,vSp;out vec2 vV;
mat2 rt(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void none(){gl_PointSize=0.;gl_Position=vec4(2.,2.,2.,1.);vF=vec3(0.);vSize=1.;vR=1.;vDf=0.;vSp=0.;vV=vec2(0.);}
void main(){float rz=fract(aQ.z-(uCam.z+uS)/uBox.z);vec3 v=vec3(aQ.xy*vec2(uBox.x,1.)-uCam.xy*.5,rz*uBox.z);float z=uCam.z+v.z;if(v.z<.07||z<uZr.x||z>=uZr.y){none();return;}
 float vis=smoothstep(0.,.3,1.-rz)*smoothstep(.07,.26,v.z);
 vec3 w=v+(uCam-uPCam)*vec3(.5,.5,1.)+vec3(0.,0.,uDz);vec2 p=.5*uRes+rt(uRot)*v.xy*(uRes.y*uFoc/v.z),pp=w.z>.02?.5*uRes+rt(uPRot)*w.xy*(uRes.y*uPFoc/w.z):p;
 float rc=aC.a*uRes.y/900.*uFoc/v.z,df=smoothstep(.6,.12,v.z),R=min(max(rc,.6),5.2)*(1.+.7*df)*uDpr;
 vec2 V=(p-pp)*uDpr*uSt;float L=length(V);if(L>170.)V*=170./L;L=min(L,170.);
 float pk=vis*(rc<.6?rc*rc/.36:1.)*mix(2.6,1.9,df)/(1.+L/(5.*R));
 if(pk<.003||p.x<-160.||p.y<-160.||p.x>uRes.x+160.||p.y>uRes.y+160.){none();return;}
 vSp=rc>.75&&L<3.?(1.-df)*min(rc*15.,58.)*uDpr*smoothstep(.75,1.3,rc):0.;
 vSize=min(2.*max(R*8.,vSp)+4.+L,uMaxPS);vF=aC.rgb*pk;vR=R;vDf=df;vV=V;gl_PointSize=vSize;vec2 c=L>1.?(p+pp)*.5:p;gl_Position=vec4(c.x/uRes.x*2.-1.,1.-c.y/uRes.y*2.,0.,1.);}`;
  const FH = `#version 300 es
precision highp float;in vec3 vF;in float vSize,vR,vDf,vSp;in vec2 vV;out vec4 o;
mat2 rt(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){vec2 d=(gl_PointCoord-.5)*vSize,q=d;float L2=dot(vV,vV);if(L2>1.){float t=clamp(dot(d+.5*vV,vV)/L2,0.,1.);q=d-(-.5*vV+t*vV);}
 float r=length(q)/vR,win=1.-smoothstep(.66,1.,length(d)/(.5*vSize)),core=mix(1.-smoothstep(.15,1.85,r),1.-smoothstep(.5,1.5,r),vDf),halo=mix(.2,.16,vDf)*pow(1.+r*r*.3,-1.75),sp=0.;
 if(vSp>0.)for(int k=0;k<3;k++){vec2 e=rt(1.5708+float(k)*1.0472)*d;sp+=exp(-abs(e.y)/(.42*vR+.2))*exp(-abs(e.x)/(vSp*.26));}
 vec3 hot=mix(vF,vec3(dot(vF,vec3(.3,.5,.2))),.55*core);o=vec4((hot*core+vF*(halo+sp*.075))*win,1.);}`;
  const PD = prog(VQ, FD),
    PS = prog(VS, STAR_FS),
    PG = prog(VG, FG),
    PH = prog(VH, FH);
  const qb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, qb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const vD = gl.createVertexArray();
  gl.bindVertexArray(vD);
  {
    const l = PD.at('a');
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
  }
  gl.bindVertexArray(null);
  const tex2 = (f, g, t, w, h, d, wrap) => {
    const x = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, x);
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, f, w, h, 0, g, t, d);
    else gl.texImage2D(gl.TEXTURE_2D, 0, f, g, t, d);
    [
      [gl.TEXTURE_MIN_FILTER, w ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, wrap],
      [gl.TEXTURE_WRAP_T, wrap],
    ].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    if (!w) gl.generateMipmap(gl.TEXTURE_2D);
    return x;
  };
  const tB = half ? tex2(gl.R16F, gl.RED, gl.FLOAT, MW, MH, map, gl.REPEAT) : null;
  let tG = null;
  (async () => {
    try {
      const b = await createImageBitmap(await (await fetch('/textures/webb/far.webp')).blob(), {
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      });
      tG = tex2(gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, 0, 0, b, gl.CLAMP_TO_EDGE);
      b.close && b.close();
    } catch (e) {
      console.error(e);
    }
  })();

  // star temperatures: most are cool dwarfs, the bright ones are blue giants or orange giants
  const temp = (big) => {
    const t = rnd();
    return big
      ? t < 0.55
        ? 9500 + 11000 * rnd()
        : t < 0.78
          ? 5600 + 2200 * rnd()
          : 3200 + 1000 * rnd()
      : t < 0.5
        ? 3300 + 1700 * rnd()
        : t < 0.82
          ? 5200 + 2200 * rnd()
          : 7800 + 7000 * rnd();
  };
  const pareto = (lo, hi, a) => Math.min(hi, lo * Math.pow(1 - rnd() * 0.99999, -1 / a));
  const put = (o, x, y, z, F, big) => {
    const c = kelvin(temp(big));
    o.push(x, y, z, c[0], c[1], c[2], F, rnd());
  };
  const dome = [],
    deep = [],
    near = [],
    far = [],
    hero = [];
  // star dust, only in the Milky Way's band (z = 1: it belongs to the band, whose light rises and falls with the worlds)
  {
    const M = [0, 1, 2].map((k) => GAL.map((g) => g[k])),
      cl = [3800, 4600, 5600, 7500, 11000].map(kelvin); // (from the band's axes back to the sky's)
    for (let n = 0, N = mob ? 16000 : 60000; n < N; ) {
      const x = rnd(),
        y = rnd(),
        i = (x * MW) | 0,
        j = (y * MH) | 0;
      if (rnd() * 1.35 > Math.pow(map[j * MW + i], 1.35) * Math.cos((y - 0.5) * 80 * RD)) continue;
      const g = dir(x * 360, (y - 0.5) * 80),
        c = cl[(rnd() * 5) | 0];
      dome.push(...M.map((m) => m[0] * g[0] + m[1] * g[1] + m[2] * g[2]), c[0], c[1], c[2], pareto(0.009, 0.3, 1.3), 0);
      n++;
    }
  }
  for (let i = 0, N = mob ? 1400 : 3600; i < N; i++) {
    const F = pareto(0.012, 1.6, 1);
    put(deep, rnd(), rnd(), rnd(), F, F > 0.25);
  }
  for (let i = 0, N = mob ? 2200 : 4600; i < N; i++) {
    const F = pareto(0.008, 1.6, 1.15);
    put(near, rnd(), rnd(), rnd(), F, F > 0.25);
  }
  // far galaxies: most a few pixels wide, a rare one large enough to see its arms
  for (let i = 0, N = mob ? 34 : 64; i < N; i++) {
    const big = i < 5,
      s = big ? 26 + 16 * rnd() : pareto(5, 22, 1.6),
      k = big ? 0.34 : 0.2 + 0.3 * rnd();
    far.push(rnd(), rnd(), i % 24, k, k * 0.96, k * 0.9, s * 1.9, rnd());
  }
  // (most are small, a few come by as real suns. They stand closer together near the way the camera takes: a star far beside
  // it has left the view long before it is near)
  for (let i = 0, N = mob ? 420 : 900; i < N; i++) {
    const F = pareto(0.34, 1.6, 1.6),
      r = 0.07 + 3.3 * Math.pow(rnd(), 1.15),
      q = rnd() * 2 * Math.PI;
    put(hero, r * Math.cos(q) * 1.25, r * Math.sin(q) * 0.85, rnd(), F, F > 0.6);
  }
  const field = (P, a) => {
    const n = a.length / 8,
      b = gl.createBuffer(),
      v = gl.createVertexArray();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW);
    const at = (nm, s, o) => {
      const l = P.at(nm);
      if (l < 0) return;
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, s, gl.FLOAT, false, 32, o * 4);
    };
    at('aQ', 3, 0);
    at('aC', 4, 3);
    at('aR', 1, 7);
    gl.bindVertexArray(null);
    return { v, n };
  };
  const F0 = field(PS, dome),
    F1 = field(PS, deep),
    F2 = field(PS, near),
    F3 = field(PG, far),
    F4 = field(PH, hero);

  // the real stars, brightest first: a step of one magnitude is 2.512 times the light, as in the sky
  let FR = null,
    tR = 0;
  (async () => {
    try {
      const b = await (await fetch('/textures/webb/sky.bin')).arrayBuffer(),
        n = Math.min((b.byteLength / 6) | 0, mob ? 30000 : 1e9),
        d = new DataView(b),
        a = new Float32Array(n * 8),
        K = Array.from({ length: 256 }, (_, i) => {
          const c = clamp(i / 85 - 0.5, -0.4, 2.2);
          return kelvin(4600 * (1 / (0.92 * c + 1.7) + 1 / (0.92 * c + 0.62)));
        });
      for (let i = 0; i < n; i++) {
        const o = i * 6,
          q = dir((d.getUint16(o, true) / 65536) * 360, (d.getInt16(o + 2, true) / 32767) * 90),
          c = K[d.getUint8(o + 5)];
        a.set(
          [q[0], q[1], q[2], c[0], c[1], c[2], 0.019 * Math.pow(10, 0.4 * (8.6 - (d.getUint8(o + 4) / 20 - 2))), 0],
          i * 8,
        );
      }
      FR = field(PS, a);
      tR = performance.now();
    } catch (e) {
      console.error(e);
    }
  })();

  // how far the sky has moved: a little with every sideways step of the camera, a piece on the way to a world
  const pan = (v) => [0.35 + v.x * 0.05 + v.z * 0.052, 1.06 + v.y * 0.05 - v.z * 0.03],
    offs = (v, i) => {
      const o = off(i);
      return [o[0] - v.x * 0.05 - (v.z - o[2]) * 0.052, o[1] - v.y * 0.05 + (v.z - o[2]) * 0.03];
    };
  // v: the view of this frame {W,H,DPR,T,dt,st,x,y,z,r,L,prev,maxPS,lin}; stars(v,a,b) draws the near stars with a<=z<b
  function set(v, Q = PS) {
    const U = Q.U,
      p = v.prev || v;
    gl.useProgram(Q.p);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform2f(U.uRes, v.W, v.H);
    gl.uniform1f(U.uDpr, v.DPR);
    gl.uniform1f(U.uSt, v.st);
    gl.uniform1f(U.uRot, v.r);
    gl.uniform1f(U.uFoc, v.L);
    gl.uniform1f(U.uPRot, p.r);
    gl.uniform1f(U.uPFoc, p.L);
    gl.uniform3f(U.uCam, v.x, v.y, v.z);
    gl.uniform3f(U.uPCam, p.x, p.y, p.z);
    gl.uniform1f(U.uMaxPS, v.maxPS);
    if (Q === PS) {
      gl.uniform1i(U.uMask, 1);
      gl.uniform1i(U.uMk, 0);
    }
    return U;
  }
  // (a wide screen gets a wider box, a phone a narrow one, so the stars stand where they can be seen; the way travelled is
  // folded into one length of the box: its numbers stay small however long the page is open)
  function box(v, F, B, speed, ref, a, b, Q = PS) {
    if (b <= v.z || a >= v.z + B[2]) return;
    const U = set(v, Q),
      p = v.prev || v;
    if (Q === PS) {
      gl.uniform1i(U.uFar, 0);
      gl.uniform1f(U.uNear, ref);
    }
    gl.uniform3f(U.uBox, B[0] * clamp(v.W / v.H / 1.65, 0.42, 2), B[1], B[2]);
    gl.uniform1f(U.uS, (v.T * speed + v.tr * TRAVEL) % B[2]);
    gl.uniform1f(U.uDz, (v.T ? v.dt * speed : 0) + (v.tr - p.tr) * TRAVEL);
    gl.uniform2f(U.uZr, a, b);
    gl.bindVertexArray(F.v);
    gl.drawArrays(gl.POINTS, 0, F.n);
  }
  return {
    back(v) {
      const P = pan(v),
        S = v.mask
          ? [
              [v.A, 1],
              [v.B, 2],
            ]
          : [[v.A, 0]];
      if (tB)
        for (const [i, k] of S) {
          const U = PD.U,
            o = offs(v, i);
          gl.useProgram(PD.p);
          gl.blendFunc(gl.ONE, gl.ONE);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, tB);
          gl.uniform1i(U.uB, 0);
          gl.uniform1i(U.uMask, 1);
          gl.uniform1i(U.uMk, k);
          gl.uniform2f(U.uRes, v.W, v.H);
          gl.uniform1f(U.uDpr, v.DPR);
          gl.uniform1f(U.uRot, v.r);
          gl.uniform1f(U.uFoc, v.L);
          gl.uniform2f(U.uOff, o[0], o[1]);
          gl.uniformMatrix3fv(U.uM, false, places[i].gal);
          gl.uniform1f(U.uK, 0.0014);
          gl.bindVertexArray(vD);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
      if (tG) {
        const U = PG.U;
        gl.useProgram(PG.p);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tG);
        gl.uniform1i(U.uB, 0);
        gl.uniform2f(U.uRes, v.W, v.H);
        gl.uniform1f(U.uDpr, v.DPR);
        gl.uniform1f(U.uRot, v.r);
        gl.uniform1f(U.uFoc, v.L);
        gl.uniform2f(U.uPan, P[0], P[1]);
        gl.uniform1f(U.uMaxPS, v.maxPS);
        gl.bindVertexArray(F3.v);
        gl.drawArrays(gl.POINTS, 0, F3.n);
      }
      const U = set(v),
        fr = FR ? (v.T ? clamp((performance.now() - tR) / 900, 0, 1) : 1) : 0;
      gl.uniform1i(U.uFar, 1);
      gl.uniform2f(U.uZr, -1e9, 1e9);
      for (const [i, k] of S) {
        const o = offs(v, i),
          q = offs(v.prev || v, i);
        gl.uniform1i(U.uMk, k);
        gl.uniform2f(U.uOff, o[0], o[1]);
        gl.uniform2f(U.uPOff, q[0], q[1]);
        gl.uniformMatrix3fv(U.uM, false, places[i].sky);
        gl.uniform1f(U.uFade, 1);
        gl.bindVertexArray(F0.v);
        gl.drawArrays(gl.POINTS, 0, (F0.n * (v.many || 1)) | 0);
        if (fr > 0) {
          gl.uniform1f(U.uFade, fr * fr * (3 - 2 * fr));
          gl.bindVertexArray(FR.v);
          gl.drawArrays(gl.POINTS, 0, (FR.n * (v.many || 1)) | 0);
        }
      }
    },
    stars(v, a, b) {
      box(v, F1, DEEP, CRUISE * 1.4, 4.5, a, b);
      box(v, F2, NEAR, CRUISE, 1, a, b);
      box(v, F4, HERO, CRUISE, 1, a, b, PH);
    },
  };
}
