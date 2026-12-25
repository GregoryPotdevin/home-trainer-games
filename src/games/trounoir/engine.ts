import { ALLURE, creerFilets } from './vitesse';
import * as THREE from 'three';
import type { GameBridge, MountedGame } from '../../core/types';
import { injectStyle } from '../shared/stage';
import { MENUS, MOTS_ARRET, MOTS_DIGESTION, type Bouchee } from './catalogue';
import { ECHELLES, UPGRADES, alea, amortir, borne, lisser, mixer, universCourant } from './constantes';
import { construireDecor, creerDome, type Ambiance, type Decor } from './decors';
import { creerPiloteEffort } from './effort';
import { creerHud, CSS } from './hud';
import {
  acheter, avancer, creerPartie, demanderCalme, effortVoulu, masseActuelle, passerEchauffement, progresEchelle,
  terminer, versSauvegarde, type Commande, type Evenement, type Partie,
} from './logique';
import { matiereObjets, matierePoints, type UniformesMaree } from './matiere';
import { creerAtelier } from './objets';
import { creerRendu, QUALITE_MAX, type EtatTrou } from './rendu';
import { CLE_ESSAI, CLE_SAUVEGARDE, charger, enregistrer, progressionNeuve, type Progression, stockageDisponible } from './sauvegarde';
import { creerSon } from './son';

/** Un objet comestible posé dans le décor. */
interface Proie {
  objet: THREE.Object3D;
  b: Bouchee;
  x: number;
  y: number;
  z: number;
  rot: number;
  vr: number;
  /** null = attend ; sinon avancement 0..1 de la chute. */
  chute: number | null;
  annoncer: boolean;
  depart: THREE.Vector3;
}

const NB_PROIES = 21;
const NB_POUSSIERES = 260;
const Z_LOIN = -50;

/** Paramètres d'essai, lus dans l'adresse : ?tn_vitesse=60&tn_pilote=1&tn_echelle=3&tn_qualite=4 */
function lireEssai() {
  const q = new URLSearchParams(window.location.search);
  const n = (k: string, a: number, b: number): number | null => {
    const v = Number(q.get(k));
    return q.has(k) && Number.isFinite(v) ? borne(v, a, b) : null;
  };
  return {
    vitesse: n('tn_vitesse', 1, 240),
    pilote: q.get('tn_pilote') === '1',
    echelle: n('tn_echelle', 0, ECHELLES.length - 1),
    univers: n('tn_univers', 0, 50),
    progres: n('tn_progres', 0, 1),
    qualite: n('tn_qualite', 0, QUALITE_MAX),
  };
}

export function mountTrouNoir(conteneur: HTMLElement, bridge: GameBridge): MountedGame {
  const posAvant = conteneur.style.position;
  if (!posAvant || posAvant === 'static') conteneur.style.position = 'relative';
  const relacherStyle = injectStyle('trounoir-hud', CSS);

  // ------------------------------------------------------------------ Essais
  const param = lireEssai();
  /** 0 = le joueur, 1 = pilote automatique, au-delà = accéléré. */
  let essai = param.vitesse ?? (param.pilote || param.echelle !== null ? 1 : 0);
  let piloteAuto = essai > 0;
  const cle = () => (essai > 0 ? CLE_ESSAI : CLE_SAUVEGARDE);

  // ------------------------------------------------------------------ Rendu
  const rendu = creerRendu(conteneur, param.qualite === null ? null : Math.round(param.qualite));
  const { scene, camera, effets } = rendu;
  const son = creerSon(bridge.audio);
  const effort = creerPiloteEffort(bridge);

  const uni: UniformesMaree = {
    uTrou: { value: new THREE.Vector3(0, 1.5, 0) }, uR: { value: 0.6 }, uForce: { value: 1 }, uTemps: { value: 0 },
    uDefile: { value: 0 }, uSillage: { value: 1.2 }, uPoint: { value: 1 }, uDegage: { value: new THREE.Vector3(0, 0, 0) },
  };
  const matObjets = matiereObjets(uni);
  const atelier = creerAtelier(matObjets, uni);
  const dome = creerDome();
  scene.add(dome.mesh);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  const soleil = new THREE.DirectionalLight(0xffffff, 2);
  const lampe = new THREE.PointLight(0xffa050, 0, 26, 1.6);
  scene.add(hemi, soleil, soleil.target, lampe);
  const brume = new THREE.Fog(0xffffff, 20, 90);
  scene.fog = brume;

  const trou: EtatTrou = {
    position: uni.uTrou.value, rayon: 0.6, normale: new THREE.Vector3(0.2, 1, 0.12), eclat: 0.6, etendue: 2.9, jets: 0,
    temps: 0, couleur: new THREE.Color(1, 0.55, 0.2),
  };

  // Poussières aspirées en spirale : leur débit suit les watts.
  const matPouss = matierePoints(uni);
  const geoPouss = new THREE.BufferGeometry();
  const pPos = new Float32Array(NB_POUSSIERES * 3);
  const pCol = new Float32Array(NB_POUSSIERES * 3);
  const pGrain = new Float32Array(NB_POUSSIERES);
  geoPouss.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  geoPouss.setAttribute('teinte', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  geoPouss.setAttribute('grain', new THREE.BufferAttribute(pGrain, 1).setUsage(THREE.DynamicDrawUsage));
  const pouss = new THREE.Points(geoPouss, matPouss);
  pouss.frustumCulled = false;
  scene.add(pouss);
  const filets = creerFilets(uni);
  scene.add(filets.mesh);
  const calme = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const grains = Array.from({ length: NB_POUSSIERES }, () => ({ r: 0, a: 0, h: 0, v: 0, vie: false }));
  let grainSuivant = 0;

  // ------------------------------------------------------------------ État
  const hasard = alea(Date.now() & 0xffffffff);
  let prog: Progression = charger(cle());
  let partie: Partie = creerPartie(prog, prog.duree, prog.intensite, hasard);
  let mode: 'menu' | 'jeu' | 'bilan' = 'menu';
  let sauvegardeOk = stockageDisponible();
  let scoreRapporte = true;

  const preparerEssai = () => {
    if (essai <= 0) return;
    if (param.echelle !== null) {
      prog = progressionNeuve();
      prog.echelle = Math.round(param.echelle);
      if (param.univers !== null) prog.univers = prog.graines = Math.round(param.univers);
      if (param.progres !== null) prog.points = ECHELLES[prog.echelle].cout * param.progres;
      for (const u of UPGRADES) prog.niveaux[u.id] = prog.echelle * 2;
      param.echelle = null;
    }
  };
  preparerEssai();

  let echelleVue = prog.echelle;
  let decor: Decor = construireDecor(echelleVue, rendu.renderer, uni);
  let suivant: { i: number; decor: Decor } | null = null;
  scene.add(decor.groupe);
  const amb = (() => {
    const x = decor.ambiance;
    return { ...x, ciel: x.ciel.clone(), sol: x.sol.clone(), soleil: x.soleil.clone(), soleilDir: x.soleilDir.clone(), brume: x.brume.clone() };
  })();
  rendu.reglerUnivers(universCourant(prog.univers));
  trou.couleur.setRGB(...universCourant(prog.univers).disque);

  let transition: { t: number; duree: number; vers: Decor; iVers: number; rayonDe: number; bigbang: boolean; bascule: boolean } | null = null;
  let proies: Proie[] = [];
  let gros: { objet: THREE.Object3D; b: Bouchee; cote: number; chute: number | null; depart: THREE.Vector3 } | null = null;
  let secousse = 0;
  let pulsation = 0;
  let defile = 0;
  let vitesse = 1;
  /** Vitesse ressentie : 0 à l'arrêt, 1 en croisière soutenue, jusqu'à 2 quand tout s'emballe. */
  let allure = 0;
  /** Coup d'accélérateur passager. */
  let elan = 0;
  let phasePedale = 0;
  let fov = 46;
  let temps = 0;
  let azimut = 0;
  let distCam = 11;
  let decalage = 0.25;
  let dernierMot = -100;
  let dernierObjet = '';
  let tMenuPedale = 0;
  let pause = false;
  let horlogeSauve = 0;
  let horlogeHud = 0;
  let boutiqueArret = false;
  let motIndex = 0;

  // ------------------------------------------------------------------ Sauvegarde
  const sauver = () => {
    if (mode === 'jeu') prog.seance = versSauvegarde(partie);
    sauvegardeOk = enregistrer(cle(), prog);
  };
  const cacher = () => { if (document.visibilityState === 'hidden') sauver(); };
  document.addEventListener('visibilitychange', cacher);
  window.addEventListener('pagehide', sauver);

  // ------------------------------------------------------------------ Proies
  const choisirProie = (): Bouchee => {
    const liste = MENUS[prog.echelle].bouchees;
    const max = borne(Math.floor(2.4 + progresEchelle(prog) * (liste.length - 2)), 2, liste.length - 1);
    const min = Math.max(0, max - 5);
    for (let k = 0; k < 6; k++) {
      const b = liste[min + Math.floor(Math.random() * (max - min + 1))];
      if (b.id !== dernierObjet && !proies.some((p) => p.b.id === b.id && Math.random() < 0.7)) {
        dernierObjet = b.id;
        return b;
      }
    }
    return liste[max];
  };

  const spatial = () => echelleVue >= 4;
  const poserProie = (z: number) => {
    const b = choisirProie();
    const objet = atelier.creer(b.id);
    objet.rotation.order = 'YXZ';
    const large = 1.2 + b.taille * 0.6 + trou.rayon * 1.3;
    const x = (Math.random() < 0.5 ? -1 : 1) * (large + Math.random() * (5 + trou.rayon * 1.6));
    const y = spatial() ? (b.haut ?? 1) + (Math.random() - 0.35) * 3 : echelleVue === 3 ? 0.55 : 0;
    const p: Proie = { objet, b, x, y, z, rot: Math.random() * 6.28, vr: spatial() ? 0.25 + Math.random() * 0.4 : 0, chute: null, annoncer: false, depart: new THREE.Vector3() };
    objet.scale.setScalar(b.taille);
    scene.add(objet);
    proies.push(p);
  };
  const viderProies = () => {
    for (const p of proies) scene.remove(p.objet);
    proies = [];
    if (gros) scene.remove(gros.objet);
    gros = null;
  };
  const semerProies = () => {
    viderProies();
    for (let i = 0; i < NB_PROIES; i++) poserProie(-3 - i * 2.8 - Math.random() * 1.4);
  };
  semerProies();

  const projeterGrain = (origine: THREE.Vector3 | null, couleur: THREE.Color, force: number) => {
    const g = grains[grainSuivant];
    const i = grainSuivant;
    grainSuivant = (grainSuivant + 1) % NB_POUSSIERES;
    if (origine) {
      const dx = origine.x - trou.position.x + (Math.random() - 0.5) * 1.6;
      const dz = origine.z - trou.position.z + (Math.random() - 0.5) * 1.6;
      g.r = Math.hypot(dx, dz);
      g.a = Math.atan2(dz, dx);
      g.h = origine.y - trou.position.y + (Math.random() - 0.3) * 1.6;
    } else {
      g.r = trou.rayon * (4 + Math.random() * 4.5);
      g.a = Math.random() * 6.283;
      g.h = (Math.random() - 0.5) * trou.rayon * 3;
    }
    g.v = 0.8 + Math.random() * 0.6;
    g.vie = true;
    couleur.toArray(pCol, i * 3);
    pGrain[i] = (5 + Math.random() * 9) * force;
  };
  const cGrain = new THREE.Color();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();

  /** Trajectoire de chute : une spirale qui s'écrase dans le plan du disque, l'objet s'étire vers le centre. */
  const placerChute = (o: THREE.Object3D, depart: THREE.Vector3, t: number, taille: number): number => {
    const c = trou.position;
    v1.copy(depart).sub(c);
    const r0 = Math.hypot(v1.x, v1.z);
    const e = Math.pow(1 - t, 0.55 + 0.35 * t);
    const r = r0 * e;
    const ang = Math.atan2(v1.z, v1.x) + (1 - e) * 2.3 + t * t * 2.6;
    o.position.set(c.x + Math.cos(ang) * r, c.y + v1.y * Math.pow(e, 0.8), c.z + Math.sin(ang) * r);
    const q = lisser(trou.rayon * 6.5, trou.rayon * 1.3, r);
    const k = 1 + q * 2.6;
    o.lookAt(c);
    const s = taille * (1 - 0.45 * q);
    o.scale.set(s / Math.sqrt(k), s / Math.sqrt(k), s * k * 0.85);
    return r;
  };

  const avaler = (b: Bouchee, annoncer: boolean) => {
    pulsation = Math.min(1.4, pulsation + 0.35 + b.taille * 0.12);
    elan = Math.min(1.2, elan + 0.1);
    son.gober(b.taille);
    if (!annoncer) return;
    partie.bouchees += 1;
    prog.stats.bouchees += 1;
    if (temps - dernierMot > 5.2 && partie.phase !== 'morceau' && !transition) {
      dernierMot = temps;
      hud.mot(b.nom, b.mots[Math.floor(Math.random() * b.mots.length)]);
    }
  };

  // ------------------------------------------------------------------ Transitions
  const assurerSuivant = (i: number): Decor => {
    if (suivant?.i === i) return suivant.decor;
    suivant?.decor.dispose();
    suivant = { i, decor: construireDecor(i, rendu.renderer, uni) };
    return suivant.decor;
  };

  const lancerTransition = (vers: number, bigbang: boolean) => {
    if (transition) finirTransition();
    const d = assurerSuivant(vers);
    suivant = null;
    const acc = Math.max(1, essai);
    transition = { t: 0, duree: (bigbang ? 15 : 8) / Math.min(acc, 4), vers: d, iVers: vers, rayonDe: trou.rayon, bigbang, bascule: false };
    if (!bigbang) {
      scene.add(d.groupe);
      d.groupe.scale.setScalar(40);
      son.dezoom();
    }
    for (const p of proies) if (p.chute === null) { p.chute = 0; p.annoncer = false; p.depart.copy(p.objet.position); }
  };

  const finirTransition = () => {
    if (!transition) return;
    const t = transition;
    transition = null;
    decor.dispose();
    const ancienne = echelleVue;
    decor = t.vers;
    echelleVue = t.iVers;
    if (!decor.groupe.parent) scene.add(decor.groupe);
    decor.groupe.scale.setScalar(1);
    decor.groupe.rotation.y = 0;
    decor.groupe.position.y = 0;
    effets.flouRadial = 0;
    effets.flash = 0;
    effets.noir = 0;
    viderProies();
    if (ancienne !== echelleVue) atelier.liberer(ancienne);
    semerProies();
  };

  const kAmb = (a: Ambiance, b: Ambiance, k: number) => {
    amb.ciel.lerpColors(a.ciel, b.ciel, k);
    amb.sol.lerpColors(a.sol, b.sol, k);
    amb.soleil.lerpColors(a.soleil, b.soleil, k);
    amb.brume.lerpColors(a.brume, b.brume, k);
    amb.soleilDir.lerpVectors(a.soleilDir, b.soleilDir, k);
    for (const c of ['hemi', 'soleilForce', 'brumePres', 'brumeLoin', 'hauteur', 'vitesse', 'lueur'] as const) amb[c] = mixer(a[c], b[c], k);
  };

  // ------------------------------------------------------------------ Interface
  const enIframe = (() => { try { return window.self !== window.top; } catch { return true; } })();
  const bluetoothAbsent = !('bluetooth' in navigator) || enIframe;
  const montrerMenu = () => {
    mode = 'menu';
    tMenuPedale = 0;
    hud.menu(prog, { simulateur: bridge.getTelemetry().source === 'simulator', bluetoothAbsent, essai, sauvegardeOk });
    hud.compteARebours(null);
  };

  const rapporter = () => {
    if (scoreRapporte || essai > 0) return;
    scoreRapporte = true;
    bridge.reportScore(Math.round(partie.gagneSeance), { masse: masseActuelle(prog), minutes: Math.round(partie.ecoule / 60) });
  };

  const demarrer = (reprendre: boolean) => {
    son.debloquer();
    const s = reprendre ? prog.seance : null;
    if (!s) prog.stats.seances += 1;
    partie = creerPartie(prog, s ? s.duree : prog.duree, s ? s.intensite : prog.intensite, hasard, s);
    prog.seance = null;
    mode = 'jeu';
    scoreRapporte = false;
    boutiqueArret = false;
    hud.fermer();
    if (s) hud.titre('On reprend', 'Tranquillement : la résistance remonte en douceur.', 3200);
    else hud.titre('Il dort encore', partie.prog.points > 0 || prog.echelle > 0 ? 'Réveille-le en douceur, cinq minutes suffisent.' : ECHELLES[0].arrivee, 4500);
  };

  const evenements: Evenement[] = [];
  const traiter = (e: Evenement) => {
    switch (e.type) {
      case 'phase':
        if (e.phase === 'digestion' && !transition) {
          hud.mot('Digestion', MOTS_DIGESTION[motIndex++ % MOTS_DIGESTION.length], 5500);
          dernierMot = temps;
          son.rot();
        } else if (e.phase === 'emballement') bridge.audio.playBoost();
        else if (e.phase === 'calme') hud.titre('Retour au calme', 'Le trou noir s’assoupit. Toi aussi, doucement.', 4200);
        break;
      case 'reveil':
        hud.titre('Il a faim', 'Échauffement terminé.', 3200);
        son.ceder();
        break;
      case 'morceauDebut': {
        const o = atelier.creer(e.morceau.id);
        scene.add(o);
        if (gros) scene.remove(gros.objet);
        gros = { objet: o, b: e.morceau, cote: Math.random() < 0.5 ? -1 : 1, chute: null, depart: new THREE.Vector3() };
        son.morceauDebut();
        break;
      }
      case 'morceauFin':
        if (gros) { gros.chute = 0; gros.depart.copy(gros.objet.position); }
        son.ceder();
        secousse = 1;
        hud.gain(`+${Math.round(e.gain).toLocaleString('fr-FR')} matière`);
        hud.mot(e.morceau.nom, e.morceau.mots[Math.floor(Math.random() * e.morceau.mots.length)], 6500);
        dernierMot = temps + 3;
        break;
      case 'morceauFuite':
        if (gros) scene.remove(gros.objet);
        gros = null;
        hud.mot(e.morceau.nom, 'Parti en douce pendant la pause. Ça repassera.');
        break;
      case 'emballementFin':
        hud.gain(`+${Math.round(e.gain).toLocaleString('fr-FR')} matière`);
        break;
      case 'upgrade': {
        const u = UPGRADES.find((x) => x.id === e.id)!;
        son.upgrade();
        if (partie.phase !== 'morceau' && !transition && essai < 10) {
          hud.mot(`${u.nom}, niveau ${e.niveau}`, u.effet, 3200);
          dernierMot = temps - 2;
        }
        break;
      }
      case 'echelle':
        lancerTransition(e.vers, false);
        hud.titre(ECHELLES[e.vers].nom, ECHELLES[e.vers].arrivee, 6500);
        sauver();
        break;
      case 'bigbang':
        lancerTransition(0, true);
        hud.titre('Il a tout mangé', 'Même le mode d’emploi.', 4200);
        sauver();
        break;
      case 'fin':
        rapporter();
        mode = 'bilan';
        prog.seance = null;
        sauver();
        hud.bilan(partie);
        break;
      default:
        break;
    }
  };

  const changerEssai = (v: number) => {
    sauver();
    essai = v;
    piloteAuto = v > 0;
    prog = charger(cle());
    partie = creerPartie(prog, prog.duree, prog.intensite, hasard);
    rechargerMonde();
    montrerMenu();
  };

  function rechargerMonde() {
    transition = null;
    suivant?.decor.dispose();
    suivant = null;
    if (prog.echelle !== echelleVue) {
      decor.dispose();
      viderProies();
      atelier.liberer(echelleVue);
      echelleVue = prog.echelle;
      decor = construireDecor(echelleVue, rendu.renderer, uni);
      scene.add(decor.groupe);
    }
    semerProies();
    effets.noir = effets.flash = effets.flouRadial = 0;
    rendu.reglerUnivers(universCourant(prog.univers));
    trou.couleur.setRGB(...universCourant(prog.univers).disque);
  }

  const hud = creerHud(conteneur, {
    demarrer,
    regler: (d, i) => {
      prog.duree = d;
      prog.intensite = i;
      sauver();
      montrerMenu();
      // Le joueur est en train de choisir : on lui laisse le temps.
      tMenuPedale = -6;
    },
    essai: changerEssai,
    acheter: (id) => {
      if (acheter(prog, id)) {
        son.upgrade();
        pulsation = 1;
        hud.boutique(prog);
        sauver();
      }
    },
    auto: (v) => { prog.upgradesAuto = v; hud.boutique(prog); sauver(); },
    passer: () => { passerEchauffement(partie, evenements); vider(); },
    calmer: () => { demanderCalme(partie, evenements); vider(); },
    finir: () => { terminer(partie, evenements); vider(); },
    menu: montrerMenu,
    effacer: () => {
      const { upgradesAuto, duree, intensite } = prog;
      prog = { ...progressionNeuve(), upgradesAuto, duree, intensite };
      sauvegardeOk = enregistrer(cle(), prog);
      partie = creerPartie(prog, duree, intensite, hasard);
      rechargerMonde();
      montrerMenu();
    },
  });

  function vider() {
    while (evenements.length) traiter(evenements.shift()!);
  }

  // ------------------------------------------------------------------ Commande
  const commande: Commande = { ratio: 0, cadence: 0, watts: 0, pedale: false };
  const lireCommande = () => {
    if (piloteAuto) {
      const libre = partie.phase === 'emballement';
      commande.ratio = (libre ? 0.85 : partie.consigne) * (1 + Math.sin(temps * 1.3) * 0.02);
      commande.cadence = (libre ? 98 : 86) + Math.sin(temps * 0.4) * 1.5;
      commande.watts = commande.ratio * bridge.getProfile().ftp;
      commande.pedale = true;
      return;
    }
    const t = bridge.getTelemetry();
    commande.ratio = Math.max(0, t.ftpRatio);
    commande.cadence = t.cadence;
    commande.watts = t.fastPower;
    // Certains capteurs n'envoient pas la cadence : les watts suffisent alors.
    commande.pedale = t.fastPower > 18 && (t.cadence === 0 || t.cadence >= 25);
  };

  // ------------------------------------------------------------------ Boucle
  const image = (dt: number, dtReel: number) => {
    lireCommande();

    // --- Règles ---
    if (mode === 'jeu' && !pause) {
      const facteur = Math.max(1, essai);
      // Le temps de jeu suit l'horloge réelle, même si l'affichage saccade.
      let reste = Math.min(dtReel, 1.5) * facteur;
      while (reste > 1e-4 && mode === 'jeu') {
        const pasT = Math.min(0.25, reste);
        reste -= pasT;
        avancer(partie, commande, pasT, evenements);
        vider();
      }
      effort.demander(effortVoulu(partie));

      if (!commande.pedale && partie.arretSec > 4 && !boutiqueArret && !hud.boutiqueOuverte() && mode === 'jeu') {
        boutiqueArret = true;
        hud.boutique(prog, MOTS_ARRET[motIndex++ % MOTS_ARRET.length]);
      } else if (commande.pedale && boutiqueArret) {
        boutiqueArret = false;
        hud.boutique(null);
      }
      horlogeSauve += dtReel;
      if (horlogeSauve > 5) {
        horlogeSauve = 0;
        sauver();
      }
      // On prépare le décor suivant à l'avance, pendant une phase calme.
      const p = progresEchelle(prog);
      const iSuiv = (prog.echelle + 1) % ECHELLES.length;
      if (!transition && p > 0.55 && suivant?.i !== iSuiv && partie.phase !== 'morceau') assurerSuivant(iSuiv);
      if (!transition && p > 0.7) atelier.preparer(iSuiv);
      if (!transition && p < 0.5) atelier.preparer(prog.echelle);
    } else {
      effort.demander({ kind: 'free' });
      if (mode === 'menu') {
        // Départ sans toucher l'écran, seulement avec un vrai home trainer : le simulateur pédale tout le temps.
        const vrai = commande.pedale && essai === 0 && bridge.getTelemetry().source === 'bluetooth';
        if (vrai) tMenuPedale += dtReel;
        else if (tMenuPedale > 0) tMenuPedale = 0;
        hud.compteARebours(vrai ? 6 - tMenuPedale : null);
        if (tMenuPedale > 6) demarrer(prog.seance !== null);
      }
    }

    // --- Horloges visuelles ---
    const actif = mode === 'jeu' ? !pause && commande.pedale : true;
    temps += dt;
    uni.uTemps.value = temps;
    trou.temps += dt * (0.5 + 0.7 * borne(commande.ratio, 0, 1.3) + (partie.phase === 'emballement' ? 1 : 0));

    // --- Transition d'échelle ---
    const eveil = mode === 'menu' ? 0.75 : partie.phase === 'echauffement' ? lisser(0, 1, partie.phaseT / partie.phaseDuree) : 1;
    let rayonVise = mixer(0.58, 2.15, Math.pow(progresEchelle(prog), 0.8)) * (1 + Math.min(0.12, prog.niveaux.horizon * 0.006)) * mixer(0.62, 1, eveil);
    let forceMaree = 1;
    if (transition) {
      const t = transition;
      t.t += dt;
      const k = borne(t.t / t.duree, 0, 1);
      if (!t.bigbang) {
        const e = lisser(0.06, 0.94, k);
        const sA = Math.exp(-Math.log(70) * e);
        decor.groupe.scale.setScalar(sA);
        decor.groupe.rotation.y = e * e * 1.6;
        decor.groupe.position.y = 0.07 * sA;
        const sB = Math.exp(Math.log(40) * (1 - e));
        t.vers.groupe.scale.setScalar(sB);
        t.vers.groupe.rotation.y = -(1 - e) * 0.5;
        dome.regler(decor.ciel.texture, t.vers.ciel.texture, lisser(0.3, 0.75, k));
        kAmb(decor.ambiance, t.vers.ambiance, lisser(0.3, 0.8, k));
        effets.flouRadial = Math.sin(Math.PI * lisser(0, 1, k)) * 0.09;
        rayonVise = mixer(t.rayonDe * (1 + 0.35 * Math.sin(Math.min(1, k * 2.2) * Math.PI)), rayonVise, lisser(0.35, 0.95, k));
        trou.rayon = rayonVise;
        forceMaree = 1 + Math.sin(Math.PI * k) * 0.6;
        t.vers.maj(dt, temps, defile);
        if (k >= 1) finirTransition();
      } else {
        // Big Bang : tout s'effondre, silence, puis éclair.
        const chute = lisser(0, 0.36, k);
        decor.groupe.scale.setScalar(Math.max(0.004, 1 - chute * 0.996));
        decor.groupe.rotation.y = chute * chute * 4;
        forceMaree = 1 + chute * 3;
        effets.flouRadial = chute * 0.45 * (1 - lisser(0.5, 0.56, k));
        effets.noir = lisser(0.3, 0.4, k) * (1 - lisser(0.52, 0.535, k));
        rayonVise = mixer(t.rayonDe, t.rayonDe * 2.4, chute);
        if (k > 0.52 && !t.bascule) {
          t.bascule = true;
          son.bigbang();
          secousse = 1.5;
          decor.groupe.visible = false;
          scene.add(t.vers.groupe);
          rendu.reglerUnivers(universCourant(prog.univers));
          trou.couleur.setRGB(...universCourant(prog.univers).disque);
          const u = universCourant(prog.univers);
          hud.titre('Big Bang', `${u.nom}. ${u.description} Bonus permanent : gains ×${(1 + prog.graines * 0.5).toLocaleString('fr-FR')}.`, (t.duree * 0.42 + 2) * 1000);
          for (let i = 0; i < NB_POUSSIERES; i++) {
            cGrain.setHSL(Math.random(), 0.8, 0.6);
            projeterGrain(null, cGrain, 2.4);
          }
        }
        if (t.bascule) {
          const e = lisser(0.52, 1, k);
          effets.flash = Math.pow(1 - lisser(0.53, 0.78, k), 1.6);
          effets.flouRadial = (1 - lisser(0.52, 0.85, k)) * 0.8;
          t.vers.groupe.scale.setScalar(Math.max(0.02, e));
          dome.regler(t.vers.ciel.texture, t.vers.ciel.texture, 0);
          kAmb(t.vers.ambiance, t.vers.ambiance, 1);
          rayonVise = mixer(0.12, 0.58, e);
          trou.rayon = rayonVise;
          t.vers.maj(dt, temps, defile);
        } else dome.regler(decor.ciel.texture, decor.ciel.texture, 0);
        if (k >= 1) finirTransition();
      }
    } else {
      dome.regler(decor.ciel.texture, decor.ciel.texture, 0);
      kAmb(decor.ambiance, decor.ambiance, 1);
    }

    // --- Trou noir ---
    pulsation = Math.max(0, pulsation - dt * 1.9);
    trou.rayon = amortir(trou.rayon, rayonVise, transition ? 6 : 1.6, dt);
    const palp = 1 + pulsation * 0.07 + Math.sin(temps * 1.4) * 0.008;
    const emb = partie.phase === 'emballement' && mode === 'jeu' ? 1 : 0;
    const morc = partie.phase === 'morceau' && mode === 'jeu' ? 1 : 0;
    const eclatVise = (mode === 'jeu' && !commande.pedale ? 0.32 : mixer(0.22, 0.62, eveil) + borne(commande.ratio, 0, 1.2) * 0.3) + emb * 1.05 + pulsation * 0.35;
    trou.eclat = amortir(trou.eclat, eclatVise, 3, dt);
    trou.etendue = amortir(trou.etendue, 2.55 + Math.min(0.75, prog.niveaux.disque * 0.05) + emb * 0.5, 2, dt);
    const jetsVises = Math.min(0.1, prog.niveaux.jets * 0.02) + emb * 0.6 + (secousse > 0.3 ? 0.8 : 0);
    trou.jets = amortir(trou.jets, mode === 'menu' ? 0 : jetsVises * eveil, 2.5, dt);
    trou.normale.set(0.24 * Math.sin(temps * 0.13 + 1), 1, 0.16 + 0.07 * Math.cos(temps * 0.17));
    const rayonBase = trou.rayon;
    const yBase = amb.hauteur + rayonBase * 1.5;
    // Il serpente sur sa route, d'autant plus qu'il va vite.
    const louvoie = 0.12 + (calme ? 0 : Math.min(1, allure) * 0.4);
    trou.position.set(Math.sin(temps * 0.31) * louvoie, yBase + Math.sin(temps * 0.8) * 0.06, 0);
    uni.uR.value = rayonBase;
    uni.uForce.value = forceMaree * (1 + Math.min(0.5, prog.niveaux.attraction * 0.03));
    uni.uSillage.value = rayonBase * 1.5 + 0.25;

    // --- Défilement ---
    const vVisee = !actif ? 0 : mode === 'menu' ? ALLURE.menu : amb.vitesse * (ALLURE.base + ALLURE.gain * borne(commande.ratio, 0, 1.15))
      * (morc ? ALLURE.morceau : 1) * (emb ? ALLURE.emballement : 1) * (transition ? ALLURE.transition : 1) * (1 + elan * ALLURE.elan);
    elan = Math.max(0, elan - dt * 0.4);
    vitesse = amortir(vitesse, vVisee, 2.2, dt);
    allure = borne(vitesse / (amb.vitesse * ALLURE.repere), 0, 2);
    const pasDefile = vitesse * dt * (essai >= 10 ? 1.2 : 1);
    defile += pasDefile;
    uni.uDefile.value = defile;
    decor.maj(dt, temps, defile);

    // --- Proies ---
    const intervalle = 1.5 / (1 + Math.min(0.8, prog.niveaux.attraction * 0.04));
    if (!transition && actif && mode === 'jeu' && partie.faim > intervalle) {
      let choix: Proie | null = null;
      let dMin = 13 + trou.rayon * 4;
      for (const p of proies) {
        if (p.chute !== null || p.z > 1.5) continue;
        const d = Math.hypot(p.x, p.z);
        if (d < dMin) { dMin = d; choix = p; }
      }
      if (choix) {
        partie.faim = Math.min(partie.faim - intervalle, intervalle);
        choix.chute = 0;
        choix.annoncer = true;
        choix.depart.copy(choix.objet.position);
      }
    }
    for (let i = proies.length - 1; i >= 0; i--) {
      const p = proies[i];
      if (p.chute === null) {
        p.z += pasDefile;
        p.rot += p.vr * dt;
        const nait = lisser(Z_LOIN - 4, Z_LOIN + 5, p.z);
        p.objet.position.set(p.x, p.y + (spatial() ? Math.sin(temps * 0.6 + p.rot) * 0.15 : 0), p.z);
        p.objet.rotation.set(spatial() ? 0.25 : 0, p.rot, 0);
        p.objet.scale.setScalar(p.b.taille * Math.max(0.001, nait));
        // Trop près : il tombe tout seul, sans commentaire.
        if (Math.hypot(p.x, p.z) < trou.rayon * 2.1 + p.b.taille * 0.3 && actif) { p.chute = 0.12; p.annoncer = mode === 'jeu'; p.depart.copy(p.objet.position); }
        if (p.z > distCam + 2) { scene.remove(p.objet); proies.splice(i, 1); }
      } else {
        if (actif || transition) p.chute += dt / 1.05;
        const r = placerChute(p.objet, p.depart, Math.min(1, p.chute), p.b.taille);
        if (Math.random() < 0.5) { cGrain.setRGB(1, 0.75, 0.45).multiplyScalar(0.8); projeterGrain(p.objet.position, cGrain, 0.8); }
        if (p.chute >= 1 || r < trou.rayon * 0.55) {
          scene.remove(p.objet);
          proies.splice(i, 1);
          avaler(p.b, p.annoncer);
        }
      }
    }
    if (!transition && proies.length < NB_PROIES) {
      const zMin = proies.reduce((m, p) => Math.min(m, p.z), 0);
      if (zMin > Z_LOIN + 2.8) poserProie(Z_LOIN - 2);
    }

    // --- Gros morceau ---
    if (gros) {
      const o = gros.objet;
      if (gros.chute === null) {
        const pr = partie.phase === 'morceau' ? partie.morceauProgres : 1;
        const arrivee = lisser(0, 0.1, pr);
        const taille = gros.b.taille;
        // À côté du trou noir, jamais derrière : on doit le voir s'étirer.
        const ecart = mixer(1.45, 1, Math.pow(pr, 1.3));
        const haut = rendu.taille().h > rendu.taille().l;
        const x = (haut ? trou.rayon * 0.9 + taille * 0.18 : trou.rayon * 2.5 + taille * 0.62) * ecart * gros.cote;
        const z = mixer(-40, haut ? -(trou.rayon * 2.6 + taille * 0.5) * ecart : -trou.rayon * 0.7 - taille * 0.2, arrivee);
        const trem = pr * 0.09;
        const y = (spatial() ? trou.position.y + (haut ? trou.rayon * 2 : 0.5) : echelleVue === 3 ? 0.5 : 0) + (haut && !spatial() ? trou.rayon * (1.6 + pr * 1.6) : 0);
        o.position.set(x + Math.sin(temps * 31) * trem, y + Math.abs(Math.sin(temps * 27)) * trem + (spatial() ? 0 : pr * pr * 0.9), z);
        o.rotation.set(spatial() ? 0.25 : 0, spatial() ? temps * 0.16 : 0.5 + Math.sin(temps * 23) * trem * 0.5, spatial() ? 0 : pr * pr * 0.3 * gros.cote);
        o.scale.setScalar(gros.b.taille * mixer(0.2, 1, arrivee));
        const n = actif ? 2 : 0;
        for (let k = 0; k < n; k++) {
          v2.copy(o.position);
          v2.y += (spatial() ? 0 : gros.b.taille * 0.35) + (Math.random() - 0.5) * gros.b.taille * 0.6;
          v2.x += (Math.random() - 0.5) * gros.b.taille * 0.7;
          cGrain.setRGB(1, 0.55 + Math.random() * 0.4, 0.3).multiplyScalar(0.6 + pr);
          projeterGrain(v2, cGrain, 1.1);
        }
      } else {
        gros.chute += dt / 1.5;
        const r = placerChute(o, gros.depart, Math.min(1, gros.chute), gros.b.taille);
        if (gros.chute >= 1 || r < trou.rayon * 0.5) {
          scene.remove(o);
          pulsation = 1.6;
          elan = 1.2;
          secousse = 1.1;
          son.gober(6);
          gros = null;
        }
      }
    }

    // Le décor s'écarte pour laisser voir le gros morceau.
    const dg = uni.uDegage.value;
    if (gros && gros.chute === null) { dg.x = gros.objet.position.x; dg.y = gros.objet.position.z + gros.b.taille * 0.5; }
    dg.z = amortir(dg.z, gros && echelleVue < 4 ? gros.b.taille * 1.15 + 1 : 0, 2.5, dt);

    // --- Poussières ---
    if (actif && Math.random() < dt * (10 + commande.ratio * 45 + emb * 60)) {
      cGrain.copy(trou.couleur).lerp(new THREE.Color(1, 1, 1), Math.random() * 0.5).multiplyScalar(0.7);
      projeterGrain(null, cGrain, 1);
    }
    for (let i = 0; i < NB_POUSSIERES; i++) {
      const g = grains[i];
      if (!g.vie) { pPos[i * 3 + 1] = -999; continue; }
      const rel = trou.rayon / Math.max(g.r, 0.05);
      g.r -= dt * g.v * (0.9 + 5.5 * rel) * (0.8 + allure * 0.7) * (actif ? 1 : 0.15);
      g.a += dt * g.v * 2.6 * Math.pow(rel, 1.2) * (actif ? 1 : 0.2);
      g.h *= 1 - Math.min(1, dt * 1.1);
      if (g.r < trou.rayon * 0.9) { g.vie = false; continue; }
      pPos[i * 3] = trou.position.x + Math.cos(g.a) * g.r;
      pPos[i * 3 + 1] = trou.position.y + g.h;
      pPos[i * 3 + 2] = trou.position.z + Math.sin(g.a) * g.r;
    }
    for (const c of ['position', 'teinte', 'grain'] as const) geoPouss.getAttribute(c).needsUpdate = true;

    // --- Caméra ---
    const { l, h } = rendu.taille();
    const portrait = h > l;
    // L'angle s'ouvre avec la vitesse et la caméra se rapproche : le trou noir garde sa taille, les bords filent.
    const fovRepos = portrait ? 58 : 46;
    const ouverture = mode === 'jeu' ? borne(allure - 0.35, 0, 1.4) * (calme ? 5 : portrait ? 11 : 15) : 0;
    fov = amortir(fov, fovRepos + ouverture, 2.4, dt);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const rapproche = Math.tan((fovRepos * Math.PI) / 360) / Math.tan((fov * Math.PI) / 360);
    uni.uPoint.value = (h * 0.0165) / Math.tan((fov * Math.PI) / 360) * 0.045 * 1.25;
    secousse = Math.max(0, secousse - dt * 1.3);
    azimut = Math.sin(temps * 0.075) * 0.3;
    const dVisee = (6.2 + trou.rayon * 5.6 + morc * 2.4) * (portrait ? 1.42 : 1);
    distCam = amortir(distCam, dVisee, 1.4, dt);
    const elev = (spatial() ? 0.27 : 0.3) - (mode === 'jeu' ? Math.min(1.2, allure) * 0.09 : 0);
    const dCam = distCam * rapproche;
    camera.position.set(
      Math.sin(azimut) * Math.cos(elev) * dCam,
      trou.position.y + Math.sin(elev) * dCam,
      Math.cos(azimut) * Math.cos(elev) * dCam,
    );
    if (!calme && actif && mode === 'jeu') {
      // Léger balancement au rythme des jambes, et vibration quand ça va très vite.
      phasePedale += dt * (commande.cadence || 80) / 60 * Math.PI * 2;
      camera.position.x += Math.sin(phasePedale) * 0.035 * Math.min(1, allure);
      camera.position.y += Math.cos(phasePedale * 2) * 0.02 * Math.min(1, allure);
    }
    const tr = secousse * secousse * 0.22 + (calme ? 0 : Math.max(0, allure - 1.1) * 0.022);
    camera.position.x += (Math.random() - 0.5) * tr;
    camera.position.y += (Math.random() - 0.5) * tr;
    // Au menu et au bilan, le trou noir se décale pour laisser la place au texte.
    decalage = amortir(decalage, mode === 'jeu' ? 0 : portrait ? 0.24 : 0.25, 2.5, dtReel);
    if (decalage > 0.002) camera.setViewOffset(l, h, portrait ? 0 : -l * decalage, portrait ? -h * decalage : 0, l, h);
    else if (camera.view?.enabled) camera.clearViewOffset();
    camera.lookAt(0, trou.position.y + (portrait ? -0.05 : 0.06) * dCam + morc * trou.rayon * 0.4, 0);
    if (!calme && mode === 'jeu') camera.rotateZ(-Math.cos(temps * 0.31) * 0.028 * Math.min(1.3, allure));
    soleil.target.position.set(0, 0, 0);

    // --- Lumières ---
    hemi.color.copy(amb.ciel);
    hemi.groundColor.copy(amb.sol);
    hemi.intensity = amb.hemi;
    soleil.color.copy(amb.soleil);
    soleil.intensity = amb.soleilForce;
    soleil.position.copy(amb.soleilDir).multiplyScalar(50);
    brume.color.copy(amb.brume);
    brume.near = amb.brumePres;
    brume.far = amb.brumeLoin;
    lampe.position.copy(trou.position);
    lampe.color.copy(trou.couleur);
    lampe.intensity = trou.eclat * amb.lueur * 26 * trou.rayon;
    lampe.distance = 12 + trou.rayon * 10;
    son.ambiance(borne(commande.ratio, 0, 1), echelleVue, morc * partie.morceauProgres, mode === 'jeu' && actif, allure);
    filets.regler(allure, amb.brume, (mode === 'jeu' ? (spatial() ? 1.1 : 0.7) : 0.2) * (transition ? 0.4 : 1), spatial(), l, h);
    if (!transition) {
      // Flou de fuite : seulement quand ça va vraiment vite, et pas sur les téléphones à la peine.
      effets.flouRadial = mode === 'jeu' && !calme && rendu.qualite() >= 2 ? borne((allure - 1) * 0.03, 0, 0.022) : 0;
    }

    trou.rayon = rayonBase * palp;
    rendu.dessiner(trou);
    trou.rayon = rayonBase;

    horlogeHud -= dtReel;
    if (horlogeHud <= 0 && mode === 'jeu') {
      horlogeHud = 0.12;
      const tel = bridge.getTelemetry();
      hud.maj(partie, commande.watts, commande.cadence, bridge.getProfile().ftp,
        piloteAuto ? { phase: 'active', watts: null } : { phase: tel.effortPhase, watts: tel.ergWatts });
    }
  };

  montrerMenu();
  if (param.pilote) demarrer(prog.seance !== null);

  let raf = 0;
  let detruit = false;
  let dernier = performance.now();
  const boucle = (n: number) => {
    if (detruit) return;
    raf = requestAnimationFrame(boucle);
    const dtReel = Math.max(0, (n - dernier) / 1000);
    dernier = n;
    // La coquille met en pause ; le menu, lui, reste vivant.
    pause = bridge.isPaused() && mode === 'jeu';
    rendu.mesurer(dtReel);
    image(pause ? 0 : Math.min(0.08, dtReel), dtReel);
  };
  raf = requestAnimationFrame(boucle);

  // Aide aux essais automatiques (uniquement avec les paramètres d'adresse).
  if (param.vitesse !== null || param.pilote) {
    (window as unknown as Record<string, unknown>).__trounoir = {
      etat: () => ({
        mode, phase: partie.phase, echelle: prog.echelle, univers: prog.univers, progres: progresEchelle(prog), ecoule: partie.ecoule,
        transition: transition ? transition.t / transition.duree : null, qualite: rendu.qualite(),
        memoire: { ...rendu.renderer.info.memory }, programmes: rendu.renderer.info.programs?.length, enfants: scene.children.length,
        allure, defile, temps,
      }),
      vitesse: (v: number) => { essai = Math.max(1, v); },
      progres: (v: number) => { prog.points = ECHELLES[prog.echelle].cout * Math.pow(1.3, prog.univers) * v; },
      phase: (p: Partie['phase']) => {
        partie.phase = 'croisiere';
        partie.phaseT = 1e6;
        partie.cycle = p === 'morceau' ? 1 : p === 'emballement' ? 4 : p === 'digestion' ? 2 : 0;
      },
    };
  }

  return {
    dispose: () => {
      detruit = true;
      cancelAnimationFrame(raf);
      sauver();
      rapporter();
      document.removeEventListener('visibilitychange', cacher);
      window.removeEventListener('pagehide', sauver);
      effort.relacher();
      hud.dispose();
      son.dispose();
      viderProies();
      transition?.vers.dispose();
      suivant?.decor.dispose();
      decor.dispose();
      atelier.dispose();
      dome.dispose();
      matObjets.dispose();
      matPouss.dispose();
      geoPouss.dispose();
      filets.dispose();
      rendu.dispose();
      relacherStyle();
      if (!posAvant || posAvant === 'static') conteneur.style.position = posAvant;
    },
    // « Recommencer » ramène au choix de séance ; la progression n'est jamais effacée ici.
    restart: () => {
      sauver();
      rapporter();
      montrerMenu();
    },
  };
}
