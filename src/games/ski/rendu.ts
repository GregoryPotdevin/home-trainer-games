import * as THREE from 'three';
import { Vie } from './balisage';
import { creerCiel, type Ciel } from './ciel';
import { creerLumiere, matiereObjets, type Lumiere } from './matiere';
import { creerMontagne, type Montagne } from './montagne';
import { Bouffees, Flocons, Traces } from './neige';
import { silhouette, Skieur, TENUE_COURSE, TENUES_RIVAUX } from './personnages';
import { borne, Sol } from './relief';
import { creerRemontees, type Remontees } from './remontees';
import { creerVillage, type Village } from './village';

/** Paliers de qualité. `mpx` : millions de pixels dessinés. */
const NIVEAUX = [
  { mpx: 0.28, ombre: 0, arbres: 0.45, neige: 0.4 },
  { mpx: 0.5, ombre: 1024, arbres: 0.7, neige: 0.7 },
  { mpx: 1.0, ombre: 1024, arbres: 0.85, neige: 1 },
  { mpx: 2.4, ombre: 2048, arbres: 1, neige: 1 },
];
export const NIVEAU_MAX = NIVEAUX.length - 1;

export interface Rendu {
  camera: THREE.PerspectiveCamera;
  lumiere: Lumiere;
  ciel: Ciel;
  montagne: Montagne;
  village: Village;
  lignes: Remontees;
  vie: Vie;
  /** Notre skieur, dans sa tenue du moment. */
  skieur: Skieur;
  habiller: (course: boolean) => void;
  rivaux: Skieur[];
  fantome: THREE.Mesh;
  flocons: Flocons;
  poudre: Bouffees;
  traces: Traces;
  soleilSur: (foyer: THREE.Vector3, rayon: number) => void;
  dessiner: (ms: number, mesurer: boolean) => void;
  taille: () => { l: number; h: number };
  dispose: () => void;
}

/** Rendu filmique, un peu plus contrasté et coloré. La fonction « Custom » de three est vide : aucun autre jeu ne s'en sert. */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = ACESFilmicToneMapping( color );
    c = max( vec3( 0.0 ), mix( vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), c, 1.14 ) );
    return clamp( mix( c, c * c * ( 3.0 - 2.0 * c ), 0.3 ), 0.0, 1.0 );
  }`,
);

export async function creerRendu(hote: HTMLElement, sol: Sol, force: number | null, avance: (p: number) => void, annule: () => boolean): Promise<Rendu | null> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.className = 'sk-toile';
  hote.prepend(renderer.domElement);
  const souffler = () => new Promise<void>((ok) => setTimeout(ok, 0));
  const jeter = () => {
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };

  // Le relief se calcule par petits bouts : la page reste vivante
  for (let p = 0; p < 1; ) {
    const t = performance.now();
    while (p < 1 && performance.now() - t < 24) p = sol.calculer(6);
    avance(p * 0.7);
    await souffler();
    if (annule()) return jeter(), null;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.35, 17000);
  const lumiere = creerLumiere();
  const mat = matiereObjets(lumiere);
  const ciel = creerCiel(lumiere);
  const montagne = creerMontagne(lumiere, sol);
  avance(0.85);
  await souffler();
  if (annule()) return jeter(), null;
  const village = creerVillage(lumiere, sol, mat);
  const lignes = creerRemontees(sol, mat);
  const vie = new Vie(sol, mat, lumiere);
  const loisir = new Skieur(mat);
  const coureur = new Skieur(mat, TENUE_COURSE);
  coureur.racine.visible = coureur.etoffe.visible = false;
  const rivaux = TENUES_RIVAUX.map((t) => new Skieur(mat, t));
  const fantome = new THREE.Mesh(silhouette('skieur'), new THREE.MeshBasicMaterial({ color: '#12a8ff', transparent: true, opacity: 0.7, depthWrite: false }));
  fantome.visible = false;
  const flocons = new Flocons(620);
  const poudre = new Bouffees(lumiere, 620);
  const traces = new Traces();
  scene.add(ciel.groupe, montagne.groupe, village.groupe, lignes.groupe, vie.groupe, loisir.racine, loisir.etoffe, coureur.racine, coureur.etoffe, ...rivaux.map((r) => r.racine), fantome, flocons.mesh, poudre.points, traces.mesh);

  const s = ciel.soleil;
  s.castShadow = true;
  s.shadow.bias = -0.0006;
  s.shadow.normalBias = 0.12;

  const taille = () => ({ l: Math.max(1, hote.clientWidth), h: Math.max(1, hote.clientHeight) });
  const tactile = matchMedia('(pointer: coarse)').matches;
  let niveau = force ?? (tactile ? 1 : 2);
  let plafond = NIVEAU_MAX;
  let budget = 1;
  let mesures: number[] = [];
  let stable = 0;

  const appliquer = () => {
    const q = NIVEAUX[niveau];
    const { l, h } = taille();
    renderer.setPixelRatio(Math.max(0.4, Math.min(devicePixelRatio || 1, Math.sqrt((q.mpx * budget * 1e6) / (l * h)))));
    renderer.setSize(l, h, false);
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
    const ombre = q.ombre > 0;
    if (s.castShadow !== ombre) s.castShadow = ombre;
    if (ombre && s.shadow.mapSize.x !== q.ombre) {
      s.shadow.mapSize.set(q.ombre, q.ombre);
      s.shadow.map?.dispose();
      s.shadow.map = null;
    }
  };
  appliquer();
  const ro = new ResizeObserver(appliquer);
  ro.observe(hote);

  const adapter = (ms: number) => {
    if (force !== null || document.hidden || ms > 400) return;
    mesures.push(ms);
    if (mesures.length < 70) return;
    const m = mesures.sort((a, b) => a - b)[38];
    mesures = [];
    if (m > 25) {
      stable = 0;
      if (niveau > 0) plafond = --niveau;
      else if (budget > 0.45) budget *= 0.75;
      else return;
      appliquer();
    } else if (m < 18.5 && ++stable > 14 && niveau < plafond) {
      stable = 0;
      niveau++;
      appliquer();
    }
  };

  const dir = new THREE.Vector3();
  const rendu: Rendu = {
    skieur: loisir,
    habiller: (course) => {
      rendu.skieur = course ? coureur : loisir;
      loisir.racine.visible = !course;
      coureur.racine.visible = course;
      loisir.etoffe.visible = coureur.etoffe.visible = false;
    },
    rivaux, fantome, camera, lumiere, ciel, montagne, village, lignes, vie, flocons, poudre, traces, taille,
    soleilSur: (foyer, rayon) => {
      const c = s.shadow.camera;
      if (c.right !== rayon) {
        c.left = c.bottom = -rayon;
        c.right = c.top = rayon;
        c.near = 10;
        c.far = 700;
        c.updateProjectionMatrix();
      }
      // Pas d'un texel : les ombres ne fourmillent pas
      const pas = (rayon * 2) / Math.max(1, s.shadow.mapSize.x) * 4;
      dir.copy(s.position).normalize();
      s.target.position.set(Math.round(foyer.x / pas) * pas, Math.round(foyer.y / pas) * pas, Math.round(foyer.z / pas) * pas);
      s.position.copy(s.target.position).addScaledVector(dir, 330);
    },
    dessiner: (ms, mesurer) => {
      const { l, h } = taille();
      const pr = renderer.getPixelRatio();
      const echelle = (h * pr) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      vie.matHalos.uniforms.uEchelle.value = echelle;
      village.groupe.traverse((o) => {
        const m = (o as THREE.Points).material as THREE.ShaderMaterial | undefined;
        if ((o as THREE.Points).isPoints && m?.uniforms.uEchelle) m.uniforms.uEchelle.value = echelle;
      });
      poudre.u.uEchelle.value = echelle;
      poudre.u.uClair.value.copy(lumiere.uNuage.value).multiplyScalar(1.02);
      poudre.u.uOmbre.value.copy(lumiere.uNuageOmbre.value).lerp(lumiere.uNuage.value, 0.35);
      if (lumiere.uTorche.value.w > 0.7) {
        poudre.u.uClair.value.lerp(new THREE.Color(0.95, 0.62, 0.42), 0.8);
        poudre.u.uOmbre.value.lerp(new THREE.Color(0.75, 0.46, 0.36), 0.8);
      }
      ciel.suivre(camera.position);
      montagne.detail(camera.position, NIVEAUX[niveau].arbres);
      renderer.render(scene, camera);
      if (mesurer) adapter(ms);
      hote.dataset.qualite = `${niveau} ${pr.toFixed(2)} ${borne(l, 0, 9999)}×${h} ${renderer.info.render.triangles} tri ${renderer.info.render.calls} appels`;
    },
    dispose: () => {
      ro.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mm = m.material as THREE.Material | undefined;
        mm?.dispose();
      });
      s.shadow.map?.dispose();
      lumiere.uBruit.value.dispose();
      jeter();
    },
  };
  return rendu;
}

