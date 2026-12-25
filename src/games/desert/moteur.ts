import type { Monde, Plantation } from './monde.ts';
import { ANIMAUX as ANIMAUX_BRUTS, M4 as M4_BRUT, Rendu } from './rendu.ts';

/** Contrat typé du moteur de rendu (rendu.ts). */
export type Vec3 = number[];

export interface Meteo {
  nuages: number;
  pluie: number;
  arc: number;
  brume: number;
}
export interface Reglage {
  ech: number;
  ombre: number;
  refl: number;
  herbe: number;
  cote: number;
  msaa: number;
  arbres: number;
}
export interface ImageOptions {
  cam: Vec3;
  cible: Vec3;
  fov: number;
  phase: number;
  meteo: Meteo;
  dt?: number;
  cad?: number;
  vent?: number;
  taille?: number;
  fleurs?: number;
  sol?: number;
  pompe?: number;
  noir?: number;
  loin?: number;
  partout?: boolean;
  rayonOmbre?: number;
  sansPoussiere?: boolean;
  net?: boolean;
  W?: number;
  H?: number;
}
export interface Bete {
  x: number;
  z: number;
}
export interface Animal {
  /** Échelle */
  e: number;
  /** Nombre d'individus au plus */
  n: number;
  vol?: number;
  h?: number;
  eau?: number;
}
export interface Moteur {
  gl: WebGL2RenderingContext;
  w: Monde;
  /** Région chargée */
  n: number;
  g: number[];
  q: Reglage;
  t: number;
  tri: number;
  eau: number;
  onde: number[];
  soleil?: Vec3;
  I: { m: string; x: number; y: number; z: number; th: number; sc: number }[];
  dyn: Record<string, { g: { hanche: number }; b: Bete[] }>;
  charger(region: number, plan?: Plantation[][]): void;
  semer(plan: Plantation[][]): void;
  setG(g: number[]): void;
  majVie(force: boolean): void;
  niveau(): number;
  meute(especes: string[], vie: number): void;
  vivre(dt: number, t: number, foyer: number[]): void;
  ht(x: number, z: number): number;
  vieEn(x: number, z: number): number;
  image(o: ImageOptions): void;
  vignette(id: string, connu: boolean): HTMLCanvasElement;
}

export const creerMoteur = (cv: HTMLCanvasElement) => new Rendu(cv) as unknown as Moteur;
export const ANIMAUX = ANIMAUX_BRUTS as unknown as Record<string, Animal>;
export const M4 = M4_BRUT as unknown as {
  mul(a: ArrayLike<number>, b: ArrayLike<number>): number[];
  persp(fov: number, aspect: number, n: number, f: number): number[];
  look(cam: Vec3, cible: Vec3): number[];
};
