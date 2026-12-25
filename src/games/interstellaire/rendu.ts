/* Rendu 3D : tout est procédural (ciel, planètes, vaisseau, astéroïdes). */
import * as THREE from 'three';
import { SECTEURS, type ModuleId } from './config.ts';
import { TYPES, clamp, lerp, rng, type Phase, type Planete } from './logique.ts';

type Mods = Record<ModuleId, number>;
export interface Vue { vue: 'vol' | 'carte' | 'hangar' | 'arrivee'; w?: number; k?: Phase | ''; q?: number; z?: number; chaud?: number; sprint?: boolean; dist?: number; arr?: number; marche?: boolean; bas?: number; droite?: number; haut?: number; depart?: boolean; focus?: number }
export type Rendu = ReturnType<typeof creerRendu>;
const brute = (h: string) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace);

const BRUIT = `
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float rid(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*(1.-abs(2.*vn(p)-1.));p=p*2.1+3.7;a*=.5;}return s;}`;
const SOLEIL = new THREE.Vector3(-.65, .5, .58).normalize();

type Astre = Pick<Planete, 'type' | 'pal' | 'seed' | 'incl' | 'anneaux'>;
function matPlanete(p: Astre, inconnu: boolean) {
  const t = TYPES[p.type], c = p.pal.map(brute);
  return new THREE.ShaderMaterial({
    uniforms: { c0: { value: c[0] }, c1: { value: c[1] }, c2: { value: c[2] }, c3: { value: c[3] }, uT: { value: 0 }, uS: { value: new THREE.Vector3(p.seed, p.seed * 1.7, -p.seed) }, uL: { value: SOLEIL.clone() }, uSea: { value: t.sea || 0 }, uBand: { value: t.band || 0 }, uRid: { value: t.ridge || 0 }, uEm: { value: t.emis || 0 }, uCl: { value: t.cloud || 0 }, uF: { value: t.freq }, uInc: { value: inconnu ? 1 : 0 } },
    vertexShader: `varying vec3 vP,vN,vV;void main(){vP=normalize(position);vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `varying vec3 vP,vN,vV;uniform vec3 c0,c1,c2,c3,uS,uL;uniform float uT,uSea,uBand,uRid,uEm,uCl,uF,uInc;${BRUIT}
void main(){vec3 p=vP*uF+uS;float w=fbm(p*1.3+4.);float h=smoothstep(.22,.74,fbm(p+w*.9));vec3 col;vec3 em=vec3(0.);float spec=0.;
 float bh=fbm(vec3(vP.x*.8+w*.6,vP.y*(uBand>.5?7.:3.)+w*.7,vP.z*.8)+uS);
 h=mix(h,smoothstep(.25,.75,bh),uBand);
 if(uSea>0.){float s=smoothstep(uSea-.015,uSea+.015,h);vec3 mer=mix(c0,c1,smoothstep(uSea*.35,uSea,h));vec3 ter=mix(c2,c3,smoothstep(uSea+.03,uSea+.28,h));col=mix(mer,ter,s);spec=1.-s;}
 else{col=mix(c0,c1,smoothstep(.1,.5,h));col=mix(col,c2,smoothstep(.45,.9,h));}
 if(uBand>.5){vec3 q=vP-normalize(vec3(.5,-.32,.8));q.y*=1.9;float o=length(q);col=mix(col,mix(c3,c2,smoothstep(.0,.9,fract(o*9.-w*2.))*.5),smoothstep(.34,.24,o));}
 if(uRid>0.){float r=smoothstep(.78,.93,rid(p*1.15+w));r*=uRid;col=mix(col,c3,r*.8);em=c3*r*uEm;}
 float n=max(dot(vN,uL),0.);float lum=pow(smoothstep(-.12,1.,dot(vN,uL)),.9);
 if(uCl>0.){float cl=smoothstep(.62-uCl*.22,.82-uCl*.15,fbm(vP*vec3(2.4,4.2,2.4)+uS*2.+vec3(uT*.012,0.,uT*.006)+w*.7));col=mix(col,vec3(.98,.96,.92),cl*.88);em*=1.-cl;spec*=1.-cl;}
 vec3 H=normalize(uL+vV);col=col*(lum*1.12+.035)+em*(1.25-lum*.6)+vec3(1.,.93,.8)*spec*pow(max(dot(vN,H),0.),42.)*.7;
 float fr=pow(1.-max(dot(vN,vV),0.),2.6);col+=mix(c1,vec3(.85,.95,1.),.45)*fr*(lum*.85+.03);
 if(uInc>.5){float g=fbm(p*1.1);vec3 t=mix(mix(c0,c1,.6),c2,g*.7);t=mix(vec3(dot(t,vec3(.33))),t,.75);col=t*(.45+g*.5)*(lum*1.25+.12)+mix(c2,vec3(.6,.8,.75),.4)*fr*(.2+lum*.55);}
 gl_FragColor=vec4(col,1.);}` });
}
function meshPlanete(p: Astre, inconnu: boolean, seg = 64) {
  const g = new THREE.Group(), s = new THREE.Mesh(new THREE.SphereGeometry(1, seg, seg / 2), matPlanete(p, inconnu)); g.add(s); g.rotation.z = p.incl; g.userData.s = s;
  if (!inconnu) {
    const col = brute(p.pal[1]);
    const a = new THREE.Mesh(new THREE.SphereGeometry(1.09, 48, 24), new THREE.ShaderMaterial({ uniforms: { c: { value: col }, uL: { value: SOLEIL } }, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vN,vV;void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying vec3 vN,vV;uniform vec3 c,uL;void main(){float f=pow(clamp(-dot(vN,vV)*2.35,0.,1.),2.2);gl_FragColor=vec4(mix(c,vec3(.8,.95,1.),.35)*f*smoothstep(-.4,.7,dot(vN,uL)),1.);}` })); g.add(a);
  }
  if (p.anneaux) {
    const r = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.25, 96, 1), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { a: { value: brute(inconnu ? p.pal[1] : p.pal[2]) }, b: { value: brute(p.pal[0]) }, s: { value: p.seed }, L: { value: SOLEIL } },
      vertexShader: `varying vec3 q,wp;void main(){q=position;wp=mat3(modelMatrix)*position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 q,wp;uniform vec3 a,b,L;uniform float s;${BRUIT}void main(){float r=length(q);float n=vn(vec3(r*16.,s,0.))*.6+vn(vec3(r*55.,s,2.))*.4;float al=smoothstep(1.4,1.48,r)*smoothstep(2.25,2.1,r)*(.25+n*.85)*smoothstep(.02,.05,abs(r-1.88));
 vec3 u=wp/1.;float sz=length(u-L*dot(u,L));vec3 d=normalize(u);float omb=dot(u,L)<0.&&sz/length(wp)*r<1.?.12:1.;gl_FragColor=vec4(mix(b,a,n)*omb*1.05,al);}` }));
    r.rotation.x = Math.PI / 2 - .32; g.add(r);
  }
  return g;
}

/* ----- Le vaisseau : une seule maquette, vue en vol et au hangar ----- */
function construireVaisseau(mod: Mods) {
  const V = new THREE.Group(), M = (c: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .55, metalness: .15, flatShading: true, ...o });
  const os = M('#efe3cb'), rouge = M('#e2492f'), nuit = M('#23393c', { roughness: .4, metalness: .4 }), metal = M('#8fa09b', { metalness: .6, roughness: .35 }), verre = M('#123238', { roughness: .1, metalness: .7, emissive: '#1d6f70', emissiveIntensity: .5 });
  const add = <G extends THREE.BufferGeometry, X extends THREE.Material>(g: G, m: X, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, par: THREE.Object3D = V) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); par.add(o); return o; };
  const L = (pts: number[][], n = 10) => { const g = new THREE.LatheGeometry(pts.map(a => new THREE.Vector2(a[0], a[1])), n); g.rotateX(-Math.PI / 2); return g; }; // axe +y vers -z (avant)
  // fuselage
  add(L([[.02, 2.75], [.16, 2.55], [.34, 2.0], [.5, 1.3]].reverse()), rouge);
  add(L([[.5, 1.3], [.62, .5], [.64, -.5], [.56, -1.3]].reverse()), os);
  add(L([[.655, .32], [.66, .12]].reverse()), rouge); add(L([[.665, -.55], [.63, -.8]].reverse()), nuit);
  add(L([[.56, -1.3], [.42, -1.62], [.02, -1.62]].reverse()), nuit);
  const ck = add(new THREE.SphereGeometry(.34, 10, 7), verre, 0, .4, -1.05); ck.scale.set(.85, .75, 1.7);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) add(new THREE.BoxGeometry(.04, .12, .16), M('#ffd9a0', { emissive: '#ffc46b', emissiveIntensity: .9 }), s * .61, .12, -.15 + i * .28);
  // ailes
  const aile = (s: number) => { const sh = new THREE.Shape(); sh.moveTo(0, .9); sh.lineTo(1.75 * s, -.55); sh.lineTo(1.75 * s, -1.15); sh.lineTo(0, -.95); const g = new THREE.ExtrudeGeometry(sh, { depth: .09, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 1 }); g.rotateX(-Math.PI / 2); return g; };
  for (const s of [-1, 1]) { add(aile(s), os, .45 * s, -.14, 0); add(new THREE.BoxGeometry(.42, .13, .62), rouge, 1.98 * s, -.09, .84); add(new THREE.BoxGeometry(.09, .1, 1.1), nuit, 2.2 * s, -.09, .7); }
  const dv = new THREE.Shape(); dv.moveTo(0, 0); dv.lineTo(.95, 0); dv.lineTo(1.1, .95); dv.lineTo(.72, .95); const gd = new THREE.ExtrudeGeometry(dv, { depth: .08, bevelEnabled: false }); gd.rotateY(-Math.PI / 2); add(gd, rouge, .04, .5, .45);
  // moteurs : le réacteur en ajoute
  const mot = [[[0, 0, 1.0]], [[-.95, -.1, .8], [.95, -.1, .8]], [[-1.45, -.1, .7], [1.45, -.1, .7]], [[-.5, .55, .66], [.5, .55, .66]], [[0, -.62, .95]]]; const flammes: (THREE.Mesh | THREE.Sprite)[] = [];
  mot.slice(0, mod.reacteur + 1).flat().forEach(([x, y, k], n) => {
    const z = n ? 1.0 : 1.55; if (n) { add(new THREE.CylinderGeometry(.24 * k, .27 * k, 1.1, 10), os, x, y, z - .15, Math.PI / 2); add(new THREE.ConeGeometry(.24 * k, .4, 10), rouge, x, y, z - .9, -Math.PI / 2); add(new THREE.CylinderGeometry(.29 * k, .29 * k, .16, 10), nuit, x, y, z + .12, Math.PI / 2); }
    add(new THREE.CylinderGeometry(.24 * k, .36 * k, .42, 12, 1, true), M('#5d6c69', { metalness: .8, roughness: .3, side: THREE.DoubleSide }), x, y, z + .56 - (n ? .1 : 0), -Math.PI / 2);
    const f = add(new THREE.ConeGeometry(.29 * k, 1, 16, 8, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uP: { value: .5 }, uT: { value: n }, uC: { value: new THREE.Color(1, .36, .14) } }, vertexShader: `varying float y;varying vec2 u;void main(){y=position.y;u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying float y;varying vec2 u;uniform float uP,uT;uniform vec3 uC;void main(){float d=y+.07*sin(uT*40.+y*24.);float a=pow(1.-clamp(y,0.,1.),1.6);vec3 c=mix(vec3(1.,.95,.82),uC,smoothstep(.0,.55,d));gl_FragColor=vec4(c*a*(.35+uP*1.1),a);}` }), x, y, z + .75, Math.PI / 2);
    f.geometry.translate(0, .5, 0); f.userData.k = k; flammes.push(f);
    const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), color: '#ff7a3a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.position.set(x, y, z + .85); h.userData.k = k; V.add(h); flammes.push(h);
  });
  // bouclier : anneaux émetteurs
  for (let i = 0; i < mod.bouclier; i++) { add(new THREE.TorusGeometry(.7 + i * .02, .05, 6, 28), M('#3f9c94', { emissive: '#59d3c3', emissiveIntensity: .75 }), 0, 0, -.85 + i * .42); }
  // scanner : parabole puis antennes
  if (mod.scanner) { const g = new THREE.Group(); g.position.set(0, .66, .12); V.add(g); add(new THREE.CylinderGeometry(.035, .05, .4, 6), metal, 0, .15, 0, 0, 0, 0, g); add(new THREE.SphereGeometry(.34, 12, 5, 0, Math.PI * 2, 0, 1.1), M('#efe3cb', { side: THREE.DoubleSide }), 0, .22, -.1, 1.15, 0, 0, g).scale.y = .7; add(new THREE.SphereGeometry(.05, 8, 6), M('#ff6a4a', { emissive: '#ff5a3c', emissiveIntensity: 1.4 }), 0, .5, -.2, 0, 0, 0, g); V.userData.parabole = g; }
  for (let i = 1; i < mod.scanner; i++) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(.014, .03, 1.1, 5), metal, s * (.2 + i * .14), .22, -1.9 + i * .3, -1.2, 0, s * -.35);
  // soute : conteneurs sous les ailes
  for (let i = 0; i < mod.soute; i++) for (const s of [-1, 1]) { const x = s * (.62 + i * .38); add(new THREE.BoxGeometry(.32, .32, .85), M(['#d99a3e', '#4f8a83', '#c8553d'][i]), x, -.42, .28 + i * .12); add(new THREE.BoxGeometry(.34, .06, .87), nuit, x, -.42, .28 + i * .12); }
  // labo : serre vitrée
  if (mod.labo) for (let i = 0; i < mod.labo; i++) { const z = .55 + i * .55; add(new THREE.SphereGeometry(.3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M('#bfeadb', { transparent: true, opacity: .42, roughness: .1 }), -.36, .42, z - .2, 0, 0, .55); for (let j = 0; j < 4; j++) add(new THREE.IcosahedronGeometry(.09, 0), M(j % 2 ? '#7fae4a' : '#4c8a4a', { emissive: '#3d6b2c', emissiveIntensity: .4 }), -.4 + (j % 2) * .12, .52 + (j > 1 ? .06 : 0), z - .28 + j * .06); }
  V.userData.flammes = flammes; return V;
}
let _halo: THREE.CanvasTexture | undefined; function halo() { if (_halo) return _halo; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return _halo = new THREE.CanvasTexture(c); }
let _fumee: THREE.CanvasTexture | undefined; function fumee() { if (_fumee) return _fumee; const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d')!, r = rng('fumee'); for (let i = 0; i < 70; i++) { const a = r() * 6.28, d = r() * 34, s = r.r(12, 30), X = 64 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d * .7, g = x.createRadialGradient(X, Y, 0, X, Y, s); g.addColorStop(0, 'rgba(255,255,255,.11)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); } return _fumee = new THREE.CanvasTexture(c); }

function liberer(o: THREE.Object3D) { o.traverse((x) => { const m = x as THREE.Mesh; if (x instanceof THREE.Sprite) x.material.dispose(); else { m.geometry?.dispose(); for (const y of [m.material].flat()) y?.dispose(); } }); }

export function creerRendu(canvas: HTMLCanvasElement) {
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); let ratio = Math.min(devicePixelRatio || 1, 1.6); R.setPixelRatio(ratio);
  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, .1, 900), G = () => { const g = new THREE.Group(); S.add(g); return g; };
  S.add(new THREE.HemisphereLight('#a9cfd0', '#3a2018', 1.0)); const sol = new THREE.DirectionalLight('#fff0d8', 2.6); sol.position.copy(SOLEIL).multiplyScalar(10); S.add(sol);
  const contre = new THREE.DirectionalLight('#ff8a5c', .7); contre.position.set(3, -1, -4); S.add(contre);

  // ciel : nébuleuse calculée une fois par secteur dans une texture
  const cielRT = new THREE.WebGLRenderTarget(1536, 768), cielU = { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() }, s: { value: 0 } };
  cielRT.texture.generateMipmaps = false; cielRT.texture.wrapS = THREE.RepeatWrapping;
  const cielM = new THREE.ShaderMaterial({ uniforms: cielU, depthTest: false, vertexShader: `varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`, fragmentShader: `varying vec2 u;uniform vec3 a,b,c;uniform float s;${BRUIT}
void main(){float th=u.x*6.2831853,ph=(u.y-.5)*3.14159265;vec3 d=vec3(cos(ph)*cos(th),sin(ph),cos(ph)*sin(th));vec3 p=d*1.25+s;float w=fbm(p*1.2),n=fbm(p+w*1.1),m=fbm(p*1.5+n*1.2+5.);
 float bande=exp(-pow((d.y*.9+d.x*.28+.12*(w-.5))*2.1,2.));float dens=smoothstep(.28,.86,n*.72+bande*.34);
 vec3 col=vec3(.012,.036,.042);col=mix(col,a*.72,dens*.95);col=mix(col,b*.62,smoothstep(.22,.95,dens*m*1.45)*.8);col+=c*pow(smoothstep(.42,1.,dens*m*1.5),2.)*.42;col*=1.-.55*smoothstep(.4,.75,rid(p*1.1+9.)*.6+w*.28)*dens;
 float e=h31(floor(d*420.)+s);vec3 et=mix(vec3(1.,.82,.65),vec3(.78,.93,1.),h31(floor(d*420.)+3.));col+=et*step(.9984-.0012*bande,e)*(.35+.65*fract(e*9137.));
 gl_FragColor=vec4(col,1.);}` });
  const cielS = new THREE.Scene(); cielS.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), cielM)); const camO = new THREE.Camera();
  const voute = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: cielRT.texture }, k: { value: 1 } }, vertexShader: `varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 u;uniform sampler2D t;uniform float k;void main(){gl_FragColor=vec4(texture2D(t,u).rgb*k,1.);}` })); voute.renderOrder = -10; S.add(voute);
  let secteur = -1; function ciel(si: number) { if (si === secteur) return; secteur = si; const t = SECTEURS[si].teinte; (['a', 'b', 'c'] as const).forEach((k, i) => cielU[k].value.copy(brute(t[i]))); cielU.s.value = 3 + si * 7.3; R.setRenderTarget(cielRT); R.render(cielS, camO); R.setRenderTarget(null); }

  // poussière d'étoiles : chaque étoile est un trait dont la longueur suit la vitesse
  const NE = 1100, pe = new Float32Array(NE * 6), bo = new Float32Array(NE * 2), re = rng('etoiles');
  for (let i = 0; i < NE; i++) { const a = re() * 6.283, d = 3.5 + Math.pow(re(), .7) * 62, z = re(); for (let j = 0; j < 2; j++) { pe.set([Math.cos(a) * d, Math.sin(a) * d, z], (i * 2 + j) * 3); bo[i * 2 + j] = j; } }
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(pe, 3)); ge.setAttribute('b', new THREE.BufferAttribute(bo, 1));
  const uE = { uD: { value: 0 }, uL: { value: .2 }, uC: { value: new THREE.Color(.85, .95, .92) }, uA: { value: 1 } };
  const etoiles = new THREE.LineSegments(ge, new THREE.ShaderMaterial({ uniforms: uE, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute float b;uniform float uD,uL;varying float f;void main(){float z=-260.+mod(position.z*300.+uD,300.);f=smoothstep(-260.,-150.,z)*(1.-b*.75);gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy,z-b*uL,1.);}`, fragmentShader: `varying float f;uniform vec3 uC;uniform float uA;void main(){gl_FragColor=vec4(uC*f*uA,1.);}` })); etoiles.frustumCulled = false; S.add(etoiles);

  // vaisseau + bulle de bouclier
  const nef = G(); let ship: THREE.Group | null = null, cleShip = ''; const uB = { uA: { value: 0 }, uC: { value: new THREE.Color(.35, .9, .8) }, uT: { value: 0 } };
  const bulle = new THREE.Mesh(new THREE.SphereGeometry(2.6, 40, 24), new THREE.ShaderMaterial({ uniforms: uB, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `varying vec3 n,v;varying vec3 p;void main(){p=position;n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);v=normalize(-q.xyz);gl_Position=projectionMatrix*q;}`, fragmentShader: `varying vec3 n,v,p;uniform vec3 uC;uniform float uA,uT;void main(){float f=pow(1.-abs(dot(n,v)),2.4);float g=.5+.5*sin(p.y*9.+uT*5.);gl_FragColor=vec4(uC*(f*1.1+g*f*.5)*uA,1.);}` })); bulle.scale.set(1, .72, 1.25); nef.add(bulle);
  function vaisseau(mod: Mods) { const k = JSON.stringify(mod); if (k === cleShip) return; cleShip = k; if (ship) { nef.remove(ship); liberer(ship); } ship = construireVaisseau(mod); nef.add(ship); }

  // astéroïdes
  const roches = [0, 1, 2].map(k => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + .28 * Math.sin(v.x * 3.1 + k * 2) * Math.cos(v.y * 2.7 + k) + .2 * Math.sin(v.z * 5.3 + k * 4) + .1 * Math.sin(v.x * 9 + v.y * 8); v.multiplyScalar(n); p.setXYZ(i, v.x, v.y * .8, v.z); } g.computeVertexNormals(); const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: ['#9a7a62', '#7d6a5f', '#b08d6a'][k], roughness: .95, flatShading: true }), 46); m.frustumCulled = false; S.add(m); return m; });
  const rr = rng('roches'), ast = roches.flatMap((m) => Array.from({ length: 46 }, (_, i) => { const a = rr() * 6.283, d = 5.5 + Math.pow(rr(), .8) * 38; return { m, i, x: Math.cos(a) * d, y: Math.sin(a) * d * .75, z: rr() * 240, s: .35 + Math.pow(rr(), 3) * 3.4 * Math.min(1, d / 14), r: [rr() * 6, rr() * 6], v: rr.r(-.7, .7) }; }));
  const O = new THREE.Object3D(); let gA = 0;

  // pirates et leurs tirs
  const gP = G(), mp = new THREE.MeshStandardMaterial({ color: '#4a2a33', roughness: .5, metalness: .4, flatShading: true }), mp2 = new THREE.MeshStandardMaterial({ color: '#c22f3d', emissive: '#7a0f1c', flatShading: true });
  const pir = [-1, 0, 1].map((c, i) => { const g = new THREE.Group(), a = (ge: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0) => { const o = new THREE.Mesh(ge, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.y = ry; g.add(o); }; const oct = new THREE.OctahedronGeometry(1, 0); a(oct, mp, 0, 0, 0, .6, .42, 1.8); a(oct, mp2, 0, .28, -.2, .26, .3, .8); for (const s of [-1, 1]) { a(oct, mp, s * 1.1, -.1, .3, 1.1, .12, .75, s * .5); a(oct, mp2, s * 1.9, -.1, -.35, .12, .12, 1.1); } const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), color: '#ff3b4e', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); h.position.z = 1.8; h.scale.setScalar(2.6); g.add(h); gP.add(g); return { g, c, i }; });
  const tirs = Array.from({ length: 10 }, (_, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, 2.4), new THREE.MeshBasicMaterial({ color: '#ff5a5a', blending: THREE.AdditiveBlending, transparent: true })); gP.add(m); return { m, z: i * 7, x: 0, y: 0, dx: 0, dy: 2, d: 20 }; });

  // brume de la nébuleuse
  const gN = G(), rn = rng('brume'), brume = Array.from({ length: 44 }, (_, i) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: fumee(), transparent: true, depthWrite: false, opacity: 0, rotation: rn() * 6 })), a = rn() * 6.283, d = 5 + rn() * 26; m.position.set(Math.cos(a) * d, Math.sin(a) * d * .7, 0); m.scale.setScalar(rn.r(14, 34)); gN.add(m); return { m, z: rn() * 160, c: i % 3, s: -1 }; });

  // anneaux du quai : s'allument avec la chaleur du réacteur
  const gQ = G(), quai = Array.from({ length: 7 }, (_, i) => { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#39514f', roughness: .6, metalness: .4, flatShading: true }); g.add(new THREE.Mesh(new THREE.TorusGeometry(4.6, .32, 6, 8), m)); const l: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>[] = []; for (let j = 0; j < 8; j++) { const a = (j + .5) / 8 * 6.283, b = new THREE.Mesh(new THREE.BoxGeometry(.85, .16, .3), new THREE.MeshBasicMaterial({ color: '#1b2c2b' })); b.position.set(Math.cos(a) * 4.02, Math.sin(a) * 4.02, .1); b.rotation.z = a + Math.PI / 2; g.add(b); l.push(b); } g.rotation.z = Math.PI / 8; g.position.z = -5 - i * 7; gQ.add(g); return { g, l }; });
  for (const [x, y] of [[-4.4, -3], [4.4, -3], [-4.4, 3], [4.4, 3]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.3, .3, 60), new THREE.MeshStandardMaterial({ color: '#2b403f', flatShading: true })); b.position.set(x, y, -20); gQ.add(b); }
  const lampes = quai.flatMap(q => q.l);

  // anneau d'hyperespace + tunnel
  const gH = G(), arcs = Array.from({ length: 24 }, (_, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(3.4, .07, 6, 8, 6.283 / 24 * .72), new THREE.MeshBasicMaterial({ color: '#7fe3d2', transparent: true, blending: THREE.AdditiveBlending })); m.rotation.z = i / 24 * 6.283; gH.add(m); return m; });
  const uT = { t: { value: 0 }, a: { value: 0 }, c1: { value: new THREE.Color(.35, .95, .85) }, c2: { value: new THREE.Color(1, .45, .25) } };
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 420, 48, 1, true), new THREE.ShaderMaterial({ uniforms: uT, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 u;uniform float t,a;uniform vec3 c1,c2;${BRUIT}void main(){float an=u.x*6.2831853;vec3 q=vec3(cos(an),sin(an),0.);float s=pow(vn(q*9.+vec3(0.,0.,u.y*7.+t*1.6)),3.)*1.8+pow(vn(q*26.+vec3(0.,0.,u.y*11.+t*3.)),6.)*3.;float f=smoothstep(.98,.55,u.y)*smoothstep(0.,.3,u.y);gl_FragColor=vec4(mix(c1,c2,vn(q*2.+vec3(0.,0.,u.y*4.+t*.4)))*s*f*a,1.);}` })); tunnel.rotation.x = -Math.PI / 2; tunnel.position.z = -140; S.add(tunnel);

  // astre de la fronde, objet d'anomalie, planète de destination
  const astre = meshPlanete({ type: 'gazeuse', pal: ['#8f3f2c', '#e3a066', '#f6dfb4', '#c8553d'], seed: 12, incl: .35, anneaux: true }, false, 96); S.add(astre);
  const ano = G(), am = new THREE.MeshStandardMaterial({ color: '#0e2326', metalness: .9, roughness: .15, flatShading: true, emissive: '#1f8f85', emissiveIntensity: .5 }); const a1 = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), am); a1.scale.y = 1.7; ano.add(a1); const a2 = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.TorusGeometry(2.7 + i * .55, .05, 6, 60), new THREE.MeshBasicMaterial({ color: ['#ffb27a', '#7fe3d2', '#f3ead8'][i] })); ano.add(m); return m; });
  let dest: THREE.Group | null = null, cleDest = ''; function destination(p: Planete, inconnu: boolean) { const k = p.id + inconnu; if (k === cleDest) return; cleDest = k; if (dest) { S.remove(dest); liberer(dest); } dest = meshPlanete(p, inconnu, 128); S.add(dest); }

  // vignettes des planètes
  const vg: Record<string, string> = {}, vRT = new THREE.WebGLRenderTarget(176, 176, { samples: 4 }), vS = new THREE.Scene(), vC = new THREE.PerspectiveCamera(30, 1, .1, 50);
  function vignette(p: Planete, inconnu: boolean) { const k = p.id + inconnu; if (vg[k]) return vg[k]; const m = meshPlanete(p, inconnu, 64); m.rotation.x = .25; vS.add(m); vC.position.z = p.anneaux ? 8.4 : 4.6; R.setRenderTarget(vRT); R.setClearColor(0, 0); R.clear(); R.render(vS, vC); const n = 176, b = new Uint8Array(n * n * 4); R.readRenderTargetPixels(vRT, 0, 0, n, n, b); R.setRenderTarget(null); vS.remove(m); liberer(m); const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d')!, im = x.createImageData(n, n); for (let y = 0; y < n; y++)for (let i = 0; i < n; i++) { const s = ((n - 1 - y) * n + i) * 4, d = (y * n + i) * 4, al = b[s + 3]; im.data[d] = b[s]; im.data[d + 1] = b[s + 1]; im.data[d + 2] = b[s + 2]; const lu = Math.max(b[s], b[s + 1], b[s + 2]); im.data[d + 3] = al > 200 ? 255 : Math.max(al, Math.min(255, lu * 1.2)); } x.putImageData(im, 0, 0); return vg[k] = c.toDataURL(); }

  /* ----- état lissé ----- */
  const A = { v: 0, w: 0, ast: 0, pir: 0, neb: 0, quai: 0, hyp: 0, tun: 0, fro: 0, ano: 0, app: 0, dos: 0, dist: 0, bou: 0, tir: 0, ch: 0, orb: 0, fov: 55, sec: 0 };
  const vers = (k: keyof typeof A, cible: number, vit: number, dt: number) => { A[k] += (cible - A[k]) * (1 - Math.exp(-vit * dt)); return A[k]; };
  let W = 0, H = 0, T = 0, angle = 3, lent = 0; const look = new THREE.Vector3(), pos = new THREE.Vector3(), wL = new THREE.Vector3(), wP = new THREE.Vector3(); let vuePrec = ''; const hote = canvas.parentElement!;
  function taille() { const w = hote.clientWidth, h = hote.clientHeight; if (w && h && (w !== W || h !== H)) { W = w; H = h; R.setSize(w, h, false); cam.aspect = w / h; } }

  function image(f: Vue, dt: number) {
    dt = Math.min(dt, .1); T += dt; taille(); if (f.vue !== vuePrec) angle = 3; if (f.vue !== vuePrec) for (const k of ['ast', 'pir', 'neb', 'quai', 'hyp', 'tun', 'fro', 'ano', 'app', 'dos', 'bou'] as const) A[k] = 0;
    if (dt > .034) { if (++lent > 60 && ratio > .65) { ratio = Math.max(.65, ratio * .82); R.setPixelRatio(ratio); lent = 0; } } else if (lent > 0) lent--;
    const vol = f.vue === 'vol', k = vol ? f.k : '', q01 = f.q ?? 0, on = (b: boolean) => (b ? 1 : 0);
    const w = vers('w', vol ? f.w ?? 0 : f.vue === 'hangar' ? .35 : .4, 2.2, dt), quai = on(k === 'chauffe');
    vers('v', !vol ? .12 : !f.marche ? .04 : k === 'chauffe' ? 0 : k === 'saut' ? 6 : k === 'approche' ? .7 * (1 - q01 * .8) : .35 + 1.7 * w, k === 'saut' ? 1.2 : 1.6, dt);
    vers('ast', on(k === 'asteroides'), .8, dt); vers('pir', on(k === 'pirates'), .9, dt); vers('neb', on(k === 'nebuleuse'), .7, dt); vers('quai', quai, 1.5, dt); vers('hyp', on(k === 'hyper'), 1, dt); vers('tun', on(k === 'saut'), 1.4, dt); vers('fro', on(k === 'fronde'), .7, dt); vers('ano', on(k === 'anomalie'), .8, dt); vers('app', on(k === 'approche'), .5, dt); vers('dos', on(k === 'pirates'), .9, dt); vers('dist', vol ? f.dist || 0 : 0, .9, dt); vers('ch', f.chaud || 0, 2, dt);
    vers('bou', vol && f.z && (k === 'asteroides' || (k === 'pirates' && f.sprint)) ? 1 : k === 'nebuleuse' ? .35 : 0, 4, dt);
    A.orb += A.v * dt * 26; uE.uD.value = A.orb; uE.uL.value = .25 + A.v * A.v * (calme ? .5 : 2.2); uE.uA.value = vol ? 1 - A.quai * .8 : .35;
    voute.rotation.y += dt * (vol ? .0015 : .004); voute.material.uniforms.k.value = 1 - A.tun * .75;

    // vaisseau
    nef.visible = f.vue !== 'carte';
    const sl = calme ? .3 : 1; const bx = vol ? Math.sin(T * .5) * .25 + A.ast * Math.sin(T * 1.05) * 1.9 * sl + A.pir * Math.sin(T * 1.3) * 1.3 * sl : 0, by = vol ? Math.sin(T * .73) * .15 + A.ast * Math.cos(T * .8) * .9 * sl : 0;
    const dx = bx - nef.position.x; nef.position.x += dx * Math.min(1, dt * 3); nef.position.y += (by - nef.position.y) * Math.min(1, dt * 3); nef.position.z = 0;
    nef.rotation.z += ((vol ? -dx * .5 + A.fro * .75 : 0) - nef.rotation.z) * Math.min(1, dt * 3); nef.rotation.x = vol ? .02 * Math.sin(T) : 0;
    const vib = calme ? 0 : (A.bou * .05 + A.hyp * q01 * .025 + (w > 1 && vol ? .015 : 0)); nef.position.x += (Math.random() - .5) * vib; nef.position.y += (Math.random() - .5) * vib;
    if (ship) { const eclat = 2.2 / (1.2 + Math.sqrt(ship.userData.flammes.length / 2)); for (const m of ship.userData.flammes as (THREE.Mesh<THREE.ConeGeometry, THREE.ShaderMaterial> | THREE.Sprite)[]) { const pw = vol && !f.marche ? .12 : w, kk = m.userData.k; if (m instanceof THREE.Sprite) { m.scale.setScalar(kk * (.7 + pw * 1.7 + (calme ? 0 : Math.random() * .12))); m.material.opacity = (.25 + .6 * Math.min(1, pw)) * eclat; } else { m.scale.set(1, .4 + pw * 2.9 * kk + A.tun * 2, 1); m.material.uniforms.uP.value = pw * eclat; m.material.uniforms.uT.value = T; const c = m.material.uniforms.uC.value; const h = clamp((pw - .8) * 2.5, 0, 1) + A.tun; c.setRGB(lerp(1, .25, Math.min(1, h)), lerp(.36, .85, Math.min(1, h)), lerp(.14, .9, Math.min(1, h))); } } if (ship.userData.parabole) ship.userData.parabole.rotation.y = Math.sin(T * .4) * 1.2; }
    uB.uA.value = A.bou * (.7 + .3 * Math.sin(T * 22)); uB.uT.value = T; if (f.z) uB.uC.value.setRGB(1, .42, .25); else uB.uC.value.setRGB(.35, .9, .8);

    // astéroïdes
    roches.forEach(m => { m.visible = A.ast > .02; }); if (A.ast > .02) { gA += A.v * dt * 17; for (const a of ast) { const z = -215 + (a.z + gA) % 240; O.position.set(a.x, a.y, z); O.rotation.set(a.r[0] + T * a.v, a.r[1] + T * a.v * .6, 0); O.scale.setScalar(a.s * A.ast * clamp((z + 215) / 40, 0, 1)); O.updateMatrix(); a.m.setMatrixAt(a.i, O.matrix); } roches.forEach(m => { m.instanceMatrix.needsUpdate = true; }); }
    // pirates : la caméra se retourne, ils sont derrière (z positif)
    gP.visible = A.pir > .03; if (gP.visible) { const d = 9 + A.dist * 34 + (1 - A.pir) * 60; for (const p of pir) { p.g.scale.setScalar(1.5); p.g.position.set(p.c * (9 + A.dist * 6) + Math.sin(T * .9 + p.i * 2) * 1.1, 1 + Math.cos(T * .7 + p.i) * .9 - (p.c ? 1.5 : -5), d + Math.abs(p.c) * 3 + Math.sin(T + p.i) * 1.4); p.g.rotation.z = Math.cos(T * .9 + p.i * 2) * .35; } for (const t of tirs) { t.z -= dt * 48; if (t.z < -3) { const p = pir[Math.floor(Math.random() * 3)].g.position; t.z = p.z; t.x = p.x; t.y = p.y; t.dx = (Math.random() - .5) * 7; t.dy = (Math.random() - .5) * 3 + 1; t.d = p.z; } const q = clamp(1 - t.z / (t.d || 20), 0, 2); t.m.position.set(lerp(t.x, t.dx || 0, q), lerp(t.y, t.dy || 2, q), t.z); t.m.visible = A.pir > .6; } }
    // nébuleuse
    gN.visible = A.neb > .02; if (gN.visible) { const te = SECTEURS[Math.max(0, secteur)].teinte; brume.forEach(b => { b.z = (b.z + A.v * dt * 9) % 160; const z = -145 + b.z; b.m.position.z = z; b.m.material.opacity = A.neb * .34 * clamp((z + 145) / 40, 0, 1) * clamp((3 - z) / 16, 0, 1); if (b.s !== secteur) { b.s = secteur; b.m.material.color.setStyle([te[1], te[2], '#59b8ab'][b.c]); } }); }
    // quai
    gQ.visible = A.quai > .02 || (vol && k === 'croisiere' && A.sec < 6 && !!f.depart); A.sec = quai ? 0 : A.sec + dt; gQ.position.z = quai ? 0 : A.sec * A.sec * 9; if (gQ.visible) { const n = A.ch * 7 * 8; lampes.forEach((b, i) => b.material.color.set(i < n ? (i % 8 === 0 || i > n - 2 ? '#ffd2a0' : '#ff6a3d') : '#1b2c2b')); }
    // charge d'hyperespace et tunnel
    gH.visible = A.hyp > .02; if (gH.visible) { const q = f.k === 'hyper' ? q01 : 1; gH.position.set(nef.position.x, nef.position.y, -.4); gH.rotation.z += dt * (.3 + q * 4); gH.scale.setScalar(1.35 - .3 * q); arcs.forEach((a, i) => { a.material.opacity = A.hyp * (i / 24 < q ? 1 : .13); a.material.color.set(i / 24 < q ? '#8ff0de' : '#4d7a76'); }); }
    tunnel.visible = A.tun > .02; uT.t.value = T; uT.a.value = A.tun * (calme ? .5 : 1);
    // fronde
    astre.visible = A.fro > .02; if (astre.visible) { const q = f.k === 'fronde' ? q01 : 1; const a = lerp(-.75, .5, q); astre.position.set(-30 - 6 * Math.cos(a), -12, -52 + q * 34 + (1 - A.fro) * -160); astre.scale.setScalar(24); astre.userData.s.rotation.y = T * .02; }
    ano.visible = A.ano > .02; if (ano.visible) { ano.position.set(8.5 * Math.min(1, cam.aspect), 1.2, -11 - (1 - A.ano) * 90); a1.rotation.y = T * .5; a2.forEach((m, i) => { m.rotation.set(T * (.3 + i * .13), T * (.2 + i * .1) + i, 0); }); am.emissiveIntensity = .5 + .4 * Math.sin(T * 3); }
    // planète de destination
    if (dest) {
      const s = dest.userData.s; s.rotation.y = T * .025; s.material.uniforms.uT.value = T; dest.visible = f.vue === 'arrivee' || (vol && A.pir < .3 && A.quai < .5);
      if (f.vue === 'arrivee') { const b = (W < H); dest.position.set(b ? 0 : -2.65 * cam.aspect, b ? 3.1 : .5, -6); dest.scale.setScalar(b ? 1 : Math.min(1.9, 1.15 * cam.aspect)); }
      else { const q = f.k === 'approche' ? q01 : 0, e = lerp(7 + 11 * (f.arr || 0), 70, Math.pow(q, 1.5)), l = Math.min(1, cam.aspect / 1.6); dest.position.set((88 - 10 * q) * l, 4 - 18 * q, -190); dest.scale.setScalar(e * Math.max(.6, l)); }
    }
    // caméra
    if (f.vue === 'hangar') { angle += (([3.75, 3.35, 2.6, 4.3, 5.2][f.focus ?? 0] + Math.sin(T * .25) * .22) - angle) * Math.min(1, dt * 2.5); const a = angle; wP.set(Math.sin(a) * 8.6, 2.9, Math.cos(a) * 8.6); wL.set(0, 0, 0); }
    else if (f.vue === 'arrivee') { const b = (W < H); nef.position.set(b ? -.35 : -1.35 * cam.aspect, b ? 1 : -1.15, -1.2); nef.rotation.set(0.1, -.5, -.12); wP.set(0, 0, 4); wL.set(0, 0, 0); }
    else if (vol) { const a = A.dos * Math.PI, r = 9.8 + A.v * .28; wP.set(Math.sin(a * .999) * r * .9 + nef.position.x * .5, 2.9 + Math.sin(a) * 2, Math.cos(a) * r); wL.set(nef.position.x * .5, lerp(.1, 1, A.dos), lerp(-7, 7, A.dos)); }
    else { wP.set(0, 0, 5); wL.set(0, 0, 0); }
    nef.scale.setScalar(f.vue === 'arrivee' ? .3 : 1);
    const saute = f.vue !== vuePrec; vuePrec = f.vue; const c = saute || f.vue !== 'vol' ? 1 : 1 - Math.exp(-5 * dt); pos.lerp(wP, c); look.lerp(wL, c);
    cam.position.copy(pos); cam.up.set(vol ? Math.sin(A.fro * .22) : 0, 1, 0); cam.lookAt(look);
    vers('fov', vol ? 52 + (calme ? 0 : Math.min(16, A.v * 4) + A.tun * 14) : 50, 2, dt); cam.fov = A.fov * (cam.aspect < 1 ? 1.35 : 1);
    // recentre l'action au-dessus du tableau de bord
    const dec = (f.bas ?? 0) - (f.haut ?? 0), g = f.droite ?? 0; if (dec || g) cam.setViewOffset(W, H, g / 2, dec / 2, W, H); else cam.clearViewOffset(); cam.updateProjectionMatrix();
    voute.position.copy(cam.position); R.setClearColor('#04100f', 1); R.render(S, cam);
  }
  function fermer() { liberer(S); cielRT.dispose(); vRT.dispose(); cielM.dispose(); _halo = _fumee = undefined; R.dispose(); R.forceContextLoss(); }
  return { image, ciel, vaisseau, destination, vignette, fermer };
}
