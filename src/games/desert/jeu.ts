import type { GameBridge, MountedGame } from '../../core/types';
import { Camera, FOV, vueFixe, type Vue } from './camera.ts';
import './desert.css';
import { GABARIT } from './gabarit.ts';
import {
  acheter,
  cible,
  clamp,
  ESSENCES,
  FAUNE,
  finSeance,
  growth,
  growthOf,
  lerp,
  lieuxOuverts,
  meteo,
  migrate,
  newSession,
  newState,
  noterPlan,
  pctDesert,
  phaseJour,
  prochaine,
  regionDef,
  REGLAGES,
  rosee,
  smooth,
  stade,
  STADES,
  step,
  UPS,
  voyager,
  world,
  type Amelioration,
  type Cliche,
  type Essence,
  type Etat,
  type Evenement,
  type Qualite,
  type Seance,
} from './monde.ts';
import { creerMoteur, M4, type Moteur, type Reglage, type Vec3 } from './moteur.ts';
import { itineraire, passageA, penteA, PENTES, TEXTES, type Passage } from './relief.ts';
import { Resistance } from './resistance.ts';
import { ecrireEtat, lireEtat, oublierSeance, seanceEnAttente, stockageRefuse, type Terrain } from './sauvegarde.ts';
import { Son } from './son.ts';

/** Paliers de qualité. `mpx` : budget de pixels rendus ; le reste règle la densité de la scène. */
const NIVEAUX: (Omit<Reglage, 'ech'> & { mpx: number })[] = [
  { mpx: 0.32, ombre: 1024, refl: 0, herbe: 11000, cote: 46, msaa: 0, arbres: 0.55 },
  { mpx: 0.62, ombre: 1024, refl: 0.33, herbe: 22000, cote: 58, msaa: 2, arbres: 0.75 },
  { mpx: 1.15, ombre: 2048, refl: 0.5, herbe: 42000, cote: 74, msaa: 4, arbres: 1 },
  { mpx: 2.6, ombre: 2048, refl: 0.5, herbe: 60000, cote: 80, msaa: 4, arbres: 1.15 },
];
const AMPLEURS = [0, 1, 1.4];
/** Vitesse de la noria quand on pédale à 100 % de sa FTP */
const TOURS_A_FTP = 130;
const REPRISE_MAX = 3 * 36e5;

const FLORE: [string, string, number, string][] = [
  ['palmier', 'Palmier dattier', 0, 'Il offre la première ombre.'],
  ['roseau', 'Roseaux', 0, 'Ils tiennent les berges.'],
  ['tamaris', 'Tamaris', 0, 'Il supporte même le sel.'],
  ['laurier', 'Laurier-rose', 0, 'Il suit les oueds.'],
  ['aloes', 'Aloès', 0, 'Ses fleurs nourrissent les oiseaux.'],
  ['acacia', 'Acacia parasol', 1, 'Ses racines vont chercher l’eau très bas.'],
  ['olivier', 'Olivier', 3, 'Il traverse les siècles.'],
  ['rond', 'Figuier', 4, 'Les oiseaux sèment ses graines.'],
  ['cypres', 'Cyprès', 4, 'Il coupe le vent.'],
  ['cedre', 'Cèdre', 5, 'Il garde la neige des montagnes.'],
  ['jacaranda', 'Jacaranda', 6, 'Il fleurit mauve avant ses feuilles.'],
];

const ech = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nb = (v: number, d = 0) =>
  v.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
const horloge = (s: number) => {
  s = Math.floor(s);
  const h = (s / 3600) | 0;
  const m = ((s / 60) | 0) % 60;
  const x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
};
const dureeTexte = (s: number) => {
  if (s < 60) return `${s | 0} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${(m / 60) | 0} h ${String(m % 60).padStart(2, '0')}`;
};

type Ecran = 'accueil' | 'seance' | 'rejeu' | 'bilan';
type Panneau = 'jardin' | 'carnet' | 'reglages';
interface PointDeVue {
  f: Vec3;
  d: number;
  h: number;
  r: number;
  b: number;
}

export function monterDesert(container: HTMLElement, bridge: GameBridge): MountedGame {
  const racine = document.createElement('div');
  racine.className = 'dz';
  racine.innerHTML = GABARIT;
  container.append(racine);
  const fin = new AbortController();
  const signal = fin.signal;
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => racine.querySelector<T>(`#dz-${id}`)!;
  const tous = (p: ParentNode, sel: string) => [...p.querySelectorAll<HTMLElement>(sel)];
  const cv = $<HTMLCanvasElement>('jeu');

  let R: Moteur;
  try {
    R = creerMoteur(cv);
  } catch (e) {
    console.error(e);
    $('charge').innerHTML =
      '<p>Ce jeu a besoin de WebGL 2 pour dessiner le désert. Mets à jour Chrome, ou active l’accélération matérielle dans ses réglages.</p>';
    return {
      dispose: () => racine.remove(),
    };
  }

  const son = new Son();
  const resistance = new Resistance(bridge);
  const taille = () => ({ w: racine.clientWidth || 1, h: racine.clientHeight || 1 });
  const cam = new Camera(R, taille);

  let terrain: Terrain = bridge.getTelemetry().source === 'bluetooth' ? 'reel' : 'sim';
  let st: Etat = lireEtat(terrain);
  let se: Seance | null = null;
  let route: Passage[] = [];
  let passage: Passage | null = null;
  let ecran: Ecran = 'accueil';
  let W = 0;
  let watts = 0;
  let noir = 1;
  let ouvert: Panneau | '' = '';
  let lieuChoisi = 0;
  let mort = false;

  const sauver = () => ecrireEtat(terrain, st, se);

  /* ---------- Qualité : on part prudemment sur téléphone, puis on s'adapte aux images mesurées ---------- */
  const tactile = matchMedia('(pointer: coarse)').matches;
  let niveau = 2;
  let niveauMax = 3;
  let essai = 0;
  let budget = 1;
  let mesures: number[] = [];

  function qualite(n: number) {
    niveau = clamp(n, 0, 3);
    const { mpx, ...q } = NIVEAUX[niveau];
    const { w, h } = taille();
    const ech = Math.min(devicePixelRatio || 1, Math.sqrt((mpx * budget * 1e6) / (w * h)));
    R.q = { ...q, ech: Math.max(0.35, ech) };
  }
  function appliquerQualite() {
    const q = st.opts.qualite;
    niveauMax = 3;
    budget = 1;
    qualite(q === 'auto' ? (tactile ? 1 : 2) : { basse: 0, moyenne: 1, haute: 3 }[q]);
  }
  function mesurer(ms: number, dt: number) {
    if (st.opts.qualite !== 'auto' || document.hidden || ecran === 'bilan') return;
    mesures.push(ms);
    essai += dt;
    if (mesures.length < 70) return;
    mesures.sort((a, b) => a - b);
    const m = mesures[35];
    mesures = [];
    if (m > (st.opts.eco ? 40 : 27)) {
      // trop lent : on descend, et on ne remontera pas au-dessus
      if (niveau > 0) {
        niveauMax = niveau - 1;
        qualite(niveau - 1);
      } else if (R.q.ech > 0.36) {
        budget *= 0.7;
        qualite(0);
      }
      essai = 0;
    } else if (m < 18 && essai > 20 && niveau < niveauMax && (!tactile || niveau < 2)) {
      essai = 0;
      qualite(niveau + 1);
    }
  }

  /* ---------- Scène ---------- */
  let presents = '';
  function chargerRegion() {
    R.charger(st.region, st.regions[st.region].plan);
    R.setG(growth(st));
    R.majVie(true);
    R.eau = R.niveau();
    presents = '';
    faune();
    cam.plan(true);
  }
  function faune() {
    const v = world(st.region).stats(R.g).vie;
    const l = FAUNE.filter((f) => st.especes[f.id] && (v >= Math.min(f.vie * 0.5, 0.45) || v > 0.5)).map(
      (f) => f.id,
    );
    const k = `${l.join()}|${Math.round(v * 6)}`;
    if (k !== presents) {
      presents = k;
      R.meute(l, v);
    }
  }
  const habillage = () => ({
    fov: FOV,
    vent: Math.max(se?.brise || 0.1, passage?.type === 'vent' ? 0.9 : 0),
    taille: 1 + st.ups.sol * 0.07,
    fleurs: st.ups.graines >= 2 ? 1 : st.ups.graines ? 0.45 : 0.2,
    sol: st.ups.sol,
    pompe: st.ups.pompe,
  });
  const loinDe = (g: number[], r: number) => smooth(0.45, 1, world(r).stats(g).vie);

  /* ---------- Messages : un à la fois, jamais pressés ---------- */
  interface Message {
    txt: string;
    sous: string;
    fort: boolean;
    duree: number;
  }
  let file: Message[] = [];
  let tMsg = 0;
  function dire(txt: string, sous = '', fort = false, duree = 7) {
    if (fort) file = file.filter((m) => m.fort).slice(-2);
    else if (file.length > 1) return;
    file.push({ txt, sous, fort, duree });
  }
  function majMessage(dt: number) {
    tMsg -= dt;
    const e = $('message');
    if (tMsg <= 1.3) e.classList.remove('on');
    if (tMsg > 0 || !file.length || ouvert) return;
    const m = file.shift()!;
    e.textContent = m.txt;
    if (m.sous) {
      const s = document.createElement('small');
      s.textContent = m.sous;
      e.append(s);
    }
    e.classList.add('on');
    tMsg = m.duree + 1.3;
  }

  /* ---------- Évènements du cœur ---------- */
  function evenement(e: Evenement) {
    switch (e.k) {
      case 'depart':
        $('pause').classList.remove('on');
        dire('L’aube se lève. L’eau est encore loin.', 'La pédale reste légère, elle se raffermira doucement.', true);
        break;
      case 'reprise':
        $('pause').classList.remove('on');
        dire('L’eau coule de nouveau.');
        break;
      case 'pause':
        majPause();
        $('pause').classList.add('on');
        break;
      case 'fin':
        finir();
        return;
      case 'vague': {
        const z = R.w.def.zones[e.zone];
        R.onde = [z.x, z.z, 0, 1];
        son.carillon();
        if (e.espece) {
          const f = FAUNE.find((x) => x.id === e.espece)!;
          dire(f.nom, f.txt, true, 9);
          faune();
          if (R.dyn[f.id] && !cam.haut) cam.plan(false, 'animal', f.id);
        } else if (e.stade) {
          dire(e.txt, '', true, 8);
          if (!cam.haut) cam.plan(false, 'lieu', e.zone);
        } else dire(e.txt, '', false, 5.5);
        break;
      }
      case 'up':
        son.carillon();
        dire(e.txt, 'Amélioration choisie pour toi', false, 6);
        R.semer(st.regions[st.region].plan);
        if (ouvert === 'jardin') jardin();
        break;
      case 'palier':
        son.carillon(true);
        dire(e.txt, `${e.min} minutes. ${e.graines} graines récoltées.`, true, 10);
        break;
      case 'region':
        son.carillon(true);
        dire(e.txt, 'Une nouvelle région t’attend, un peu plus loin.', true, 12);
        R.semer(st.regions[st.region].plan);
        if (!cam.haut) cam.plan(false, 'large', 0);
        break;
      case 'voyage':
        noir = 1;
        chargerRegion();
        dire(e.txt, regionDef(st.region).txt, true, 11);
        if (ouvert === 'jardin') jardin();
        break;
      default:
        dire(e.txt);
    }
    if (e.k !== 'brise' && e.k !== 'semis') sauver();
  }
  function majPause() {
    const parti = !!se?.parti;
    $('pause').querySelector('h2')!.textContent = parti ? 'Le vent retombe' : 'Tout est calme';
    $('pause').querySelector('p')!.textContent = parti
      ? 'Rien ne presse et rien ne fane. Pédale pour repartir.'
      : 'Donne un premier tour de pédale quand tu veux. La résistance est au minimum.';
    $('pfin').textContent = parti ? 'Terminer la séance' : 'Retour';
  }

  /* ---------- Le relief pilote la résistance ---------- */
  let pente: number = PENTES.depart;
  let tPente = 0;
  function piloter(dt: number) {
    tPente += dt;
    if (tPente < 0.5) return;
    tPente = 0;
    if (ecran !== 'seance' || !se || se.close) {
      passage = null;
      resistance.libre();
      return;
    }
    const dosage = bridge.getProfile().effortScale;
    if (se.soir >= 0) {
      if (se.soir > se.soirDuree - 60) return resistance.libre();
      pente += (PENTES.soir - pente) * 0.02;
      return resistance.pente(pente, dosage);
    }
    const p = passageA(route, se.t);
    if (p !== passage) {
      passage = p;
      const plat = st.opts.relief === 0 && p.type !== 'soir';
      if (se.parti && p.type !== 'aube' && !plat) {
        dire(TEXTES[p.type].nom, TEXTES[p.type].txt, true, 8);
        if (!cam.haut) {
          if (p.type === 'dune') cam.plan(false, 'crete');
          else if (p.type === 'nappe') cam.plan(false, 'eau', 0);
          else if (p.type === 'vent') cam.plan(false, 'large');
        }
      }
    }
    pente = penteA(route, se.t, AMPLEURS[st.opts.relief]);
    resistance.pente(pente, dosage);
  }
  function majRelief() {
    if (!se) return;
    const AV = 60;
    const L = 420;
    const y = (t: number) =>
      40 - clamp((penteA(route, Math.max(0, t), AMPLEURS[st.opts.relief]) + 3) / 7) * 34;
    const trace = (a: number, b: number) => {
      let d = '';
      for (let i = 0; i <= 40; i++) {
        const u = lerp(a, b, i / 40);
        d += `${i ? 'L' : 'M'}${(((u + AV) / (AV + L)) * 240).toFixed(1)} ${y(se!.t + u).toFixed(1)}`;
      }
      return d;
    };
    const svg = racine.querySelector('#dz-relief')!;
    svg.querySelector('.passe')!.setAttribute('d', trace(-AV, 0));
    svg.querySelector('.suite')!.setAttribute('d', trace(0, L));
    svg.querySelector('circle')!.setAttribute('cx', String((AV / (AV + L)) * 240));
    svg.querySelector('circle')!.setAttribute('cy', y(se.t).toFixed(1));
  }

  /* ---------- Déroulement ---------- */
  function partir(reprise = false) {
    son.demarrer();
    st.ftp = bridge.getProfile().ftp;
    const rosees = rosee(st);
    const o = seanceEnAttente(terrain);
    if (reprise && o) {
      se = { ...newSession(st, 0), ...o.se, pause: true, arret: 0, pui: [] };
    } else {
      if (o) finSeance(st, { ...newSession(st, 0), ...o.se });
      se = newSession(st, st.opts.duree);
      se.vie0 = pctDesert(st);
    }
    route = itineraire(se.route, se.duree);
    passage = null;
    ecran = 'seance';
    W = 0;
    R.setG(growth(st));
    $('accueil').classList.remove('on');
    setTimeout(() => ecran !== 'accueil' && ($('accueil').hidden = true), 900);
    $('hud').hidden = false;
    $('outils').hidden = false;
    majPause();
    majHud();
    majRelief();
    sauver();
    cam.plan(false, 'eau', 0);
    reveil();
    if (rosees) dire('Pendant ton absence, la rosée a nourri le sol.', 'Rien n’a fané.', true, 8);
  }
  function rentrer() {
    if (!se?.parti) return accueil();
    dialogue(
      'Rentrer ?',
      `<p class="dz-note">Tout ce qui a poussé reste en place.</p>
      <button class="dz-fort dz-gros" id="dz-d1">Rentrer doucement, 5 min</button>
      <button class="dz-gros" id="dz-d2">Terminer maintenant</button>
      <button class="dz-gros" id="dz-d3">Continuer à pédaler</button>`,
    );
    $('d1').onclick = () => {
      fermerDialogue();
      if (!se) return;
      Object.assign(se, { soir: 0, soirDe: phaseJour(se) % 1, soirA: 1, soirDuree: 300 });
      dire('Le soir tombe.', 'La pédale s’allège. Laisse les jambes tourner.', true, 9);
    };
    $('d2').onclick = () => {
      fermerDialogue();
      finir();
    };
    $('d3').onclick = fermerDialogue;
  }
  function dialogue(titre: string, html: string) {
    $('dcorps').innerHTML = `<h2>${titre}</h2>${html}`;
    $('dialogue').hidden = false;
    $('dcorps').querySelector('button')?.focus();
  }
  const fermerDialogue = () => {
    $('dialogue').hidden = true;
  };

  function finir() {
    if (!se || se.close) return;
    const s = se;
    finSeance(st, s);
    sauver();
    resistance.libre();
    file = [];
    tMsg = 0;
    $('message').classList.remove('on');
    $('pause').classList.remove('on');
    fermerDialogue();
    fermer();
    $('hud').hidden = true;
    $('outils').hidden = true;
    racine.classList.remove('repos');
    if (s.t < 30) return accueil();
    bridge.reportScore(Math.round(s.litres), {
      litres: Math.round(s.litres),
      minutes: Math.round(s.t / 60),
      kilojoules: Math.round(s.kj),
      desert: `${nb(pctDesert(st) * 100, 1)} %`,
    });
    lancerRejeu(s.snaps, () => bilan(s), 'Ce qui a poussé pendant cette séance');
  }

  /* ---------- Accéléré ---------- */
  let rejeu: {
    S: Cliche[];
    t: number;
    d: number;
    apres: () => void;
    vue: PointDeVue;
    vueR: PointDeVue;
    r: number;
    az: number;
  } | null = null;

  /** Point de vue fixe, là où la séance a le plus changé. */
  function pointDeVue(sn: Cliche[]): PointDeVue {
    const der = sn[sn.length - 1];
    const A = (sn.find((s) => s.r === der.r) || sn[0]).g;
    const B = der.g;
    const w = world(der.r);
    let b = 0;
    let bv = -1;
    for (let i = 0; i < 6; i++) {
      const v = (B[i] - A[i]) * (i ? 1 : 1.35) + (i ? 0 : 0.05);
      if (v > bv) {
        bv = v;
        b = i;
      }
    }
    const q = w.def.zones[b];
    const vaste = B.reduce((a, c, i) => a + c - A[i], 0) > 1.2;
    const { w: lw, h: lh } = taille();
    const k = lw < lh ? 1.2 : 1;
    return {
      f: b ? [q.x * 0.8, 1.5, q.z * 0.8] : [w.pond.x + 2, 1.5, 0],
      d: (vaste ? 84 : b ? 62 : 52) * k,
      h: (vaste ? 36 : b ? 26 : 20) * k,
      r: der.r,
      b,
    };
  }
  function azVue(v: PointDeVue) {
    let best = { s: Infinity, az: 0 };
    for (let k = 0; k < 14; k++) {
      const az = (k % 2 ? -1 : 1) * k * 0.11 + (v.b ? 0 : 0.1);
      const s = cam.gene(v.f, az, v.d, v.h) + k * 0.12;
      if (s < best.s) best = { s, az };
    }
    return best.az;
  }
  function chargerSi(r: number) {
    if (R.n === r) return;
    R.charger(r, st.regions[r]?.plan);
    presents = '';
  }
  function lancerRejeu(snaps: Cliche[], apres: () => void, titre: string) {
    ecran = 'rejeu';
    const n = snaps.length;
    const k = Math.max(1, n / 160);
    const S: Cliche[] = [];
    for (let i = 0; i < n; i += k) S.push(snaps[Math.floor(i)]);
    S.push(snaps[n - 1]);
    noir = 1;
    const vue = pointDeVue(snaps);
    rejeu = { S, t: 0, d: clamp(7 + n * 0.05, 8, 15), apres, vue, vueR: vue, r: -1, az: 0 };
    $('message').classList.remove('on');
    dire(titre, '', true, 5);
  }
  function imageRejeu(dt: number) {
    const j = rejeu!;
    const n = j.S.length - 1;
    j.t += dt;
    const u = clamp(j.t / j.d);
    const x = smooth(0, 1, u * 0.96 + 0.02) * n;
    const i = Math.min(n, x | 0);
    const a = j.S[i];
    const b = j.S[Math.min(i + 1, n)];
    if (j.r !== a.r) {
      chargerSi(a.r);
      R.setG(j.S[n].r === a.r ? j.S[n].g : a.g);
      R.majVie(true);
      j.vueR = a.r === j.vue.r ? j.vue : pointDeVue(j.S.filter((s) => s.r === a.r));
      j.az = azVue(j.vueR);
      j.r = a.r;
      noir = Math.max(noir, 0.8);
    }
    const g = a.r === b.r ? a.g.map((v, k) => lerp(v, b.g[k], x - i)) : a.g;
    R.setG(g);
    R.majVie(true);
    R.eau = R.niveau();
    R.image({
      ...vueFixe(R, j.vueR.f, j.az + u * 0.12, j.vueR.d, j.vueR.h),
      ...habillage(),
      phase: u < 0.93 ? lerp(0.075, 0.9, u / 0.93) : 0.9,
      meteo: { nuages: 0.22, pluie: 0, arc: 0, brume: 0 },
      dt,
      cad: u < 1 ? 240 : 0,
      noir,
      loin: loinDe(g, a.r),
    });
    if (j.t > j.d + 1) {
      rejeu = null;
      j.apres();
    }
  }

  /* ---------- Bilan ---------- */
  function capture(r: number, g: number[], v: PointDeVue, az: number, dest: HTMLCanvasElement) {
    chargerSi(r);
    R.setG(g);
    R.majVie(true);
    R.eau = R.niveau();
    const q = R.q;
    const { mpx: _, ...fin2 } = NIVEAUX[2];
    R.q = { ...fin2, ech: 1, msaa: niveau ? 4 : 0, ombre: niveau ? 2048 : 1024 };
    const l = taille();
    const LW = 1200;
    const LH = Math.round(LW * clamp((l.h * 0.56) / l.w, 0.4, 0.95));
    R.image({
      ...vueFixe(R, v.f, az, v.d, v.h),
      ...habillage(),
      W: LW,
      H: LH,
      phase: 0.19,
      meteo: { nuages: 0.15, pluie: 0, arc: 0, brume: 0 },
      net: true,
      partout: true,
      rayonOmbre: 95,
      sansPoussiere: true,
      loin: loinDe(g, r),
    });
    dest.width = LW;
    dest.height = LH;
    dest.getContext('2d')?.drawImage(cv, 0, 0, LW, LH);
    R.q = q;
  }
  function bilan(s: Seance) {
    ecran = 'bilan';
    const der = s.snaps[s.snaps.length - 1];
    const v = pointDeVue(s.snaps);
    const deb = s.snaps.find((x) => x.r === der.r)!;
    chargerSi(der.r);
    R.meute([], 0);
    R.setG(der.g);
    R.majVie(true);
    const az = azVue(v);
    capture(der.r, deb.g, v, az, $<HTMLCanvasElement>('avant'));
    capture(der.r, der.g, v, az, $<HTMLCanvasElement>('apres'));
    chargerRegion();

    const p = prochaine(st);
    const ap = pctDesert(st);
    const gagne = (ap - s.vie0) * 100;
    const w = world(st.region).stats(growth(st));
    const SEUILS = [0.05, 0.34, 0.7];
    let zi = -1;
    let zv = 0;
    w.zones.forEach((x, i) => {
      for (const t of SEUILS)
        if (x < t && x / t > zv && i < lieuxOuverts(st)) {
          zv = x / t;
          zi = i;
        }
    });
    const suite =
      zi >= 0
        ? `${R.w.def.zones[zi].nom} sera bientôt ${['une oasis', 'une prairie', 'une forêt'][SEUILS.findIndex((t) => w.zones[zi] < t)]}.`
        : 'Une nouvelle région t’attend.';
    const nouveau = [
      ...s.nouv.especes.map((id) => `${FAUNE.find((f) => f.id === id)!.nom} : première visite`),
      ...[...new Map(s.nouv.stades)].map(([n, k]) => `${n} : ${STADES[k].toLowerCase()}`),
      ...[...new Map(s.nouv.ups)].map(([k, n]) => `${UPS[k].nom} : ${UPS[k].niv[n].toLowerCase()}`),
    ];
    const trace = p && {
      insecte: 'des ailes légères',
      sol: 'des pas discrets',
      vol: 'une ombre dans le ciel',
      eau: 'quelqu’un près de l’eau',
    }[p.f.milieu];
    $('bcorps').innerHTML = `
      <h2>${terrain === 'sim' ? 'Essai : ' : ''}${gagne >= 0.05 ? `${nb(gagne, 1)} % de désert en moins` : 'La vallée a bu, les racines descendent'}</h2>
      <div><div class="dz-chiffres">
        <div><b>${dureeTexte(s.t)}</b>de pédalage</div><div><b>${nb(s.litres)} L</b>d’eau remontée</div>
        <div><b>${nb(s.kj)} kJ</b>d’effort</div><div><b>${nb((s.kj * 1000) / Math.max(1, s.t))} W</b>en moyenne</div></div>
        <p class="dz-total">Désert reverdi : <b>${nb(ap * 100, 1)} %</b></p>
        <div class="dz-jauge"><i style="width:${Math.min(100, ap * 100)}%"></i></div></div>
      <div><h3>Nouveau aujourd’hui</h3>${
        nouveau.length
          ? `<ul>${nouveau.slice(0, 9).map((x) => `<li>${ech(x)}</li>`).join('')}</ul>`
          : '<p class="dz-note">Une séance de racines : ce qui a poussé se verra bientôt.</p>'
      }</div>
      <div><h3>La prochaine fois</h3><ul><li>${ech(suite)}</li>${
        p ? `<li>Une trace dans le sable : ${trace}. ${p.vie > 0.8 ? 'La rencontre est proche.' : 'Il faut encore un peu de vert.'}</li>` : ''
      }<li>Rien ne fanera d’ici là.</li></ul></div>
      <div class="dz-rang"><button class="dz-fort dz-gros" id="dz-b1">Retour au désert</button><button class="dz-gros" id="dz-b2">Revoir l’accéléré</button></div>`;
    const b = $('bilan');
    b.scrollTop = 0;
    $<HTMLInputElement>('cp').value = '50';
    b.style.setProperty('--p', '50%');
    b.classList.add('on');
    $('b1').onclick = accueil;
    $('b2').onclick = () => {
      b.classList.remove('on');
      lancerRejeu(
        s.snaps,
        () => {
          ecran = 'bilan';
          chargerRegion();
          b.classList.add('on');
        },
        'Ce qui a poussé pendant cette séance',
      );
    };
  }

  /* ---------- Accueil ---------- */
  function accueil() {
    ecran = 'accueil';
    if (se && !se.close && se.parti) finSeance(st, se);
    sauver();
    se = null;
    chargerRegion();
    $('bilan').classList.remove('on');
    $('hud').hidden = true;
    $('outils').hidden = true;
    $('pause').classList.remove('on');
    racine.classList.remove('repos');
    $('accueil').hidden = false;
    requestAnimationFrame(() => $('accueil').classList.add('on'));
    majAccueil();
  }
  function majAccueil() {
    const p = pctDesert(st);
    $('asous').textContent = st.tot.n
      ? `${regionDef(st.region).nom}. ${nb(p * 100, 1)} % du désert est déjà vert.`
      : 'Pédale, l’eau monte, et le désert redevient une forêt. À ton rythme.';
    $('ajauge').hidden = !st.tot.n;
    $('ajauge').querySelector('i')!.style.width = `${Math.min(100, p * 100)}%`;
    $('aduree').innerHTML = [0, 20, 40, 60, 90]
      .map(
        (d) =>
          `<button class="dz-puce" data-d="${d}" aria-pressed="${st.opts.duree === d}">${d ? `${d} min` : 'Libre'}</button>`,
      )
      .join('');
    const r = seanceEnAttente(terrain);
    const b = $('areprise');
    b.hidden = !r || Date.now() - r.date > REPRISE_MAX;
    if (r) b.textContent = `Reprendre (${dureeTexte(r.se.t)})`;
    $('ago').textContent = b.hidden ? 'Commencer' : 'Nouvelle séance';
    $('ago').classList.toggle('dz-fort', b.hidden);
    $('anote').textContent =
      terrain === 'sim'
        ? 'Simulateur : ce terrain d’essai est séparé de ton vrai désert.'
        : 'Ou pédale simplement : la séance commence toute seule.';
  }

  /* ---------- Affichage pendant l'effort ---------- */
  let etatAffiche = '';
  function majHud() {
    if (!se) return;
    $('w').textContent = String(Math.round(watts));
    $('f').textContent = String(Math.round((watts / st.ftp) * 100));
    $('t').textContent = horloge(se.t);
    const lieu = R.w.def.nom;
    if ($('lieu').textContent !== lieu) $('lieu').textContent = lieu;
    const p = [`${nb(world(st.region).stats(growth(st)).vie * 100, 1)} % vert`];
    if (se.soir >= 0) p.push(`Retour au calme ${horloge(Math.max(0, se.soirDuree - se.soir))}`);
    else if (st.opts.relief && passage && se.parti) p.push(TEXTES[passage.type].nom);
    if (perdu) p.push('Home trainer déconnecté');
    const k = p.map((x) => `<span>${ech(x)}</span>`).join('');
    if (k !== etatAffiche) {
      etatAffiche = k;
      $('etat').innerHTML = k;
    }
  }
  function hudMode(n: number) {
    st.opts.hud = n;
    $('hud').classList.toggle('sans', n === 0);
    $('hud').classList.toggle('leger', n === 2);
  }
  let inactif = 0;
  const reveil = () => {
    inactif = 0;
    racine.classList.remove('repos');
  };

  /* ---------- Panneaux ---------- */
  const tete = (t: string) =>
    `<header><h2>${t}</h2><button class="dz-x" aria-label="Fermer">×</button></header>`;
  const inter = (id: string, t: string, v: number | boolean, s = '') =>
    `<label class="dz-inter"><span>${t}${s ? `<br><span class="dz-note">${s}</span>` : ''}</span><input type="checkbox" id="dz-${id}" ${v ? 'checked' : ''}></label>`;
  const surCase = (id: string, f: (v: number) => void) => {
    $<HTMLInputElement>(id).onchange = (e) => f((e.target as HTMLInputElement).checked ? 1 : 0);
  };

  function ouvrir(p: Panneau) {
    if (ouvert === p) return fermer();
    fermer();
    ouvert = p;
    son.demarrer();
    $('message').classList.remove('on');
    if (p === 'jardin') {
      cam.haut = true;
      $('etiq').hidden = false;
      lieuChoisi = st.auto.eau ? Math.max(0, cible(st)) : st.focus;
      jardin();
    } else if (p === 'carnet') carnet();
    else reglages();
    $(p).scrollTop = 0;
    $(p).classList.add('on');
    racine.classList.add('panneau');
  }
  function fermer() {
    if (!ouvert) return;
    $(ouvert).classList.remove('on');
    racine.classList.remove('panneau');
    ouvert = '';
    cam.haut = false;
    $('etiq').hidden = true;
    sauver();
    if (ecran === 'accueil') majAccueil();
  }
  const brancherFermeture = (p: Panneau) => {
    $(p).querySelector<HTMLElement>('.dz-x')!.onclick = fermer;
  };

  function jardin() {
    const P = $('jardin');
    const y = P.scrollTop;
    const g = growth(st);
    const w = world(st.region);
    const s = w.stats(g);
    const Z = w.def.zones;
    const n = lieuxOuverts(st);
    const c = cible(st);
    const plan = st.regions[st.region].plan[lieuChoisi];
    const essence = plan[plan.length - 1].e;
    P.innerHTML = `${tete('Le jardin')}
      <p class="dz-note">Le jeu s’en occupe tout seul pendant que tu roules. Choisis seulement si tu en as envie.</p>
      <h3>Où va l’eau</h3>${inter('jeau', 'Laisser l’eau trouver son chemin', st.auto.eau)}
      ${Z.map((z, i) =>
        i < n || g[i] > 0
          ? `<button class="dz-zone" data-z="${i}" aria-pressed="${i === lieuChoisi}"><b>${ech(z.nom)}</b><span>${STADES[stade(s.zones[i])]}${i === c ? ', irriguée' : ''}</span><span class="dz-jauge"><i style="width:${s.zones[i] * 100}%"></i></span></button>`
          : `<div class="dz-zone ferme"><b>${ech(z.nom)}</b><span>Attend un canal</span></div>`,
      ).join('')}
      <h3>Que planter : ${ech(Z[lieuChoisi].nom)}</h3>
      <div class="dz-rang">${(Object.keys(ESSENCES) as Essence[])
        .map(
          (k) =>
            `<button class="dz-puce" data-e="${k}" aria-pressed="${k === essence}" ${st.ups.graines < ESSENCES[k].niv ? 'disabled' : ''}>${ech(ESSENCES[k].nom)}</button>`,
        )
        .join('')}</div>
      <p class="dz-note">${ech(ESSENCES[essence].txt)}. Ce qui a déjà poussé reste.</p>
      <h3>Améliorer</h3><p><b>${nb(Math.floor(st.graines))} graines</b> <span class="dz-note">récoltées en pédalant</span></p>
      ${inter('jups', 'Améliorer automatiquement', st.auto.ups)}
      ${(Object.keys(UPS) as Amelioration[])
        .map((k) => {
          const l = st.ups[k];
          const co = REGLAGES.coutUpgrades[l];
          return `<div class="dz-up"><div><b>${UPS[k].nom}</b> <span class="dz-note">${UPS[k].niv[l]}</span><div class="dz-note">${UPS[k].txt}</div><div class="dz-pips">${[0, 1, 2, 3, 4, 5].map((i) => `<i class="${i < l ? 'p' : ''}"></i>`).join('')}</div></div>${l < 6 ? `<button data-u="${k}" class="${st.graines >= co ? 'dz-fort' : ''}" ${st.graines < co ? 'disabled' : ''}>${co} graines</button>` : '<span class="dz-note">Complet</span>'}</div>`;
        })
        .join('')}
      <h3>Voyager</h3>${inter('jvoy', 'Changer de région une fois la vallée verte', st.auto.voyage)}
      ${st.regions.map((r, i) => `<button class="dz-zone" data-r="${i}" aria-pressed="${i === st.region}"><b>${ech(regionDef(i).nom)}</b><span>${nb(world(i).stats(growthOf(r, i)).vie * 100)} %</span></button>`).join('')}`;
    P.scrollTop = y;
    brancherFermeture('jardin');
    surCase('jeau', (v) => {
      st.auto.eau = v;
      if (!v) st.focus = Math.min(lieuChoisi, n - 1);
      jardin();
    });
    surCase('jups', (v) => (st.auto.ups = v));
    surCase('jvoy', (v) => (st.auto.voyage = v));
    const choisir = (i: number) => {
      lieuChoisi = i;
      if (i < n) {
        st.focus = i;
        st.auto.eau = 0;
      }
      jardin();
    };
    for (const b of tous(P, 'button[data-z]')) b.onclick = () => choisir(Number(b.dataset.z));
    for (const b of tous(P, '[data-e]'))
      b.onclick = () => {
        noterPlan(st, lieuChoisi, b.dataset.e as Essence);
        R.semer(st.regions[st.region].plan);
        jardin();
      };
    for (const b of tous(P, '[data-u]'))
      b.onclick = () => {
        const k = b.dataset.u as Amelioration;
        if (!acheter(st, k)) return;
        son.carillon();
        se?.nouv.ups.push([k, st.ups[k]]);
        R.semer(st.regions[st.region].plan);
        jardin();
      };
    for (const b of tous(P, 'button[data-r]'))
      b.onclick = () => {
        const r = Number(b.dataset.r);
        if (r === st.region) return;
        voyager(st, r);
        if (se) {
          se.stades = null;
          se.snaps.push({ r, g: growth(st) });
        }
        noir = 1;
        lieuChoisi = 0;
        chargerRegion();
        jardin();
      };
    $('etiq').innerHTML = Z.map((z, i) =>
      i < n ? `<button data-z="${i}" aria-pressed="${i === lieuChoisi}">${ech(z.nom)}</button>` : '',
    ).join('');
    for (const b of tous($('etiq'), 'button')) b.onclick = () => choisir(Number(b.dataset.z));
  }

  const vignettes = new Map<string, HTMLCanvasElement>();
  function carnet() {
    const P = $('carnet');
    const vus = Object.keys(st.especes).length;
    P.innerHTML = `${tete('Le carnet')}
      <p>${vus} ${vus > 1 ? 'espèces observées' : 'espèce observée'} sur ${FAUNE.length}.${st.tot.sec > 30 ? ` ${dureeTexte(st.tot.sec)} de pédalage, ${nb(st.tot.kj)} kJ depuis le premier jour.` : ''}</p>
      ${ecran === 'accueil' && st.regions[st.region].snaps.length > 2 ? '<p class="dz-hist"><button id="dz-chist" class="dz-fort">Revoir l’histoire de cette vallée</button></p>' : ''}
      <h3>Les visiteurs</h3><div class="dz-grille">${FAUNE.map((f) => {
        const o = st.especes[f.id];
        const indice = {
          insecte: 'Un battement d’ailes, peut-être.',
          sol: 'Des empreintes dans le sable.',
          vol: 'Une silhouette, très haut.',
          eau: 'Il lui faut une eau calme.',
        }[f.milieu];
        return `<article class="dz-esp" data-v="${f.id}" data-k="${o ? 1 : 0}"><div><b>${o ? ech(f.nom) : 'Pas encore venu'}</b>${o ? ech(f.txt) : indice}${!o && st.ups.faune < f.niv ? ` <span class="dz-note">Faune niveau ${f.niv}.</span>` : ''}</div></article>`;
      }).join('')}</div>
      <h3>Les plantes</h3><div class="dz-grille">${FLORE.map(([m, nom, l, t]) => {
        const o = st.ups.graines >= l;
        return `<article class="dz-esp" data-v="${m}" data-k="${o ? 1 : 0}"><div><b>${o ? nom : 'Graine à trouver'}</b>${o ? t : `Graines niveau ${l}.`}</div></article>`;
      }).join('')}</div>`;
    brancherFermeture('carnet');
    for (const a of tous(P, '[data-v]')) {
      const k = `${a.dataset.v}${a.dataset.k}`;
      let v = vignettes.get(k);
      if (!v) vignettes.set(k, (v = R.vignette(a.dataset.v!, a.dataset.k === '1')));
      a.prepend(v);
    }
    R.tri = -1;
    const h = P.querySelector<HTMLElement>('#dz-chist');
    if (h)
      h.onclick = () => {
        const s = st.regions[st.region].snaps.map((g) => ({ r: st.region, g }));
        fermer();
        $('accueil').classList.remove('on');
        $('accueil').hidden = true;
        lancerRejeu(s, accueil, 'Depuis le premier jour');
      };
  }

  function reglages() {
    const P = $('reglages');
    const o = st.opts;
    const puces = (cle: string, v: string | number, choix: [string | number, string][]) =>
      `<div class="dz-rang">${choix.map(([k, t]) => `<button class="dz-puce" data-${cle}="${k}" aria-pressed="${k === v}">${t}</button>`).join('')}</div>`;
    P.innerHTML = `${tete('Réglages')}
      <h3>Relief du parcours</h3>${puces('relief', o.relief, [[0, 'Plat'], [1, 'Ondulé'], [2, 'Vallonné']])}
      <p class="dz-note">Le paysage règle la résistance en douceur, sans jamais te demander de changer de vitesse. Un effort trop dur ou trop facile se dose avec le réglage « Effort » de l’application.</p>
      <h3>Chiffres à l’écran</h3>${puces('hud', o.hud, [[1, 'Grands'], [2, 'Discrets'], [0, 'Aucun']])}
      <h3>Son</h3>${inter('rmus', 'Musique douce', o.musique)}<label for="dz-rvol">Volume</label><input type="range" id="dz-rvol" min="0" max="1" step=".05" value="${o.volume}">
      <h3>Image</h3>${puces('qualite', o.qualite, [['auto', 'Automatique'], ['basse', 'Basse'], ['moyenne', 'Moyenne'], ['haute', 'Haute']])}
      ${inter('reco', 'Ménager la batterie', o.eco, '30 images par seconde, le téléphone chauffe moins.')}
      <h3>Sauvegarde</h3><p class="dz-note">${terrain === 'sim' ? 'Tu es sur le terrain d’essai du simulateur, séparé de ton vrai désert.' : 'Ton désert est gardé dans ce navigateur.'}${stockageRefuse ? ' <b>Ce navigateur refuse de garder les données : copie la sauvegarde avant de fermer.</b>' : ''}</p>
      <div class="dz-rang"><button id="dz-rcop">Copier la sauvegarde</button><button id="dz-rzero">Repartir du sable</button></div>
      <label for="dz-rtxt" class="dz-note">Ou colle ici le texte d’une sauvegarde</label><textarea id="dz-rtxt" spellcheck="false"></textarea>
      <div class="dz-rang"><button id="dz-rcol">Charger ce texte</button></div><p id="dz-rmsg" role="status"></p>`;
    brancherFermeture('reglages');
    const refaire = () => {
      const y = P.scrollTop;
      reglages();
      P.scrollTop = y;
    };
    for (const b of tous(P, '[data-relief]'))
      b.onclick = () => {
        o.relief = Number(b.dataset.relief);
        majRelief();
        refaire();
      };
    for (const b of tous(P, '[data-hud]'))
      b.onclick = () => {
        hudMode(Number(b.dataset.hud));
        refaire();
      };
    for (const b of tous(P, '[data-qualite]'))
      b.onclick = () => {
        o.qualite = b.dataset.qualite as Qualite;
        appliquerQualite();
        refaire();
      };
    surCase('rmus', (v) => {
      o.musique = v;
      son.mus = !!v;
    });
    surCase('reco', (v) => (o.eco = v));
    $<HTMLInputElement>('rvol').oninput = (e) => {
      o.volume = Number((e.target as HTMLInputElement).value);
      volume();
    };
    const zone = $<HTMLTextAreaElement>('rtxt');
    const dit = (t: string) => {
      $('rmsg').textContent = t;
    };
    const enCours = () => {
      if (!se?.parti) return false;
      dit('Termine d’abord la séance en cours.');
      return true;
    };
    const remplacer = (n: Etat) => {
      oublierSeance(terrain);
      st = n;
      if (se) {
        se = newSession(st, st.opts.duree);
        se.vie0 = pctDesert(st);
      }
      appliquerOptions();
      chargerRegion();
      sauver();
      refaire();
    };
    $('rcop').onclick = async () => {
      const txt = JSON.stringify(st);
      try {
        await navigator.clipboard.writeText(txt);
        dit('Texte copié. Colle-le dans une note pour le garder.');
      } catch {
        zone.value = txt;
        zone.select();
        dit('Texte prêt ci-dessus : sélectionne-le et copie-le.');
      }
    };
    $('rcol').onclick = () => {
      if (enCours()) return;
      try {
        remplacer(migrate(JSON.parse(zone.value.trim())));
        dit('Désert retrouvé.');
      } catch {
        dit('Ce texte n’est pas une sauvegarde du désert. Rien n’a changé.');
      }
    };
    $('rzero').onclick = () => {
      if (enCours()) return;
      dialogue(
        'Repartir du sable ?',
        `<p>Tout ce qui a poussé, les espèces et les améliorations seront effacés.</p>
        <button class="dz-gros dz-fort" id="dz-z1">Garder mon désert</button><button class="dz-gros" id="dz-z2">Tout effacer</button>`,
      );
      $('z1').onclick = fermerDialogue;
      $('z2').onclick = () => {
        fermerDialogue();
        remplacer({ ...newState(), opts: st.opts });
        dit('Le sable est revenu.');
      };
    };
  }

  const volume = () => {
    son.vol = st.opts.volume * (bridge.isPaused() ? 0.35 : 1);
    son.muet = !bridge.audio.isEnabled();
    son.reglage();
  };
  function appliquerOptions() {
    son.mus = !!st.opts.musique;
    volume();
    hudMode(st.opts.hud);
    appliquerQualite();
  }

  /* ---------- Boucle ---------- */
  let perdu = false;
  let tPedale = 0;
  let tSauve = 0;
  let tHud = 0;
  let tFaune = 0;
  let tScene = 0;
  let arcVu = false;
  let sonEtat = '';

  /** Avance la partie de `dt` secondes : fonctionne aussi sans image, onglet caché. */
  function simuler(dt: number) {
    const tel = bridge.getTelemetry();
    const source: Terrain = tel.source === 'bluetooth' ? 'reel' : 'sim';
    if (ecran === 'accueil') {
      if (source !== terrain) {
        // le home trainer vient d'être connecté ou débranché : chacun son désert
        sauver();
        terrain = source;
        st = lireEtat(terrain);
        appliquerOptions();
        chargerRegion();
        majAccueil();
      }
      tPedale = source === 'reel' && !bridge.isPaused() && tel.fastPower >= 15 && !ouvert ? tPedale + dt : 0;
      if (tPedale > 1.5) {
        tPedale = 0;
        partir(!$('areprise').hidden);
      }
      return;
    }
    if (ecran !== 'seance' || !se || se.close) return;
    // si le home trainer se débranche, le simulateur du socle prend le relais : il ne doit pas nourrir le vrai désert
    const coupe = terrain === 'reel' && source === 'sim';
    // pendant la pause, l'application annonce elle-même la coupure ; on ne parle que si on choisit de continuer sans lui
    if (coupe && !perdu && !bridge.isPaused())
      dire('Ton vrai désert attend le home trainer.', 'Le simulateur ne le fait pas pousser.', true, 9);
    perdu = coupe && !bridge.isPaused();
    const arrete = coupe || bridge.isPaused();
    W = arrete ? 0 : tel.fastPower;
    watts += (W - watts) * Math.min(1, dt * 2.5);
    if (bridge.isPaused()) return;
    st.ftp = bridge.getProfile().ftp;
    let r = dt;
    while (r > 1e-6 && se) {
      const d = Math.min(1, r);
      r -= d;
      for (const e of step(st, se, W, d)) {
        evenement(e);
        if (!se || se.close) return;
      }
      if (se.soir >= se.soirDuree) return finir();
    }
    piloter(dt);
    R.setG(growth(st));
    tSauve += dt;
    if (tSauve > 8) {
      tSauve = 0;
      sauver();
    }
  }

  function placerEtiquettes(v: Vue) {
    const { w, h } = taille();
    const as = w / h;
    const m = M4.mul(M4.persp(as < 1 ? FOV * 1.25 : FOV, as, 0.35, 3200), M4.look(v.cam, v.cible));
    for (const b of tous($('etiq'), 'button')) {
      const z = R.w.def.zones[Number(b.dataset.z)];
      const q = [0, 1, 3].map((r) => m[r] * z.x + m[4 + r] * 2 + m[8 + r] * z.z + m[12 + r]);
      b.hidden = q[2] <= 0;
      b.style.left = `${clamp(((q[0] / q[2]) * 0.5 + 0.5) * w, 70, w - 70)}px`;
      b.style.top = `${clamp((0.5 - (q[1] / q[2]) * 0.5) * h, 80, h - 40)}px`;
    }
  }

  /** Hauteur prise en bas de l'écran par l'application (simulateur, dosage de l'effort) : l'interface se range au-dessus. */
  let occupe = -1;
  let tPlace = 1;
  function mesurerPlace() {
    const bas = racine.getBoundingClientRect().bottom;
    let v = 0;
    for (const e of document.querySelectorAll('.sim-bar, .resistance-bar')) {
      const r = e.getBoundingClientRect();
      if (r.height && r.top > bas / 2) v = Math.max(v, bas - r.top);
    }
    if (v !== occupe) racine.style.setProperty('--occupe', `${(occupe = v)}px`);
  }

  let dern = 0;
  let boucle = 0;
  function image(maintenant: number) {
    boucle = requestAnimationFrame(image);
    const brut = maintenant - dern;
    if (!(brut > 0) || (st.opts.eco && brut < 30)) return;
    dern = maintenant;
    const dt = Math.min(brut / 1000, 0.25);
    if (!cache) simuler(Math.min(brut / 1000, 5));
    if (ecran !== 'seance') piloter(dt);
    mesurer(brut, dt);
    tPlace += dt;
    if (tPlace > 0.5) {
      tPlace = 0;
      mesurerPlace();
    }
    majMessage(dt);
    noir = Math.max(0, noir - dt * (noir > 0.5 ? 0.7 : 0.5));
    const etatSon = `${bridge.audio.isEnabled()}${bridge.isPaused()}`;
    if (etatSon !== sonEtat) {
      sonEtat = etatSon;
      volume();
    }
    if (rejeu) return imageRejeu(dt);
    if (ecran === 'bilan') return;

    const act = ecran === 'seance';
    const e = clamp(watts / st.ftp, 0, 1.6);
    const tourne = act && !!se && !se.pause && !bridge.isPaused();
    inactif += dt;
    if (act && inactif > 6 && !ouvert && $('dialogue').hidden) racine.classList.add('repos');
    tFaune += dt;
    if (tFaune > 2) {
      tFaune = 0;
      faune();
    }
    tScene += dt;
    let ciel = act && se ? meteo(se.t / 60) : { nuages: 0.12, pluie: 0, arc: 0, brume: 0.25 };
    const phase = act && se ? phaseJour(se) : 0.105 + 0.02 * Math.sin(tScene * 0.03);
    cam.arc = ciel.arc;
    if (ciel.arc > 0.2 && !arcVu && !cam.haut) cam.plan();
    arcVu = ciel.arc > 0.2;
    const v = cam.pas(dt, act ? e : 0.25);
    R.vivre(dt, R.t, [cam.f[0], cam.f[2]]);
    if (cam.haut) ciel = { ...ciel, brume: -0.33, nuages: ciel.nuages * 0.4, pluie: ciel.pluie * 0.3 };
    const vie = world(st.region).stats(R.g).vie;
    R.image({
      ...v,
      ...habillage(),
      phase,
      meteo: ciel,
      dt,
      // la roue suit les watts, au prorata de la FTP
      cad: tourne ? e * TOURS_A_FTP : 0,
      noir,
      loin: smooth(0.45, 1, vie),
      partout: cam.haut,
      rayonOmbre: cam.haut ? 130 : 72,
    });
    if (cam.haut) placerEtiquettes(v);
    const n = phase % 1;
    son.ambiance(
      {
        vie: smooth(0.01, 0.35, vie) * 0.75 + (R.g[0] > 0.1 ? 0.05 : 0),
        vent: habillage().vent,
        pluie: ciel.pluie,
        eau: tourne ? clamp(0.15 + e * 0.85) : 0.22 * smooth(0.05, 0.4, R.g[0]),
        nuit: n > 0.96 || n < 0.03 ? 1 : 0,
      },
      dt,
    );
    tHud += dt;
    if (tHud > 0.25 && act) {
      tHud = 0;
      majHud();
      majRelief();
    }
  }

  /* onglet caché : l'image s'arrête, l'eau continue de couler */
  let cache = false;
  let tCache = 0;
  const minuterie = setInterval(() => {
    if (!cache) return;
    const n = performance.now();
    simuler(Math.min((n - tCache) / 1000, 65));
    tCache = n;
  }, 1000);
  document.addEventListener(
    'visibilitychange',
    () => {
      cache = document.hidden;
      tCache = dern = performance.now();
      if (cache) sauver();
    },
    { signal },
  );
  window.addEventListener('pagehide', sauver, { signal });

  /* ---------- Commandes ---------- */
  $('ago').onclick = () => partir();
  $('areprise').onclick = () => partir(true);
  $('aduree').onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-d]');
    if (!b) return;
    st.opts.duree = Number(b.dataset.d);
    sauver();
    majAccueil();
  };
  for (const b of tous(racine, '[data-o]'))
    b.onclick = () => (b.dataset.o === 'soir' ? rentrer() : ouvrir(b.dataset.o as Panneau));
  $('pfin').onclick = () => (se?.parti ? finir() : accueil());
  $<HTMLInputElement>('cp').oninput = (e) =>
    $('bilan').style.setProperty('--p', `${(e.target as HTMLInputElement).value}%`);
  racine.addEventListener('pointermove', reveil, { signal });
  racine.addEventListener('pointerdown', reveil, { signal });
  let doigt: [number, number] | null = null;
  cv.addEventListener(
    'pointerdown',
    (e) => {
      doigt = [e.clientX, e.clientY];
      if (ouvert && ouvert !== 'jardin') fermer();
    },
    { signal },
  );
  cv.addEventListener(
    'pointermove',
    (e) => {
      if (!doigt || cam.haut) return;
      cam.tourner(e.clientX - doigt[0], e.clientY - doigt[1]);
      doigt = [e.clientX, e.clientY];
    },
    { signal },
  );
  for (const n of ['pointerup', 'pointercancel', 'pointerleave'] as const)
    cv.addEventListener(n, () => (doigt = null), { signal });
  cv.addEventListener(
    'wheel',
    (e) => {
      if (!cam.haut) cam.approcher(1 + e.deltaY * 0.0008);
      e.preventDefault();
    },
    { passive: false, signal },
  );
  const redim = new ResizeObserver(() => qualite(niveau));
  redim.observe(racine);
  cv.addEventListener(
    'webglcontextlost',
    (e) => {
      if (mort) return;
      // Android peut reprendre la carte graphique en arrière-plan : on repart de la sauvegarde
      e.preventDefault();
      demonter();
      remplacant = monterDesert(container, bridge);
    },
    { signal },
  );

  let remplacant: MountedGame | null = null;
  function demonter() {
    if (mort) return;
    mort = true;
    sauver();
    resistance.libre();
    cancelAnimationFrame(boucle);
    clearInterval(minuterie);
    redim.disconnect();
    fin.abort();
    son.fermer();
    R.gl.getExtension('WEBGL_lose_context')?.loseContext();
    racine.remove();
  }

  appliquerOptions();
  accueil();
  dern = performance.now();
  boucle = requestAnimationFrame(image);
  setTimeout(() => $('charge').classList.add('off'), 250);
  const oubliee = seanceEnAttente(terrain);
  if (oubliee && Date.now() - oubliee.date > REPRISE_MAX) {
    finSeance(st, { ...newSession(st, 0), ...oubliee.se });
    oublierSeance(terrain);
    sauver();
    majAccueil();
  }

  if (import.meta.env.DEV)
    Object.assign(window, {
      DESERT: {
        etat: () => st,
        seance: () => se,
        ecran: () => ecran,
        moteur: R,
        cam,
        route: () => route,
        pente: () => pente,
        niveau: () => niveau,
        simuler,
        finir,
        partir,
        ouvrir,
        fermer,
        rentrer,
        poser: (n: Etat) => {
          st = n;
          chargerRegion();
          if (ecran === 'accueil') majAccueil();
        },
      },
    });

  return {
    dispose: () => {
      demonter();
      remplacant?.dispose();
    },
    // « Recommencer » : la séance en cours est rangée, rien n'est perdu
    restart: () => (remplacant ? remplacant.restart?.() : accueil()),
  };
}
