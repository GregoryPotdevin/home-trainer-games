import * as THREE from 'three';
import type { Lumiere } from './matiere';

/** Flocons qui s'étirent en traînées avec la vitesse. Tout se passe dans la carte graphique. */
export class Flocons {
  readonly mesh: THREE.Mesh;
  private u;
  private g = new THREE.InstancedBufferGeometry();
  private max: number;

  constructor(max: number) {
    this.max = max;
    this.g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    this.g.setIndex([0, 1, 2, 1, 3, 2]);
    const b = Float32Array.from({ length: max * 4 }, Math.random);
    this.g.setAttribute('graine', new THREE.InstancedBufferAttribute(b, 4));
    this.u = {
      uCentre: { value: new THREE.Vector3() }, uAvant: { value: new THREE.Vector3() }, uDerive: { value: new THREE.Vector3() },
      uVit: { value: new THREE.Vector3() }, uEcran: { value: new THREE.Vector2(1, 1) }, uCoul: { value: new THREE.Color() }, uAlpha: { value: 1 },
      uLong: { value: 0.03 },
    };
    this.mesh = new THREE.Mesh(
      this.g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec4 graine;
          uniform vec3 uCentre, uAvant, uDerive, uVit; uniform vec2 uEcran; uniform float uLong;
          varying vec2 vQ; varying float vA;
          const vec3 B = vec3(30.0, 16.0, 46.0);
          void main() {
            vec3 c = uCentre + uAvant * 17.0;
            vec3 p = mod(graine.xyz * B + uDerive * (0.7 + 0.6 * graine.w) - c, B) - B * 0.5 + c;
            vec3 q = p + uVit * uLong * (0.6 + 0.8 * graine.w);
            vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.0);
            vec4 b = projectionMatrix * viewMatrix * vec4(q, 1.0);
            float d = a.w;
            if (a.w < 0.7 || b.w < 0.4) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vec2 A = a.xy / a.w * uEcran, C = b.xy / b.w * uEcran;
            vec2 e = C - A;
            float l = length(e);
            float r = clamp((0.6 + graine.w) * 16.0 / d, 0.9, 7.0) * uEcran.y / 420.0;
            vec2 dir = l > 0.01 ? e / l : vec2(0.0, 1.0);
            vec2 n = vec2(-dir.y, dir.x);
            vec2 s = (position.y < 0.5 ? A - dir * r : C + dir * r) + n * position.x * r;
            gl_Position = vec4(s / uEcran * a.w, a.z, a.w);
            vQ = vec2(position.x, position.y);
            vA = smoothstep(0.7, 2.5, d) * smoothstep(38.0, 20.0, d) / (1.0 + l / (r * 9.0));
            vA = max(vA, 0.10 * smoothstep(0.7, 2.5, d) * smoothstep(38.0, 20.0, d));
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uCoul; uniform float uAlpha; varying vec2 vQ; varying float vA;
          void main() {
            float a = (1.0 - vQ.x * vQ.x) * smoothstep(0.0, 0.25, vQ.y + 0.12) * smoothstep(1.1, 0.5, vQ.y);
            gl_FragColor = vec4(uCoul, a * vA * uAlpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
  }

  regler(cam: THREE.Camera, vit: THREE.Vector3, derive: THREE.Vector3, coul: THREE.Color, alpha: number, part: number, l: number, h: number): void {
    this.u.uCentre.value.copy(cam.position);
    cam.getWorldDirection(this.u.uAvant.value);
    this.u.uVit.value.copy(vit);
    this.u.uDerive.value.copy(derive);
    this.u.uCoul.value.copy(coul);
    this.u.uAlpha.value = alpha;
    this.u.uEcran.value.set(l / 2, h / 2);
    this.g.instanceCount = Math.floor(this.max * part);
  }
}

interface Grain {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  vie: number;
  duree: number;
  taille: number;
  grossit: number;
  alpha: number;
}

/** Bouffées de poudreuse, fumées, avalanche. */
export class Bouffees {
  readonly points: THREE.Points;
  private grains: Grain[];
  private i = 0;
  private pos: THREE.BufferAttribute;
  private att: THREE.BufferAttribute;
  readonly u;

  constructor(lum: Lumiere, max: number) {
    this.grains = Array.from({ length: max }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, vie: 1, duree: 0, taille: 0, grossit: 0, alpha: 0 }));
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.att = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('att', this.att);
    this.u = { uClair: { value: new THREE.Color(1, 1, 1) }, uOmbre: { value: new THREE.Color(0.6, 0.7, 0.9) }, uEchelle: { value: 600 }, uBruit: lum.uBruit };
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec3 att; uniform float uEchelle; varying float vA; varying float vS; varying float vG;
          void main() {
            vG = smoothstep(4.0, 7.0, att.x);
            vec4 p = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * p;
            float t = att.x * uEchelle / max(0.5, -p.z);
            gl_PointSize = clamp(t, 0.0, 700.0);
            // La poudreuse s'efface devant la caméra ; le nuage d'avalanche, lui, nous frôle
            vA = att.y * (att.x > 4.0 ? smoothstep(0.8, 4.0, -p.z) : smoothstep(2.0, 5.5, -p.z));
            vS = att.z;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uClair, uOmbre; uniform sampler2D uBruit; varying float vA; varying float vS; varying float vG;
          void main() {
            vec2 q = gl_PointCoord - 0.5;
            float r = length(q) * 2.0;
            if (r > 1.0 || vA < 0.004) discard;
            float n = texture2D(uBruit, gl_PointCoord * 0.23 + vS).r;
            float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9) * vA;
            vec3 c = mix(uOmbre, uClair, clamp(0.62 - q.y * 1.1 + (n - 0.5) * 0.7, 0.0, 1.0));
            // Le grand nuage est modelé plus fort, sinon il se perd dans la neige
            float volume = smoothstep(-0.42, 0.34, q.y + (0.5 - n) * 0.9);
            c = mix(c, mix(uClair * 1.05, uOmbre * vec3(0.62, 0.70, 0.84), volume), vG);
            gl_FragColor = vec4(c, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
  }

  jeter(x: number, y: number, z: number, vx: number, vy: number, vz: number, duree: number, taille: number, grossit: number, alpha: number): void {
    const g = this.grains[this.i];
    this.i = (this.i + 1) % this.grains.length;
    Object.assign(g, { x, y, z, vx, vy, vz, vie: 0, duree, taille, grossit, alpha });
  }

  animer(dt: number, sol: (x: number, z: number) => number): void {
    const p = this.pos.array as Float32Array;
    const a = this.att.array as Float32Array;
    for (let i = 0; i < this.grains.length; i++) {
      const g = this.grains[i];
      if (g.vie >= 1 || !g.duree) {
        a[i * 3 + 1] = 0;
        continue;
      }
      g.vie += dt / g.duree;
      const f = Math.exp(-dt * 1.7);
      g.vx *= f;
      g.vz *= f;
      g.vy = g.vy * f - 3.2 * dt * (g.grossit > 6 ? 0.1 : 1);
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      if (i % 4 === 0 && g.vy < 0) g.y = Math.max(g.y, sol(g.x, g.z) + 0.05);
      p[i * 3] = g.x;
      p[i * 3 + 1] = g.y;
      p[i * 3 + 2] = g.z;
      a[i * 3] = g.taille + g.grossit * Math.sqrt(g.vie);
      a[i * 3 + 1] = g.alpha * Math.min(1, g.vie * 14) * (1 - g.vie) ** 1.4;
      a[i * 3 + 2] = i * 0.137;
    }
    this.pos.needsUpdate = this.att.needsUpdate = true;
  }

  vider(): void {
    for (const g of this.grains) g.vie = 1;
  }
}

/** Les deux sillons laissés dans la neige. */
export class Traces {
  readonly mesh: THREE.Mesh;
  private n = 190;
  private pos: THREE.BufferAttribute;
  private att: THREE.BufferAttribute;
  private pts: { x: number; z: number; nx: number; nz: number; a: number }[] = [];
  readonly coul = { value: new THREE.Color('#5f7fb8') };

  constructor() {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(this.n * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.att = new THREE.BufferAttribute(new Float32Array(this.n * 4), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('force', this.att);
    const idx: number[] = [];
    for (let i = 0; i < this.n - 1; i++)
      for (const o of [0, 2]) {
        const a = i * 4 + o;
        idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
      }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uCoul: this.coul },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
        vertexShader: 'attribute float force; varying float vF; void main(){ vF = force; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 uCoul; varying float vF; void main(){ gl_FragColor = vec4(uCoul, vF);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  vider(): void {
    this.pts = [];
    this.mesh.geometry.setDrawRange(0, 0);
  }

  poser(x: number, z: number, nx: number, nz: number, a: number, sol: (x: number, z: number) => number): void {
    const d = this.pts[0];
    if (d && (d.x - x) ** 2 + (d.z - z) ** 2 < 0.8) return;
    this.pts.unshift({ x, z, nx, nz, a });
    if (this.pts.length > this.n) this.pts.pop();
    this.pts.forEach((p, i) => {
      const f = p.a * (1 - i / this.n) * 0.6;
      const bord = (k: number, o: number) => {
        const px = p.x + p.nx * k;
        const pz = p.z + p.nz * k;
        this.pos.setXYZ(i * 4 + o, px, sol(px, pz) + 0.05, pz);
        this.att.setX(i * 4 + o, f);
      };
      bord(-0.19, 0);
      bord(-0.1, 1);
      bord(0.1, 2);
      bord(0.19, 3);
    });
    this.pos.needsUpdate = this.att.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, Math.max(0, this.pts.length - 1) * 12);
  }
}
