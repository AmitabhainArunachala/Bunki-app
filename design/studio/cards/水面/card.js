/* global Image, IntersectionObserver, addEventListener, devicePixelRatio, document, matchMedia, performance, requestAnimationFrame, setTimeout */
// The sea: one real picture, bent by a small shader. The letters’ ink, its order of writing and the sea’s mask are in tex/aux.webp.
{const cv=document.getElementById('cv'),s1=document.getElementById('s1');
const FR=`precision highp float;
uniform vec2 R; uniform float px,T,W; uniform sampler2D S,A; uniform vec3 Q[6];
float h1(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float ax(vec2 p,float k){vec2 u=clamp(p/R,vec2(.002),vec2(.998));float c=mod(k,2.),r=floor(k/2.);return texture2D(A,vec2(u.x+c,u.y+r)*.5).r;}
vec3 lin(vec3 c){return pow(c,vec3(2.2));} vec3 enc(vec3 c){return pow(c,vec3(1./2.2));}

vec2 whirl(vec2 p,vec2 c,vec2 r,float a){vec2 q=(p-c)/r;float d=length(q);if(d>=1.)return p;float f=1.-d;f=f*f*(3.-2.*f);float t=a*f;float s=sin(t),k=cos(t);q=mat2(k,s,-s,k)*q;return c+q*r;}
vec2 flow(vec2 p,float a){
  p=whirl(p,vec2(238.,452.),vec2(56.,18.),a);p=whirl(p,vec2(347.,505.),vec2(58.,24.),a);p=whirl(p,vec2(213.,544.),vec2(74.,25.),a);p=whirl(p,vec2(104.,591.),vec2(70.,24.),a);p=whirl(p,vec2(319.,383.),vec2(42.,14.),a);return p;}
void main(){
  vec2 p=gl_FragCoord.xy*px;p.y=R.y-p.y; float sea=ax(p,2.);
  vec2 d=vec2(0.);float cr=0.,far=smoothstep(260.,620.,p.y);
  float a=vn(p/vec2(90.,40.)+vec2(T*.10,T*.07))*6.283,b=vn(p/vec2(70.,34.)+9.+vec2(-T*.08,T*.09))*6.283;
  d+=vec2(sin(a+T*.6)*1.7,cos(b+T*.5)*1.1)*sea*mix(.35,1.,far);
  for(int i=0;i<6;i++){vec3 k=Q[i];if(k.z>=0.){vec2 v=(p-k.xy)*vec2(1.,2.1);float r=length(v)+.01,w=r-k.z*120.;float e=exp(-w*w/700.)*exp(-k.z*1.1);d+=v/r*sin(w*.24)*e*4.5*sea;cr+=cos(w*.24)*e*sea;}}
  
  float ph=T*.42; vec3 c=lin(texture2D(S,clamp((flow(p,sin(ph)*.62)+d)/R,.001,.999)).rgb); c*=1.+cr*.16;
  float o=ax(p,1.),on=W>=1.05?1.:1.-smoothstep(W-.006,W+.006,o),al=ax(p,0.)*on;
  vec3 t=clamp(c/vec3(.62,.55,.40),0.,1.3);float dn=ax(p,3.);vec3 ink=vec3(.0152,.0116,.0103)*(.55+2.3*pow(1.-dn,1.25))*(.8+.2*min(t,vec3(1.1)));
  float wet=exp(-pow((o-W)*22.,2.))*step(o,W)*step(W,1.05);ink+=wet*vec3(.018,.019,.02);
  c=mix(c,ink,al); gl_FragColor=vec4(enc(c),1.);
}
`;const TX=['tex/sea.webp','tex/aux.webp'];
(async()=>{try{
const gl=cv.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'});if(!gl)return;
const imgs=await Promise.all(TX.map(s=>new Promise((y,n)=>{const i=new Image;i.onload=()=>y(i);i.onerror=n;i.src=s})));
const sh=(k,s)=>{const o=gl.createShader(k);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o};
const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,FR));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))return;gl.useProgram(p);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const a=gl.getAttribLocation(p,'p');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
imgs.forEach((im,n)=>{gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);const f=gl.LINEAR;for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,f],[gl.TEXTURE_MAG_FILTER,f],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v)});
const u=n=>gl.getUniformLocation(p,n),uP=u('px'),uT=u('T'),uQ=u('Q[0]'),uW=u('W');gl.uniform2f(u('R'),390,681.00);gl.uniform1i(u('S'),0);gl.uniform1i(u('A'),1);
let q=Math.min(devicePixelRatio||1,2.5)*s1.clientWidth/390;const size=()=>{cv.width=Math.round(390*q);cv.height=Math.round(681.00*q);gl.viewport(0,0,cv.width,cv.height);gl.uniform1f(uP,390/cv.width)};size();
const drops=[];const Q=new Float32Array(18);const drop=(x,y)=>{drops.unshift([x,y,performance.now()]);drops.length=Math.min(drops.length,6)};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
let wr=-1e9;document.getElementById('again').onclick=()=>{if(calm)return;wr=performance.now();go()};let on=true,run=false,t0=performance.now(),last=0,slow=0,n=0;
const draw=now=>{Q.fill(-9);drops.forEach((d,i)=>{const g=(now-d[2])/1000;if(g<4.5){Q[i*3]=d[0];Q[i*3+1]=d[1];Q[i*3+2]=g}});gl.uniform3fv(uQ,Q);gl.uniform1f(uT,3+(calm?0:(now-t0)/1000)%3600);const g=(now-wr)/6200;gl.uniform1f(uW,g<1.06?g:2);gl.drawArrays(gl.TRIANGLES,0,3)};
const loop=now=>{if(!on||document.hidden){run=false;return}
  if(calm&&!drops.some(d=>now-d[2]<4600)){draw(now);run=false;return}
  draw(now);const dt=now-last;last=now;if(n++>20&&dt<400){slow=slow*.9+dt*.1;if(slow>30&&q>1){q=Math.max(1,q*.75);size();n=0;slow=0}}requestAnimationFrame(loop)};
const go=()=>{if(!run&&on&&!document.hidden){run=true;last=performance.now();requestAnimationFrame(loop)}};
new IntersectionObserver(e=>{on=e[0].isIntersecting;go()}).observe(s1);addEventListener('visibilitychange',go);
let held=0;const at=e=>{const r=cv.getBoundingClientRect();drop((e.clientX-r.left)*390/r.width,(e.clientY-r.top)*681.00/r.height);go()};
cv.addEventListener('pointerdown',at);cv.addEventListener('pointermove',e=>{if(e.buttons&&performance.now()-held>170){held=performance.now();at(e)}});
cv.addEventListener('webglcontextlost',()=>{s1.classList.remove('live');on=false});
draw(performance.now());if(gl.getError()===gl.NO_ERROR){s1.classList.add('live');go();if(!calm)setTimeout(()=>{drop(213,544);go()},900)}
}catch {s1.classList.remove('live')}})();}
