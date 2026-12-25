const { chromium } = require('playwright'); const fs=require('fs');
const COMMON=`precision highp float;uniform vec2 R;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<7;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec3 stars(vec2 p){vec3 c=vec3(0);for(int k=0;k<3;k++){float s=18.+22.*float(k);vec2 g=p*s,i=floor(g),f=fract(g)-.5;float r=h(i+float(k)*17.);vec2 o=(vec2(h(i+3.),h(i+9.))-.5)*.7;float d=length(f-o);c+=step(.8,r)*mix(vec3(.6,.8,1.),vec3(1.,.85,.7),h(i+5.))*(.0012/(d*d+.0012))*(r-.75)*3.5;}return c;}
vec3 fin(vec3 c,vec2 u){c=c/(1.+c*.35)*1.2;c=pow(c,vec3(.4545));c+=(h(gl_FragCoord.xy)-.5)*.018;return c;}
`;
const SPACE=COMMON+`void main(){vec2 u=gl_FragCoord.xy/R;vec2 p=(gl_FragCoord.xy-.5*R)/min(R.x,R.y);
 bool wide=R.x>R.y;vec2 C=wide?vec2(.3,.1):vec2(.12,.22);float rad=wide?.33:.42;
 vec2 q=p+.35*vec2(fbm(p*2.+3.),fbm(p*2.+9.));float neb=fbm(q*1.8+vec2(2.,5.));
 vec3 c=vec3(.004,.008,.024);c+=vec3(.012,.05,.16)*pow(neb,3.4)*2.+vec3(.02,.13,.15)*pow(fbm(q*2.3+20.),5.)*2.;c+=stars(p)*1.1;
 vec3 L=normalize(vec3(-.75,.5,.35));vec2 d=(p-C)/rad;float r=length(d);
 float tilt=.42;mat2 M=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt));vec2 e=M*d;vec2 rg=vec2(e.x,e.y/.24);float rr=length(rg);
 float ring=smoothstep(1.32,1.36,rr)*smoothstep(2.25,2.1,rr)*(.35+.65*n(vec2(rr*38.,1.)))*(1.-.85*smoothstep(.02,.0,abs(rr-1.86)-.02));
 vec3 rc=mix(vec3(.95,.72,.55),vec3(.5,.75,.95),smoothstep(1.4,2.2,rr))*ring;
 float shp=smoothstep(1.02,.9,length(d-L.xy*dot(d,L.xy)/dot(L.xy,L.xy)))*step(dot(d,L.xy),0.)*step(0.,e.y);rc*=1.-.88*shp;
 float behind=step(0.,e.y);
 c=mix(c,rc,ring*.85*behind);
 if(r<1.){vec3 N=vec3(d,sqrt(1.-r*r));vec2 s=vec2(atan(e.x,N.z)*1.2,e.y*1.6);
  float w=fbm(vec2(s.x*1.6,s.y*5.)+1.4*fbm(s*3.));float b=fbm(vec2(s.x*.5+w*.5,s.y*7.+w*1.6));
  vec3 a=mix(vec3(.03,.24,.34),vec3(.16,.62,.62),smoothstep(.3,.65,b));a=mix(a,vec3(.98,.78,.55),smoothstep(.55,.78,w)*.75);
  float li=smoothstep(-.12,.9,dot(N,L));float rim=pow(1.-N.z,3.);
  float rs=smoothstep(.06,.0,abs(e.y+.16+.12*e.x*e.x)-.05);
  vec3 pl=a*li*1.75*(1.-.45*rs)+vec3(.25,.75,1.)*rim*(.1+li*1.5);c=mix(c,pl,smoothstep(1.,.992,r));}
 c+=vec3(.15,.55,.9)*exp(-max(r-1.,0.)*11.)*step(1.,r)*(.12+.75*max(0.,dot(normalize(d),normalize(L.xy))));
 c=mix(c,rc*1.25,ring*.9*(1.-behind));
 vec2 mo=wide?vec2(-.5,.16):vec2(-.32,-.42);vec2 m=(p-mo)/.055;float mr=length(m);if(mr<1.){vec3 N=vec3(m,sqrt(1.-mr*mr));c=vec3(.85,.6,.5)*(.55+.6*fbm(m*4.))*max(.015,dot(N,L))*1.6;}
 vec2 S=wide?vec2(-.3,-.12):vec2(-.2,-.2);vec2 dir=normalize(C-S);vec2 v=p-S;float al=dot(v,dir),ac=abs(dot(v,vec2(-dir.y,dir.x)));
 float tr=smoothstep(-.55,0.,al)*step(al,0.);c+=vec3(.35,.8,1.)*tr*tr*exp(-ac*ac/(.000006+.00006*(1.-tr)))*1.7;
 float ship=smoothstep(.0025,0.,ac-.011*(1.-clamp(al/.05,0.,1.)))*step(0.,al)*step(al,.05);c=mix(c,vec3(.9,.95,1.),ship);c+=vec3(.6,.9,1.)*.00035/(dot(v,v)+.00025);
 gl_FragColor=vec4(fin(c,u),1);}`;
const DESERT=COMMON+`
float sf(float s){float r=s<.7?s/.7:(1.-s)/.3;return mix(r,r*r*(3.-2.*r),.55);}
float dune(vec2 p){float w=p.x*.095-p.y*.05+.75*n(p*.055)+.12*sin(p.y*.16);float a=sf(fract(w))*(2.6+2.2*n(p*.05+4.));float w2=p.x*.27+p.y*.09+.6*n(p*.14+2.);return a+sf(fract(w2))*.55;}
vec2 O=vec2(.5,9.);float od(vec2 p){return length((p-O)*vec2(1.,.62))+1.5*(n(p*.42+3.)-.5)+.5*(n(p*1.3)-.5);}
float ht(vec2 p){float o=od(p);float k=smoothstep(3.,10.,o);return mix(-.5+.62*smoothstep(1.4,3.4,o),dune(p),k);}
float shd(vec3 p,vec3 l){float s=1.,t=.08;for(int i=0;i<40;i++){vec3 q=p+l*t;float d=q.y-ht(q.xz);s=min(s,9.*d/t);t+=clamp(d*.6,.06,.7);if(s<0.||t>18.)break;}return clamp(s,0.,1.);}
vec3 sky(vec3 d,vec3 l){float y=max(d.y,0.);vec3 c=mix(vec3(1.,.42,.13),vec3(.72,.27,.20),smoothstep(0.,.2,y));c=mix(c,vec3(.05,.12,.27),smoothstep(.1,.62,y));float s=max(dot(d,l),0.);c+=vec3(1.,.55,.2)*pow(s,14.)*.55+vec3(1.,.85,.55)*pow(s,900.)*4.;float cl=fbm(vec2(d.x*2.5,d.y*13.)+4.);c+=vec3(1.,.55,.35)*smoothstep(.52,.85,cl)*.35*smoothstep(.02,.2,y);return c;}
float palm(vec2 p,float s,out float lit){p/=s;lit=0.;float b=.13*p.y*p.y;float t=smoothstep(.022,.012,abs(p.x-b)-.017*(1.4-p.y))*step(0.,p.y)*step(p.y,1.);vec2 q=p-vec2(.13,1.);float f=0.;
 for(int i=0;i<13;i++){float a=float(i)/12.*3.5-.18;float len=.62+.12*sin(float(i)*2.3);vec2 dr=vec2(cos(a),sin(a)*.62);float dd=9.,kk=0.;vec2 A=vec2(0.);for(int j=1;j<13;j++){float k=float(j)/12.;vec2 B=dr*len*k+vec2(0.,-.5*k*k*len);vec2 ab=B-A,ap=q-A;float hh=clamp(dot(ap,ab)/dot(ab,ab),0.,1.);float z=length(ap-ab*hh);if(z<dd){dd=z;kk=k-(1.-hh)/12.;}A=B;}
  float w=.062*sqrt(max(kk,0.))*(1.-kk*.92);float cut=.72+.28*sin((q.x*sign(dr.x+.01)*.7-q.y)*95.);float m=smoothstep(.008,0.,dd-w*cut);f=max(f,m);lit=max(lit,m*clamp((q.y+.05)*2.4-dd*6.,0.,1.));}
 return max(t,f);}
void main(){vec2 u=gl_FragCoord.xy/R;vec2 p=(gl_FragCoord.xy-.5*R)/min(R.x,R.y);bool wide=R.x>R.y;
 vec3 l=normalize(vec3(-.62,.2,.62));vec3 ro=vec3(0.,wide?2.7:3.3,-1.5);float pi=wide?-.13:-.1;vec3 d=normalize(vec3(p.x,p.y+pi+(wide?0.:-.06),wide?1.15:1.25));
 float t=.1;bool hit=false;for(int i=0;i<220;i++){vec3 q=ro+d*t;float e=q.y-ht(q.xz);if(e<.002*t){hit=true;break;}t+=e*.38;if(t>70.)break;}
 vec3 c=sky(d,l);
 if(hit){vec3 q=ro+d*t;float e=.004*t+.01;vec3 N=normalize(vec3(ht(q.xz-vec2(e,0))-ht(q.xz+vec2(e,0)),2.*e,ht(q.xz-vec2(0,e))-ht(q.xz+vec2(0,e))));
  float o=od(q.xz);N=normalize(N+vec3(sin((q.x*1.3+q.z*.3+n(q.xz*1.5)*1.5)*22.),0.,0.)*.09*exp(-t*.07)*smoothstep(5.,7.,o));
  float s=shd(q+N*.03,l);float df=max(dot(N,l),0.)*s;vec3 al=mix(vec3(.86,.43,.20),vec3(.95,.58,.31),n(q.xz*.7));
  float g=smoothstep(5.2,3.1,o+2.4*(fbm(q.xz*1.1)-.5));vec3 gr=mix(vec3(.06,.26,.05),vec3(.38,.62,.08),fbm(q.xz*5.));gr*=.55+.9*fbm(q.xz*vec2(26.,9.));al=mix(al,gr,g);
  vec3 a=al*(df*vec3(4.4,2.5,1.2)+vec3(.13,.15,.29)*(.6+.4*N.y)+vec3(.12,.05,.02));
  float fg=(1.-exp(-t*t*.00035))*.85;c=mix(a,mix(vec3(.72,.36,.26),vec3(1.,.55,.26),pow(max(dot(d,l),0.),6.)),fg);}
 float tw=(-.13-ro.y)/d.y;if(d.y<0.&&tw<t){vec3 q=ro+d*tw;float o=od(q.xz);if(o<4.){vec3 N=normalize(vec3((n(q.xz*vec2(3.,11.))-.5)*.05,1.,(n(q.xz*vec2(3.,11.)+7.)-.5)*.05));vec3 r=reflect(d,N);r.y=abs(r.y);float F=.25+.75*pow(1.-max(dot(-d,N),0.),3.);c=mix(vec3(.01,.10,.12),sky(r,l),F)*mix(.55,1.,smoothstep(2.6,1.7,o));}}
 float L;vec3 pc;
 for(int i=0;i<5;i++){float f=float(i);vec3 b=i==0?vec3(3.4,0,13.5):i==1?vec3(-2.6,0,12.6):i==2?vec3(4.1,0,10.6):i==3?vec3(-3.3,0,10.2):vec3(-2.3,0,8.4);b.y=ht(b.xz);float z=(b.z-ro.z);vec2 sp=vec2(b.x,b.y-ro.y)/z*(wide?1.15:1.25)-vec2(0.,pi+(wide?0.:-.06));float sz=(2.5+.6*sin(f*3.))/z*1.2;vec2 v=p-sp;if(mod(f,2.)>.5)v.x=-v.x;float m=palm(v,sz,L);pc=mix(vec3(.012,.022,.014),vec3(.30,.24,.05),L);c=mix(c,pc,m);}
 gl_FragColor=vec4(fin(max(mix(vec3(dot(c,vec3(.3,.6,.1))),c*1.18,1.38),0.),u),1);}`;
const HOLE=COMMON+`void main(){vec2 u=gl_FragCoord.xy/R;vec2 p=(gl_FragCoord.xy-.5*R)/min(R.x,R.y);bool wide=R.x>R.y;p-=wide?vec2(.18,.06):vec2(0.,.2);float ro=-.2;p=mat2(cos(ro),-sin(ro),sin(ro),cos(ro))*p;
 vec3 o=vec3(0.,2.1,-15.);vec3 f=normalize(-o),r=normalize(cross(vec3(0,1,0),f)),up=cross(f,r);vec3 d=normalize(f*(wide?1.15:1.3)+r*p.x+up*p.y);
 vec3 x=o,v=d;vec3 L=cross(x,v);float h2=dot(L,L);vec3 c=vec3(0);float tr=1.;bool in_=false;
 for(int i=0;i<700;i++){float r2=dot(x,x),rr=sqrt(r2);float dt=.035*clamp(rr*.6,.5,5.);vec3 a=-1.5*h2*x/(r2*r2*rr);vec3 nx=x+v*dt;v+=a*dt;
  if(x.y*nx.y<0.){float k=x.y/(x.y-nx.y);vec3 q=mix(x,nx,k);float R0=length(q.xz);if(R0>2.7&&R0<9.5){float an=atan(q.z,q.x);float sw=an+7./sqrt(R0);
    float g=fbm(vec2(R0*3.2,0.)+vec2(cos(sw),sin(sw))*1.5+3.)*.6+.6*fbm(vec2(R0*7.,sin(sw)*2.+cos(sw)));float T=pow(2.9/R0,1.15);
    float dp=1.+.62*dot(normalize(vec3(-q.z,0,q.x)),normalize(vec3(1,0,0)))/sqrt(R0*.42);float I=pow(T,1.9)*pow(max(g,0.),2.2)*5.5*pow(max(dp,.1),2.6)*smoothstep(2.7,3.1,R0)*smoothstep(9.5,5.5,R0);
    vec3 col=mix(vec3(1.,.13,.035),vec3(1.,.48,.13),smoothstep(.2,.65,T*dp));col=mix(col,vec3(1.,.86,.66),smoothstep(.65,1.25,T*dp));c+=tr*col*I*1.7;tr*=1.-clamp(I*.55,0.,.85);}}
  x=nx;if(rr<1.02){in_=true;break;}if(rr>24.)break;}
 if(!in_){vec3 w=normalize(v);vec2 s=vec2(atan(w.x,w.z),asin(clamp(w.y,-1.,1.)));c+=tr*(stars(s*1.3)*.6+vec3(.07,.012,.012)*pow(fbm(s*3.+4.),3.)+vec3(.003,.0015,.003));}
 gl_FragColor=vec4(fin(c,u),1);}`;
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const pick=process.argv[2]?.split(',');const k=+(process.argv[3]||1);
 await Promise.all(Object.entries({interstellaire:SPACE,desert:DESERT,trounoir:HOLE}).filter(e=>!pick||pick.includes(e[0])).flatMap(([id,fs_])=>[['haut',800,1300],['large',1200,760]].map(async([s,w,h])=>{const p=await b.newPage();const r=await p.evaluate(([src,w,h])=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('webgl',{preserveDrawingBuffer:true});const P=g.createProgram();for(const[t,x]of[[g.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'],[g.FRAGMENT_SHADER,src]]){const o=g.createShader(t);g.shaderSource(o,x);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))return'ERR '+g.getShaderInfoLog(o);g.attachShader(P,o);}g.linkProgram(P);g.useProgram(P);g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);g.uniform2f(g.getUniformLocation(P,'R'),w,h);g.enable(g.SCISSOR_TEST);for(let y=0;y<h;y+=64){g.scissor(0,y,w,64);g.drawArrays(g.TRIANGLES,0,3);g.finish();}return c.toDataURL('image/webp',.86);},[fs_,Math.round(w*k),Math.round(h*k)]);
  if(r.startsWith('ERR'))console.log(id,s,r);else fs.writeFileSync(`${id}-${s}.webp`,Buffer.from(r.split(',')[1],'base64'));})));
 const p=await b.newPage({viewport:{width:1280,height:760}});await p.setContent('<body style="margin:0;background:#444;display:grid;grid-template-columns:repeat(3,1fr);gap:4px">'+['haut','large'].flatMap(s=>['interstellaire','desert','trounoir'].map(i=>{try{return`<img style="height:${s=='haut'?480:270}px;margin:auto" src="data:image/webp;base64,${fs.readFileSync(`${i}-${s}.webp`,'base64')}">`}catch{return'<i></i>'}})).join(''));await p.screenshot({path:'planche.png'});await b.close();})();
