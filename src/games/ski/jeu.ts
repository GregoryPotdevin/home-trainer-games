import * as THREE from 'three';
import type { GameBridge, MountedGame } from '../../core/types';
import { bosse, hauteurBosse } from './balisage';
import { ecartFantome, ecartRivaux, RIVAUX, zFantome, Z_ARRIVEE } from './course';
import {
  abscisse, avancer, consigne, demande, DUREE_AVALANCHE, DUREES, effortFort, ELAN_RELANCE, ELAN_SPRINT, heure, niveauSommet, nouvelleSeance,
  passer, possede, prochain, propositions, rentrer, stationNeuve, Z_TREMPLIN, type Evenement, type Seance, type Station,
} from './logique';
import { amortir, axePiste, borne, lisser, mixer, Sol } from './relief';
import { X_SIEGE } from './remontees';
import { creerRendu, NIVEAU_MAX, type Rendu } from './rendu';
import { Resistance } from './resistance';
import { ecrireStation, lireStation, oublierSeance, seanceEnAttente, stockageRefuse, type Terrain } from './sauvegarde';
import './ski.css';
import { Son } from './son';
import { NOMS_PISTES, NOMS_SOMMETS, PROJETS, SOMMETS } from './station';

const nb = (v: number) => Math.round(v).toLocaleString('fr-FR');
const horloge = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

const chrono = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')},${Math.floor((s * 10) % 10)}`;
const ecartTexte = (s: number) => `${s < 0 ? '−' : '+'}${Math.abs(s).toFixed(1).replace('.', ',')} s`;
const RANGS = ['1er', '2e', '3e', '4e'];

/** Réglages d'essai, lus dans l'adresse : ?ski_achats=8&ski_saut=400&ski_heure=0.9&ski_qualite=3&ski_plan=2 */
function lireEssai() {
  const q = new URLSearchParams(location.search);
  const n = (k: string) => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : null);
  return { achats: n('ski_achats'), saut: n('ski_saut'), heure: n('ski_heure'), qualite: n('ski_qualite'), plan: n('ski_plan'), r: n('ski_r') };
}

const GABARIT = `
  <div class="sk-vitesse"></div><div class="sk-voile"></div>
  <div class="sk-hud" hidden>
    <div class="sk-caisse"><strong></strong><span></span><i><b></b></i></div>
    <div class="sk-coin sk-g"><strong></strong><span></span></div>
    <div class="sk-coin sk-d"><strong></strong><span></span></div>
    <div class="sk-titre" role="status"><strong></strong><span></span></div>
    <button type="button" class="sk-suite" hidden>Passer ›</button>
  </div>
  <div class="sk-arret" hidden></div>
  <div class="sk-ecran" hidden></div>
  <div class="sk-plan" hidden></div>
  <div class="sk-charge"><span>On dame les pistes…</span><i><b></b></i></div>`;

/** Points de vue du télésiège : azimut (0 = devant, vers l'amont), hauteur, distance. */
const VUES = [
  { az: 0.62, el: 0.2, d: 6.6 },
  { az: 1.25, el: 0.24, d: 8 },
  { az: 0.28, el: 0.42, d: 12 },
  { az: 1.5, el: 0.1, d: 6.4 },
  { az: 0.85, el: 0.4, d: 13 },
  { az: 0.95, el: -0.12, d: 5.6 },
];

export function monterSki(hote: HTMLElement, bridge: GameBridge): MountedGame {
  const racine = document.createElement('div');
  racine.className = 'sk';
  racine.innerHTML = GABARIT;
  hote.append(racine);
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => racine.querySelector<T>(s)!;
  const hud = $('.sk-hud');
  const ecran = $('.sk-ecran');
  const plan = $('.sk-plan');
  const arret = $('.sk-arret');
  const titre = $('.sk-titre');
  const voile = $('.sk-voile');
  const bords = $('.sk-vitesse');
  const suite = $<HTMLButtonElement>('.sk-suite');

  const essai = lireEssai();
  const sol = new Sol();
  const son = new Son(() => bridge.getProfile().soundEnabled);
  const resistance = new Resistance(bridge);
  let R: Rendu | null = null;
  let mort = false;
  let raf = 0;

  const source = (): Terrain => (bridge.getTelemetry().source === 'bluetooth' ? 'reel' : 'sim');
  let terrain: Terrain = source();
  let st: Station = lireStation(terrain);
  let se: Seance | null = null;
  let mode: 'accueil' | 'jeu' | 'bilan' = 'accueil';
  /** Coupure Bluetooth puis suite en simulation : on joue, mais on n'écrit plus dans la vraie station. */
  let suspendu = false;

  const sauver = () => {
    if (!suspendu) ecrireStation(terrain, st, se);
  };

  /* ---------- État de l'image ---------- */
  const vz = { v: 0 };
  let elan = 0;
  let tArret = 0;
  let enArret = false;
  let temps = 0;
  let chaine = 0;
  let allure = 0;
  let kmh = 0;
  let secousse = 0;
  let tSauve = 0;
  let tHud = 0;
  let dernierBip = 0;
  let chantier: { id: string; t: number } | null = null;
  let vue = essai.plan ?? 0;
  let tVue = 0;
  let pylone = 0;
  let retourAvalanche = 0;
  let feu = 0;
  let place = 0;
  let tTete = 0;
  let resultat: { titre: string; mot: string } | null = null;
  let coupe = true;
  const P = new THREE.Vector3();
  const avantP = new THREE.Vector3();
  const vitesse = new THREE.Vector3();
  const cam = new THREE.Vector3(0, 60, -160);
  const vise = new THREE.Vector3();
  const camVers = new THREE.Vector3();
  const viseVers = new THREE.Vector3();
  const camAvant = new THREE.Vector3();
  const vCam = new THREE.Vector3();
  const derive = new THREE.Vector3();
  const vent = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Color();
  let fov = 60;
  let az = VUES[0].az;
  let el = 0.2;
  let recul = 9;
  let capX = 0;

  /* ---------- Messages ---------- */
  let tTitre = 0;
  const dire = (t: string, s = '', duree = 4, alerte = false) => {
    titre.classList.toggle('alerte', alerte);
    titre.children[0].textContent = t;
    titre.children[1].textContent = s;
    titre.classList.add('on');
    tTitre = duree;
  };

  const evenement = (e: Evenement) => {
    if (!se) return;
    switch (e.k) {
      case 'etape':
        chantier = null;
        place = 0;
        coupe = e.type === 'montee';
        if (coupe) voile.style.opacity = '1';
        R?.vie.preparer(se.etape);
        R?.traces.vider();
        if (e.type === 'montee') {
          tVue = 0;
          vue = 0;
          if (resultat) dire(resultat.titre, resultat.mot, 6, true);
          else if (e.derniere) dire('Dernière montée', 'Après, on rentre aux flambeaux.', 5);
          else dire('On remonte', `Direction ${NOMS_SOMMETS[niveauSommet(st)]}.`, 4);
          resultat = null;
        } else if (e.type === 'flambeaux') {
          son.cloche();
          dire('Tour d’honneur', 'Aux flambeaux, tout doux, jusqu’au village.', 6);
        } else {
          son.depart();
          const a = se.etape.course?.avance ?? 0;
          dire('Partez !', a >= 1 ? `Montée régulière : ${Math.round(a)} s d’avance.` : `Piste des ${NOMS_PISTES[se.etape.piste]}.`, 3.5, true);
        }
        sauver();
        break;
      case 'gare':
        R?.lignes.gare(e.z);
        break;
      case 'achat':
        if (e.projet.id === 'skis') {
          equiper();
          son.carillon(true);
          dire(e.projet.nom, e.projet.mot, 5.2);
          sauver();
          break;
        }
        chantier = { id: e.projet.id, t: 0 };
        voile.style.opacity = '1';
        coupe = true;
        R?.village.regler(st.achats, e.projet.id);
        equiper();
        son.carillon(true);
        dire(e.projet.nom, e.projet.mot, 5.2);
        sauver();
        break;
      case 'annonceCourse':
        dire(`Course : piste des ${NOMS_PISTES[e.piste]}`, e.record ? `Ton meilleur temps : ${chrono(e.record)}. Le fantôme bleu, c’est toi.` : `Contre ${RIVAUX.join(', ').replace(/, ([^,]*)$/, ' et $1')}.`, 8);
        break;
      case 'annonceRelance':
        dire('Relance bientôt', 'Quelques secondes, avant le saut.', 3);
        break;
      case 'relance':
        son.compte(true);
        dire('Relance !', '', 2.5, true);
        break;
      case 'arrivee':
        resultat = { titre: `${RANGS[e.place - 1]} en ${chrono(e.temps)}`, mot: e.record ? (e.ecart === null ? 'Premier temps enregistré ici.' : `Record battu : ${ecartTexte(e.ecart)}`) : e.ecart !== null ? `À ${ecartTexte(e.ecart).slice(1)} de ton record. ${nb(e.gain)} €.` : `${nb(e.gain)} € de prime.` };
        dire(resultat.titre, resultat.mot, 6, true);
        son.carillon(e.place === 1 || e.record);
        if (e.place === 1) for (let i = 0; i < 4; i++) R?.vie.fusee(P.x - 30 + i * 20, P.y + 34 + (i % 2) * 14, 20 - i * 9);
        break;
      case 'annonceSprint':
        dire('Sprint bientôt', 'Le grand tremplin approche.', 5);
        break;
      case 'sprint':
        son.compte(true);
        dire('Sprint !', 'Plus tu pousses, plus tu voles.', 5, true);
        break;
      case 'envol':
        if (e.grand) titre.classList.remove('on');
        break;
      case 'reception': {
        secousse = e.grand ? 1 : 0.35;
        son.reception(e.grand ? 1 : 0.3);
        if (e.grand) {
          dire(`${Math.round(e.longueur)} mètres`, e.record ? 'Ton record !' : 'Le public applaudit.', 4, true);
          son.carillon(e.record);
        }
        if (R) {
          for (let i = 0; i < (e.grand ? 60 : 16); i++) {
            const a = Math.random() * 6.283;
            const f = (e.grand ? 5 : 2.6) * (0.4 + Math.random());
            R.poudre.jeter(P.x, P.y + 0.2, P.z, Math.cos(a) * f, 1 + Math.random() * 3, Math.sin(a) * f - vz.v * 0.6, 0.9 + Math.random() * 0.8, 0.35, 1.7, 0.75);
          }
        }
        break;
      }
      case 'annonceAvalanche':
        son.compte(false);
        dire('Ça craque là-haut', 'Avalanche dans un instant : une minute à pousser.', 9);
        break;
      case 'avalanche':
        son.compte(true);
        retourAvalanche = 4.5;
        dire('Avalanche !', 'Tiens-la à distance.', 5, true);
        break;
      case 'finAvalanche':
        dire(e.reussite > 0.75 ? 'Semée !' : 'Enneigé jusqu’au bonnet', `${nb(e.gain)} € de plus. Souffle.`, 5);
        son.carillon(e.reussite > 0.75);
        break;
      case 'fin':
        finir();
        break;
    }
  };

  /** Met la montagne en accord avec les achats. */
  const equiper = () => {
    if (!R) return;
    const f = SOMMETS[niveauSommet(st)] + 160;
    if (!se?.etape.arrivee) R.lignes.regler(f, possede(st, 'cabine'));
    else R.lignes.regler(se.etape.arrivee, possede(st, 'cabine'));
    R.habiller(possede(st, 'skis'));
    R.vie.ouvrir([true, possede(st, 'piste1'), possede(st, 'piste2')]);
  };

  /* ---------- Écrans ---------- */
  function accueil() {
    mode = 'accueil';
    se = null;
    suspendu = false;
    terrain = source();
    st = lireStation(terrain);
    if (essai.achats !== null && !st.achats.length) st.achats = PROJETS.slice(0, essai.achats).map((p) => p.id);
    chantier = null;
    coupe = true;
    hud.hidden = arret.hidden = plan.hidden = true;
    enArret = false;
    hud.classList.remove('pause');
    R?.village.regler(st.achats);
    R?.vie.preparer(null);
    R?.traces.vider();
    equiper();
    resistance.demander({ kind: 'free' });
    dessinerAccueil();
  }
  function dessinerAccueil() {
    const attente = seanceEnAttente(terrain);
    const p = prochain(st);
    ecran.innerHTML = `
      <h1>La station <br>de ski</h1>
      <div class="sk-vide"></div>
      <p class="sk-note">${
        st.achats.length
          ? `${st.achats.length} ouvertures sur ${PROJETS.length}. ${p ? `Prochain chantier : ${p.nom}.` : 'Tout est construit, et c’est chez toi.'}`
          : 'Pédale pour faire tourner le télésiège, puis redescends à fond contre trois rivaux.'
      }${terrain === 'sim' ? ' Simulateur : station d’essai.' : ''}</p>
      <div class="sk-durees" role="group" aria-label="Durée de la séance">${DUREES.map(
        (d) => `<button type="button" data-d="${d}" aria-pressed="${st.duree === d}">${d ? `${d}${d === 20 ? ' min' : ''}` : 'Libre'}</button>`,
      ).join('')}</div>
      <button type="button" class="sk-fort" data-a="partir">${attente ? 'Reprendre la séance' : 'Au télésiège'}</button>
      <div class="sk-ligne">
        ${attente ? '<button type="button" data-a="neuve">Nouvelle séance</button>' : ''}
        <button type="button" data-a="plan">Ma station</button>
        ${terrain === 'sim' ? '<button type="button" data-a="demo">Démo rapide</button>' : ''}
      </div>`;
    ecran.hidden = false;
  }

  function partir(quoi: 'reprise' | 'neuve' | 'demo') {
    son.demarrer();
    if (quoi === 'demo') {
      terrain = 'demo';
      st = { ...stationNeuve(), avalanche: st.avalanche };
      se = nouvelleSeance(-1, 0);
    } else {
      const s = quoi === 'reprise' ? seanceEnAttente(terrain) : null;
      if (quoi === 'neuve') oublierSeance(terrain);
      se = s ?? nouvelleSeance(st.duree, essai.saut ? 0.1 : undefined);
      if (!s) st.stats.seances++;
    }
    if (essai.saut) for (let t = 0; t < essai.saut && !se.finie; t += 0.1) {
      const a = se.etape;
      avancer(st, se, a.type === 'montee' ? consigne(se) : effortFort(a) ? 1.05 : 0.55, 200, 0.1, vz);
    }
    mode = 'jeu';
    vz.v = se.etape.type === 'montee' ? 0 : se.etape.vitesse;
    elan = 0;
    tArret = 0;
    vue = essai.plan ?? 0;
    tVue = 0;
    resultat = null;
    place = se.etape.course?.place ?? 0;
    coupe = true;
    voile.style.opacity = '1';
    ecran.hidden = plan.hidden = true;
    hud.hidden = false;
    suite.hidden = quoi !== 'demo';
    R?.village.regler(st.achats);
    equiper();
    if (se.etape.arrivee) R?.lignes.gare(se.etape.arrivee);
    R?.vie.preparer(se.etape);
    R?.traces.vider();
    if (quoi === 'demo') dire('Démo', 'Une saison entière en dix minutes.', 4.5);
    else if (se.t < 1) dire('Premier télésiège', 'Cinq minutes en douceur.', 5);
    else if (!essai.saut) dire('On reprend', 'La résistance revient petit à petit.', 4);
    majHud();
  }

  function finir() {
    if (!se) return;
    mode = 'bilan';
    se.finie = true;
    sauver();
    if (terrain === 'reel' && !suspendu) bridge.reportScore(Math.round(se.denivele));
    hud.hidden = arret.hidden = true;
    enArret = false;
    coupe = true;
    voile.style.opacity = '1';
    const b = se;
    ecran.innerHTML = `
      <h2>${b.victoires ? (b.victoires > 1 ? `${b.victoires} victoires` : 'Victoire !') : 'Belle journée'}</h2>
      <ul class="sk-chiffres">
        <li><strong>${b.t < 60 ? `${Math.round(b.t)} s` : `${Math.round(b.t / 60)} min`}</strong>de pédalage</li>
        <li><strong>${nb(b.denivele)} m</strong>de montée</li>
        ${b.courses ? `<li><strong>${b.courses}</strong>${b.courses > 1 ? 'courses' : 'course'}</li>` : ''}
        ${b.record ? `<li><strong>${Math.round(b.record)} m</strong>meilleur saut</li>` : ''}
      </ul>
      <p class="sk-note">${
        b.achats.length
          ? `Ouvert aujourd’hui : ${b.achats.map((id) => PROJETS.find((p) => p.id === id)!.nom.toLowerCase()).join(', ')}.`
          : `${nb(st.argent)} € en caisse pour la prochaine fois.`
      }${suspendu ? ' Après la coupure, tu étais en simulation : cette partie n’est pas enregistrée.' : ''}${stockageRefuse ? ' Ce navigateur refuse d’enregistrer ta station.' : ''}</p>
      <button type="button" class="sk-fort" data-a="accueil">Retour à la station</button>`;
    ecran.hidden = false;
    son.carillon(true);
  }

  function ouvrirPlan() {
    const p = prochain(st);
    const s = st.stats;
    plan.innerHTML = `<div>
      <div class="sk-tete"><h2>Ma station</h2><button type="button" data-a="fermer">Fermer</button></div>
      <p class="sk-note">${nb(st.argent)} € en caisse. Les chantiers s’ouvrent tout seuls pendant les montées.</p>
      ${p ? `<h3>Prochain chantier, à toi de choisir</h3><ul class="sk-choix">${propositions(st)
        .map((x) => `<li><button type="button" data-p="${x.id}" aria-pressed="${x.id === p.id}"><span>${x.nom}<small>${x.mot}</small></span><em>${nb(x.cout)} €</em></button></li>`)
        .join('')}</ul>` : ''}
      <h3>Ouvertures</h3>
      <ul class="sk-faits">${PROJETS.map((x) => `<li${possede(st, x.id) ? '' : ' class="sk-reste"'}>${x.nom}</li>`).join('')}</ul>
      <h3>Depuis le début</h3>
      <ul class="sk-chiffres"><li><strong>${(s.secondes / 3600).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} h</strong>de pédalage</li>
        <li><strong>${nb(s.denivele)} m</strong>de montée</li><li><strong>${Math.round(s.record)} m</strong>record de saut</li><li><strong>${s.victoires} / ${s.courses}</strong>courses gagnées</li></ul>
      <h3>Réglage</h3>
      <label class="sk-inter"><input type="checkbox" id="sk-aval" ${st.avalanche ? 'checked' : ''}> Avalanches (toujours annoncées, une minute d’effort fort)</label>
    </div>`;
    plan.hidden = false;
  }

  function montrerArret(oui: boolean) {
    if (oui === enArret) return;
    enArret = oui;
    arret.hidden = !oui;
    hud.classList.toggle('pause', oui);
    if (!oui || !se) return;
    const debut = se.t < 3;
    arret.innerHTML = `<strong>${debut ? 'Pédale pour lancer le télésiège' : 'Pause'}</strong>
      <p>${debut ? 'La résistance est au minimum.' : 'Rien ne bouge, rien n’est perdu. Pédale pour repartir.'}</p>
      <div>${se.etape.type === 'flambeaux' || debut ? '' : '<button type="button" data-a="rentrer">Rentrer aux flambeaux</button>'}
      <button type="button" data-a="${debut ? 'accueil' : 'terminer'}">${debut ? 'Retour' : 'Terminer'}</button></div>`;
    if (!debut) sauver();
  }

  racine.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    if (b.dataset.d) {
      st.duree = Number(b.dataset.d) as Station['duree'];
      sauver();
      dessinerAccueil();
      return;
    }
    if (b.dataset.p) {
      st.choix = b.dataset.p;
      sauver();
      ouvrirPlan();
      return;
    }
    if (b === suite && se) {
      passer(se);
      return;
    }
    switch (b.dataset.a) {
      case 'partir': partir(seanceEnAttente(terrain) ? 'reprise' : 'neuve'); break;
      case 'neuve': partir('neuve'); break;
      case 'demo': partir('demo'); break;
      case 'plan': ouvrirPlan(); break;
      case 'fermer': plan.hidden = true; dessinerAccueil(); break;
      case 'accueil': accueil(); break;
      case 'terminer': finir(); break;
      case 'rentrer':
        if (se) {
          rentrer(st, se);
          vz.v = 0;
          evenement({ k: 'etape', type: 'flambeaux', derniere: true, premiere: false });
          montrerArret(false);
          tArret = 0;
        }
        break;
    }
  });
  plan.addEventListener('change', (e) => {
    const c = e.target as HTMLInputElement;
    if (c.id === 'sk-aval') {
      st.avalanche = c.checked;
      sauver();
    }
  });

  /* ---------- Affichage de la séance ---------- */
  function majHud() {
    if (!se) return;
    const e = se.etape;
    const tel = bridge.getTelemetry();
    const p = prochain(st);
    const [argent, but, jauge] = $('.sk-caisse').children as unknown as HTMLElement[];
    argent.textContent = `${nb(st.argent)} €`;
    but.textContent = p ? p.nom : 'Station complète';
    (jauge.firstElementChild as HTMLElement).style.transform = `scaleX(${p ? borne(st.argent / p.cout, 0, 1) : 1})`;
    const [g, d] = [$('.sk-g'), $('.sk-d')];
    const metres = (l: number[]) => Math.round(Math.max(0, e.z - (l.find((q) => q < e.z) ?? e.z)) / 10) * 10;
    const grand = (o: HTMLElement, v: string, u: string, s: string) => {
      const f = o.firstElementChild as HTMLElement;
      const cle = v + u;
      if (f.dataset.v !== cle) {
        f.dataset.v = cle;
        f.innerHTML = `${v}<small>${u}</small>`;
      }
      if (o.lastElementChild!.textContent !== s) o.lastElementChild!.textContent = s;
    };
    if (e.type === 'montee') {
      grand(g, String(tel.fastPower), 'W', 'Télésiège');
      grand(d, e.t < e.duree ? horloge(e.duree - e.t) : '', '', e.arrivee ? 'On arrive' : `${nb(sol.sous(0, e.z) + 1450)} m`);
    } else {
      grand(g, String(Math.round(kmh)), 'km/h', `${tel.fastPower} W`);
      const a = e.avalanche;
      if (a?.phase === 'course') grand(d, horloge(DUREE_AVALANCHE - a.t), '', 'à tenir');
      else if (e.sprint === 'oui') grand(d, String(Math.max(0, Math.round((e.z - Z_TREMPLIN) / 10) * 10)), 'm', 'avant le saut');
      else if (e.relance === 'oui') grand(d, String(metres(e.relances)), 'm', 'avant le saut');
      else if (e.relance === 'annonce') grand(d, String(Math.max(0, metres(e.relances) - ELAN_RELANCE)), 'm', 'avant la relance');
      else if (e.sprint === 'annonce') grand(d, String(Math.max(0, Math.round((e.z - Z_TREMPLIN - ELAN_SPRINT) / 10) * 10)), 'm', 'avant le sprint');
      else if (e.course) {
        // Face au fantôme s'il existe, sinon face aux rivaux
        const fantome = ecartFantome(e.course, e.z);
        const ec = fantome === null ? ecartTexte(ecartRivaux(e.course, e.z, vz.v)) : `record ${ecartTexte(fantome)}`;
        grand(d, RANGS[e.course.place - 1], '', `${chrono(e.course.t)} · ${ec}`);
      } else grand(d, '', '', `${nb(sol.sous(0, e.z) + 1450)} m`);
    }
  }

  /* ---------- Caméra ---------- */
  function cadrerMontee(dt: number) {
    const e = se!.etape;
    tVue += dt;
    if (tVue > 24 && essai.plan === null) {
      tVue = 0;
      vue = (vue + 1) % VUES.length;
    }
    const V = VUES[vue % VUES.length];
    const k = coupe ? 1 : 1 - Math.exp(-dt * 0.55);
    const portrait = R!.camera.aspect < 1;
    az = mixer(az, V.az + Math.sin(temps * 0.11) * 0.16, k);
    el = mixer(el, V.el, k);
    recul = mixer(recul, V.d * (portrait ? 1.12 : 0.92), k);
    viseVers.set(X_SIEGE * 0.92, R!.lignes.assise(e.z) + 0.55, e.z);
    camVers.set(viseVers.x + Math.sin(az) * Math.cos(el) * recul, viseVers.y + Math.sin(el) * recul, viseVers.z + Math.cos(az) * Math.cos(el) * recul);
    camVers.y = Math.max(camVers.y, sol.sous(camVers.x, camVers.z) + 2);
    cam.copy(camVers);
    vise.copy(viseVers);
    if (portrait) vise.y -= 0.15;
    fov = amortir(fov, portrait ? 60 : 48, coupe ? 100 : 1.2, dt);
  }
  function cadrerDescente(dt: number) {
    const e = se!.etape;
    const portrait = R!.camera.aspect < 1;
    const a = e.avalanche;
    const cap = Math.atan2(abscisse(e, e.z - 16) - P.x, 16);
    capX = coupe ? cap : amortir(capX, cap, 2.6, dt);
    const devant = retourAvalanche > 0;
    const vol = e.vol?.grand ? Math.sin(Math.PI * e.vol.t) : 0;
    const q = Math.min(1.5, allure);
    const D = (portrait ? 6.6 : 5.6) - 1.1 * q + vol * 1.2 + (devant ? 1.3 : 0);
    const H = 1.75 - 0.6 * q - vol * 0.5;
    const sens = devant ? 1 : -1;
    const ang = capX + (devant ? 0.32 : 0) + vol * 0.42;
    const pente = (sol.sous(P.x, P.z - 8) - sol.sous(P.x, P.z + 8)) / 16;
    const ry = se!.etape.vol ? P.y : sol.sous(P.x, P.z);
    camVers.set(P.x + Math.sin(ang) * D * sens * 1.0, 0, P.z - Math.cos(ang) * D * sens);
    camVers.y = Math.max(ry + H + pente * D * 0.86, sol.sous(camVers.x, camVers.z) + (devant ? 1.1 : 0.8));
    viseVers.set(P.x + Math.sin(capX) * (devant ? 0 : 7), P.y + 0.85 + (devant ? 0.75 : pente * 6.4), P.z - Math.cos(capX) * (devant ? 0 : 7));
    if (coupe) {
      cam.copy(camVers);
      vise.copy(viseVers);
    } else {
      // Un peu de retard latéral : le skieur traverse l'image dans ses virages
      cam.x = amortir(cam.x, camVers.x, 7, dt);
      cam.y = amortir(cam.y, camVers.y, 9, dt);
      cam.z = amortir(cam.z, camVers.z, 30, dt);
      vise.x = amortir(vise.x, viseVers.x, 6, dt);
      vise.y = amortir(vise.y, viseVers.y, 8, dt);
      vise.z = amortir(vise.z, viseVers.z, 30, dt);
    }
    const s = 0.012 * q * q + secousse * 0.12 + (a?.phase === 'course' ? 0.03 * (1 - a.ecart / 90) : 0);
    cam.x += Math.sin(temps * 47) * s;
    cam.y += Math.sin(temps * 61 + 1) * s;
    fov = amortir(fov, (portrait ? 66 : 54) + (portrait ? 24 : 31) * Math.min(1.35, allure), coupe ? 100 : 2.2, dt);
  }
  function cadrerChantier(dt: number) {
    const c = chantier!;
    c.t += dt;
    const p = R!.village.pose(c.id);
    const portrait = R!.camera.aspect < 1;
    // Au village, on regarde de côté : les chalets, puis la vallée et sa mer de nuages
    const bas = p.z < 130 && p.recul < 100;
    const a = p.angle - (bas ? 1.95 : 0.35) + (c.t - 3) * 0.07;
    const d = p.recul * (portrait ? 1.15 : 0.82);
    const x = p.x + Math.sin(a) * d;
    const z = p.z + Math.cos(a) * d;
    cam.set(x, Math.max(p.y + d * (bas ? 0.17 : 0.27), sol.sous(x, z) + 6), z);
    vise.set(p.x, p.y + d * 0.06, p.z);
    fov = 52;
    if (c.t > 6) {
      chantier = null;
      coupe = true;
      voile.style.opacity = '1';
    }
  }
  function cadrerAccueil(dt: number) {
    const portrait = R!.camera.aspect < 1;
    const a = Math.sin(temps * 0.045) * 0.34 + (mode === 'bilan' ? 0.25 : -0.12);
    const d = portrait ? 176 : 132;
    cam.set(Math.sin(a) * d * 0.9, (portrait ? 40 : 34) + Math.sin(temps * 0.06) * 4, -30 - Math.cos(a) * d);
    vise.set(portrait ? 4 : -46, portrait ? -2 : 21, 60);
    fov = amortir(fov, portrait ? 62 : 46, 50, dt);
  }

  /* ---------- Boucle ---------- */
  let der = performance.now();
  function boucle(t: number) {
    if (mort || !R) return;
    raf = requestAnimationFrame(boucle);
    const ms = t - der;
    der = t;
    const dt = Math.min(0.2, Math.max(0, ms / 1000));
    const tel = bridge.getTelemetry();
    const pause = bridge.isPaused();
    const s = source();

    // Bascule entre le vrai home trainer et le simulateur
    if (mode === 'accueil') {
      if (s !== terrain) accueil();
    } else if (terrain === 'reel' && s === 'sim' && !suspendu) {
      sauver();
      suspendu = true;
    } else if (terrain === 'reel' && s === 'reel' && suspendu) {
      suspendu = false;
      if (mode === 'jeu') {
        const garde = seanceEnAttente('reel');
        st = lireStation('reel');
        if (garde) {
          se = garde;
          vz.v = garde.etape.type === 'montee' ? 0 : garde.etape.vitesse;
        }
        coupe = true;
        chantier = null;
        R.village.regler(st.achats);
        equiper();
        R.vie.preparer(se?.etape ?? null);
      }
    } else if (terrain !== 'reel' && s === 'reel' && mode === 'jeu') {
      sauver();
      accueil();
    }

    if (pause) {
      son.animer(null, dt);
      R.dessiner(ms, false);
      return;
    }

    temps += dt;
    if (mode === 'jeu' && se) {
      const pedale = tel.isPedaling;
      tArret = pedale ? 0 : tArret + dt;
      const roule = pedale || (tArret < 1.2 && se.t > 0);
      elan = amortir(elan, roule ? 1 : 0, roule ? 2.2 : 3, dt);
      if (!roule && elan < 0.02) elan = 0;
      montrerArret(!roule && tArret > 0.3);
      // Les pas de calcul restent courts même si l'image rame
      let reste = dt * elan;
      const r = essai.r ?? tel.ftpRatio;
      while (reste > 1e-5 && mode === 'jeu' && se) {
        const pas = Math.min(0.05, reste);
        reste -= pas;
        for (const e of avancer(st, se, r, bridge.getProfile().ftp, pas, vz)) evenement(e);
      }
      tSauve += dt;
      if (tSauve > 10) {
        tSauve = 0;
        if (elan > 0) sauver();
      }
      const e = se.etape;
      if (e.sprint === 'annonce') {
        const reste = Math.ceil((e.z - Z_TREMPLIN - ELAN_SPRINT) / Math.max(5, vz.v));
        if (reste <= 3 && reste !== dernierBip) son.compte(false);
        dernierBip = reste;
      }
      // Compte à rebours du portillon, en haut du télésiège
      if (e.type === 'montee' && e.arrivee && !e.derniere) {
        const reste = Math.ceil((e.arrivee - e.z) / Math.max(1.5, e.vitesse));
        if (reste <= 3 && reste !== dernierBip && elan > 0.5) son.compte(false);
        dernierBip = reste;
      }
      const c = e.course;
      tTete = Math.max(0, tTete - dt);
      if (c && !c.finie && c.t > 6) {
        if (place && c.place < place) son.compte(false);
        if (place > 1 && c.place === 1 && tTete <= 0 && !effortFort(e) && e.sprint === 'non' && e.relance === 'non' && !e.avalanche) {
          tTete = 25;
          dire('En tête !', '', 2.5, true);
        }
        place = c.place;
      }
    }
    resistance.demander(mode === 'jeu' ? demande(se) : { kind: 'free' }, bridge.getProfile().effortScale);

    placer(dt);
    tTitre -= dt;
    if (tTitre <= 0) titre.classList.remove('on');
    tHud += dt;
    if (tHud > 0.2) {
      tHud = 0;
      majHud();
    }
    const o = Number(voile.style.opacity || 0);
    if (o > 0) voile.style.opacity = String(Math.max(0, o - dt * 2.4));
    R.dessiner(ms, true);
  }

  function placer(dt: number) {
    const r = R!;
    const u = r.lumiere;
    u.uTemps.value = temps;
    const e = mode === 'jeu' && se ? se.etape : null;
    const h = essai.heure ?? (mode === 'jeu' && se ? heure(se) : mode === 'bilan' ? 0.93 : 0.735);
    r.ciel.regler(h);
    const nuit = u.uNuit.value;
    avantP.copy(P);
    const dtJ = dt * elan;
    let foyerZ = 60;

    if (e?.type === 'montee') {
      chaine = e.z;
      P.set(X_SIEGE - 0.45, r.lignes.assise(e.z) + 0.17 - 0.62, e.z);
      const s = r.skieur.racine;
      s.position.copy(P);
      s.rotation.set(0, Math.PI, Math.sin(temps * 0.9 + e.z * 1.7) * 0.02);
      r.skieur.animer(dt, { flex: 0, incline: 0, air: 0, assis: true, torche: false, allure: 0 }, temps);
      allure = amortir(allure, 0, 3, dt);
      foyerZ = e.z;
      const k = Math.floor((e.z - 34) / 118);
      if (k !== pylone) {
        pylone = k;
        if (elan > 0.5) son.pylone();
      }
      vent.set(0.6 + Math.sin(temps * 0.6) * 0.8, 0, -4 - Math.sin(temps) * 1.5);
    } else if (e) {
      const x = abscisse(e, e.z);
      const pente = (sol.sous(x, e.z - 2.4) - sol.sous(abscisse(e, e.z + 2.4), e.z + 2.4)) / 4.8;
      let y = sol.sous(x, e.z) + bosse(e, e.z);
      if (e.vol) y += hauteurBosse(e.vol.grand) * (1 - e.vol.t) + 4 * e.vol.haut * e.vol.t * (1 - e.vol.t);
      P.set(x, coupe || e.vol ? y : amortir(P.y, y, 26, dt), e.z);
      if (Math.abs(P.y - y) > 1) P.y = y;
      const dx = (abscisse(e, e.z - 2) - abscisse(e, e.z + 2)) / 4;
      const ax = ((abscisse(e, e.z - 4) - 2 * x + abscisse(e, e.z + 4)) / 16) * vz.v * vz.v;
      const incline = borne(-Math.atan(ax / 9.8) * 0.9, -0.95, 0.95) * (0.3 + 0.7 * elan);
      const s = r.skieur.racine;
      s.position.copy(P);
      const air = e.vol ? (e.vol.grand ? 1 : 0.55) * Math.min(1, e.vol.t * 7) : 0;
      const cabre = e.vol ? mixer(0.16, Math.atan(pente) * 0.9, e.vol.t) : Math.atan(pente);
      s.rotation.set(cabre, Math.atan(-dx) * 1.15, 0, 'YXZ');
      // Le grand saut se fête d'une vrille quand il est long
      if (e.vol?.grand && e.vol.longueur > 52) s.rotation.y += lisser(0.16, 0.82, e.vol.t) * Math.PI * 2;
      allure = amortir(allure, borne((vz.v - 6) / 15, 0, 1.6) * elan, 3, dt);
      r.skieur.animer(dt, { flex: e.type === 'flambeaux' ? 0.22 : 0.26 + 0.6 * Math.min(1, allure), incline, air, assis: false, torche: e.type === 'flambeaux', allure }, temps);
      foyerZ = e.z;
      if (dtJ > 1e-4 && !coupe) {
        vitesse.copy(P).sub(avantP).divideScalar(Math.max(dt, 1e-3));
        if (vitesse.lengthSq() < 90 * 90) kmh = amortir(kmh, vitesse.length() * 3.6, 2.5, dt);
      } else kmh = amortir(kmh, 0, 3, dt);
      poudrer(dt, dx, ax);
      const l = 1 / Math.hypot(1, dx);
      // Avant = (dx, -1) ; perpendiculaire = (1, dx)
      r.traces.poser(x, e.z + 0.5, l, dx * l, e.vol ? 0 : 0.55 + Math.min(0.45, Math.abs(incline)), (a, b) => sol.sous(a, b) + (Math.abs(b - e.z) < 30 ? bosse(e, b) * (Math.abs(a - x) < 4 ? 1 : 0) : 0));
      vent.set(-vitesse.x * 0.6, -vitesse.y * 0.5 + 1, -vitesse.z);
    } else {
      chaine += dt * 2.2;
      P.set(0, 3, 20);
      r.skieur.racine.position.set(0, -500, 0);
      vent.set(0, 0, 0);
      allure = 0;
    }
    placerRivaux(dt, e);
    r.skieur.racine.updateMatrixWorld(true);
    r.skieur.etoffe.visible = !!e;
    if (e) r.skieur.flotter(Math.min(dt, 0.05), vent, temps);

    // Torche du skieur, ou petite lampe frontale la nuit
    const t4 = u.uTorche.value;
    if (e?.type === 'flambeaux') {
      r.skieur.flamme(v1);
      t4.set(v1.x, v1.y, v1.z, (1.15 + 0.18 * Math.sin(temps * 13)) * nuit);
    } else t4.set(P.x, P.y + 2.4, P.z - (e?.type === 'descente' ? 3 : 0), e ? 0.55 * nuit : 0);

    secousse = Math.max(0, secousse - dt * 2.6);
    retourAvalanche = Math.max(0, retourAvalanche - dt);
    const a = e?.avalanche;
    if (a?.phase === 'course' && a.t > 26 && a.t < 26.3 && retourAvalanche <= 0) retourAvalanche = 5;
    if (a) avalancher(dt, a.ecart, a.phase === 'course' ? 1 : a.t / 14);

    if (e?.type === 'flambeaux' && e.z < 620 && elan > 0.5) {
      feu -= dt;
      if (feu < 0) {
        feu = 0.8 + Math.random() * 1.3;
        r.vie.fusee(-90 + Math.random() * 180, 70 + Math.random() * 45, -40 - Math.random() * 90);
        son.fusee();
      }
    }

    // Caméra
    const etaitCoupe = coupe;
    if (chantier && e?.type === 'montee') cadrerChantier(dt);
    else if (e?.type === 'montee') cadrerMontee(dt);
    else if (e) cadrerDescente(dt);
    else cadrerAccueil(dt);
    if (etaitCoupe && !chantier) coupe = false;
    const c = r.camera;
    vCam.copy(cam).sub(camAvant).divideScalar(Math.max(dt, 1e-3));
    if (etaitCoupe || vCam.lengthSq() > 95 * 95) vCam.set(0, 0, 0);
    camAvant.copy(cam);
    c.position.copy(cam);
    c.up.set(0, 1, 0);
    c.lookAt(vise);
    if (e && e.type !== 'montee') c.rotateZ(borne((P.x - cam.x) * -0.02, -0.07, 0.07) * Math.min(1, allure));
    if (Math.abs(c.fov - fov) > 0.01) {
      c.fov = fov;
      c.updateProjectionMatrix();
    }
    c.updateMatrixWorld();

    // Neige dans l'air : flocons à l'arrêt, traînées avec la vitesse
    derive.x += dt * 0.7;
    derive.y -= dt * 1.15;
    derive.z -= dt * 0.35;
    v1.copy(vCam).multiplyScalar(e && e.type !== 'montee' ? 1 : 0.4);
    const { l, h: ht } = r.taille();
    r.flocons.regler(c, v1, derive, v2.copy(u.uNuage.value).lerp(u.uNuageOmbre.value, 0.75 * Math.min(1, allure) * (1 - nuit)), 0.6 + 0.4 * Math.min(1, allure), e ? 0.35 + 0.65 * Math.min(1, allure) : 0.4, l, ht);
    bords.style.opacity = String(e && e.type !== 'montee' ? borne((allure - 0.45) * 0.6, 0, 0.55) + (a?.phase === 'course' ? 0.3 * (1 - a.ecart / 90) : 0) : 0);

    const p = st.achats;
    r.vie.animer({
      dt, t: temps, foyer: chantier ? r.village.pose(chantier.id).z : foyerZ, nb: 7 + p.length * 1.9,
      pistes: [0, ...(possede(st, 'piste1') ? [1] : []), ...(possede(st, 'piste2') ? [2] : [])], piste: e?.piste ?? 0,
      chaise: e?.type === 'montee' ? e.z : null, lignes: r.lignes, e, flamme: t4,
    });
    r.lignes.animer(chantier ? r.village.pose(chantier.id).z : foyerZ, e?.type === 'montee' ? e.z : null, chaine, temps);
    r.village.animer(dt, temps);
    fumer(dt);
    r.poudre.animer(dt, (x, z) => sol.sous(x, z));
    if (chantier) v1.copy(vise);
    else if (e) v1.set(P.x, P.y, P.z - (e.type === 'montee' ? 0 : 16));
    else v1.set(0, 0, 10);
    r.ciel.soleil.position.normalize();
    r.soleilSur(v1, chantier || !e ? 120 : e.type === 'montee' ? 60 : 46);

    son.animer(
      {
        allure: e?.type === 'montee' ? 0.12 : allure, carre: e?.type === 'descente' ? borne(Math.abs(P.x - axePiste(e.piste, P.z)) / 9, 0, 1) : 0.2,
        telesiege: e?.type === 'montee' ? elan : 0, avalanche: a ? (a.phase === 'course' ? 1 - a.ecart / 130 : 0.4) : 0, nuit, air: !!e?.vol,
        foule: e?.type === 'descente' ? Math.max(1 - Math.abs(e.z - Z_TREMPLIN) / 130, 1 - Math.abs(e.z - Z_ARRIVEE - 20) / 190, 0) * (possede(st, 'tribunes') ? 1 : 0.6) : 0,
        tension: elan * (e?.type === 'descente' ? 0.55 + 0.45 * (effortFort(e) ? 1 : 0) : e?.type === 'montee' && e.arrivee && !e.derniere ? 0.4 : 0),
      },
      dt,
    );
  }

  /** Rivaux et fantôme : sur les sièges voisins en montée, dans la pente en descente. */
  const COULOIRS = [-4.3, 4.1, -2.4];
  function placerRivaux(dt: number, e: Seance['etape'] | null) {
    const r = R!;
    const c = e?.course;
    r.fantome.visible = false;
    r.rivaux.forEach((s, i) => {
      const o = s.racine;
      if (e?.type === 'montee' && !e.derniere) {
        // Un à côté de nous, un devant, un derrière
        const z = e.z + [0, 30, -30][i];
        o.visible = z > 45;
        if (!o.visible) return;
        o.position.set(X_SIEGE + (i === 1 ? -0.45 : 0.55), r.lignes.assise(z) - 0.45, z);
        o.rotation.set(0, Math.PI, Math.sin(temps * 0.9 + z * 1.7) * 0.02);
        s.animer(dt, { flex: 0, incline: 0, air: 0, assis: true, torche: false, allure: 0 }, temps + i * 7);
        return;
      }
      const a = c?.rivaux[i];
      o.visible = !!a && e!.type === 'descente' && Math.abs(a.z - e!.z) < 190;
      if (!o.visible || !a || !e) return;
      const place = (z: number) => {
        let l = COULOIRS[i];
        for (const q of e.tremplins) l *= mixer(0.62, 1, lisser(10, 60, Math.abs(z - q + 10)));
        return abscisse(e, z + (i - 1) * 7) + l;
      };
      let x = place(a.z);
      // Il s'écarte pour nous dépasser : jamais l'un dans l'autre
      const pres = 1 - lisser(2.5, 9, Math.abs(a.z - e.z));
      const ecart = x - P.x;
      if (Math.abs(ecart) < 2.3) x += (ecart < 0 ? -1 : 1) * (2.3 - Math.abs(ecart)) * pres;
      let y = sol.sous(x, a.z) + bosse(e, a.z);
      let air = 0;
      for (const q of e.tremplins) {
        const g = q === Z_TREMPLIN;
        const u = (q - a.z) / (g ? 42 : 16);
        if (u > 0 && u < 1) {
          y += hauteurBosse(g) * (1 - u) + 4 * (g ? 5.4 : 1.6) * u * (1 - u);
          air = g ? 1 : 0.55;
        }
      }
      const dx = (place(a.z - 2) - place(a.z + 2)) / 4;
      const ax = ((place(a.z - 4) - 2 * place(a.z) + place(a.z + 4)) / 16) * a.v * a.v;
      const pente = (sol.sous(x, a.z - 2.4) - sol.sous(x, a.z + 2.4)) / 4.8;
      o.position.set(x, y, a.z);
      o.rotation.set(Math.atan(pente), Math.atan(-dx) * 1.15, 0, 'YXZ');
      s.animer(dt, { flex: 0.55 + 0.3 * Math.min(1, a.v / 22), incline: borne(-Math.atan(ax / 9.8) * 0.9, -0.95, 0.95), air, assis: false, torche: false, allure: a.v / 16 }, temps + i * 3);
      if (!air && a.v > 6 && elan > 0.3 && Math.abs(a.z - cam.z) < 60 && Math.random() < dt * 34) {
        const k = ax > 0 ? -1 : 1;
        r.poudre.jeter(x + k * 0.3, y + 0.1, a.z + 0.8, k * (2 + Math.random() * 3), 1 + Math.random() * 2.2, -a.v * 0.35, 0.8 + Math.random() * 0.5, 0.25, 1.7, 0.5);
      }
    });
    const zf = c && !c.finie && e?.type === 'descente' ? zFantome(c) : null;
    if (zf === null || !e || !c || c.t < 0.5 || Math.abs(zf - e.z) > 190) return;
    const x = abscisse(e, zf) + 1.6;
    r.fantome.visible = true;
    r.fantome.position.set(x, sol.sous(x, zf) + bosse(e, zf), zf);
    r.fantome.rotation.set(Math.atan((sol.sous(x, zf - 2) - sol.sous(x, zf + 2)) / 4), Math.atan(-(abscisse(e, zf - 2) - abscisse(e, zf + 2)) / 4), 0, 'YXZ');
    (r.fantome.material as THREE.MeshBasicMaterial).opacity = 0.7 * lisser(1.5, 7, Math.abs(zf - e.z) + 1.5);
  }

  /** Gerbes de poudreuse, du côté extérieur du virage. */
  let resteP = 0;
  function poudrer(dt: number, dx: number, ax: number) {
    const e = se!.etape;
    if (e.vol || elan < 0.3 || !R) return;
    const appui = Math.min(1.4, Math.abs(ax) / 11);
    resteP += dt * (18 + 150 * appui) * Math.min(1.3, vz.v / 17) * (e.type === 'flambeaux' ? 0.4 : 1);
    const cote = ax > 0 ? -1 : 1;
    while (resteP > 1) {
      resteP--;
      const f = 0.4 + Math.random();
      const z = e.z + Math.random() * 1.5;
      R.poudre.jeter(
        P.x + dx * (e.z - z) + cote * 0.25 + (Math.random() - 0.5) * 0.4, P.y + 0.08, z,
        cote * (1.4 + 5.2 * appui) * f + dx * vz.v * 0.35, (0.9 + 2.9 * appui) * f, -vz.v * (0.32 + 0.2 * Math.random()),
        0.55 + Math.random() * 0.75, 0.16 + 0.12 * appui, 0.9 + 1.1 * appui, (0.42 + 0.3 * appui) * (e.type === 'flambeaux' ? 0.4 : 1),
      );
    }
  }
  let resteA = 0;
  function avalancher(dt: number, ecart: number, force: number) {
    const e = se!.etape;
    resteA += dt * 90 * force * (elan > 0.1 ? 1 : 0);
    while (resteA > 1) {
      resteA--;
      const lat = (Math.random() * 2 - 1) * 34;
      // Le front est plus avancé sur les bords : il encadre l'image sans cacher le skieur
      const bord = lisser(7, 14, Math.abs(lat));
      const z = e.z + mixer(ecart + 4, ecart * 0.5 - 30, bord) + Math.random() * 16;
      const x = axePiste(e.piste, z) + lat;
      R!.poudre.jeter(x, sol.sous(x, z) + 0.5 + Math.random() * 2, z, (Math.random() - 0.5) * 9, 4 + Math.random() * 7, -vz.v * (1.5 + Math.random() * 0.7), 1.9 + Math.random() * 1.3, 6, 15, 0.85);
    }
  }
  let resteF = 0;
  const CHEMINEES: [string, number, number][] = [['depart', -15, 14], ['chalets', -50, -2], ['chalets', -32, -36], ['chalets', 32, -20], ['hameau', -94, -26], ['hameau', -118, 8], ['refuge', 30, 1180]];
  function fumer(dt: number) {
    resteF += dt * 5;
    if (resteF < 1) return;
    resteF--;
    const c = CHEMINEES[Math.floor(Math.random() * CHEMINEES.length)];
    if ((c[0] !== 'depart' && !possede(st, c[0])) || Math.abs(c[2] - cam.z) > 420) return;
    R!.poudre.jeter(c[1], sol.sous(c[1], c[2]) + (c[0] === 'depart' ? 7 : 11), c[2], 0.6, 1.7, 0.3, 5, 0.8, 6.5, 0.3);
  }

  const cacher = () => {
    if (document.visibilityState === 'hidden' && mode === 'jeu') sauver();
  };
  document.addEventListener('visibilitychange', cacher);
  window.addEventListener('pagehide', cacher);
  const debloquer = () => son.demarrer();
  racine.addEventListener('pointerdown', debloquer);

  resistance.demander({ kind: 'free' });
  void (async () => {
    try {
      const barre = $('.sk-charge b');
      R = await creerRendu(racine, sol, essai.qualite === null ? null : borne(Math.round(essai.qualite), 0, NIVEAU_MAX), (p) => (barre.style.width = `${p * 100}%`), () => mort);
    } catch (err) {
      console.error(err);
      if (!mort) $('.sk-charge').textContent = 'Ce jeu a besoin de WebGL 2. Mets Chrome à jour, ou active l’accélération matérielle dans ses réglages.';
      return;
    }
    if (!R || mort) return;
    accueil();
    der = performance.now();
    raf = requestAnimationFrame(boucle);
    const c = $('.sk-charge');
    c.style.opacity = '0';
    setTimeout(() => c.remove(), 700);
  })();

  return {
    restart: () => {
      if (!R) return;
      if (mode === 'jeu') {
        se = null;
        sauver();
        oublierSeance(terrain);
      }
      accueil();
    },
    dispose: () => {
      if (mode === 'jeu') sauver();
      mort = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', cacher);
      window.removeEventListener('pagehide', cacher);
      son.fermer();
      R?.dispose();
      racine.remove();
    },
  };
}
