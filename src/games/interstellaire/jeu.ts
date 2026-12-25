/* Voyage interstellaire : écrans, tableau de bord et boucle de jeu. La logique de séance est dans logique.ts. */
import type { GameBridge, MountedGame } from '../../core/types';
import { CFG, MODULES, PROFILS, SECTEURS, type ModuleId, type ProfilId } from './config';
import { POS, dessinerCadran, dessinerProfil } from './cadran';
import { cartePostale } from './cartePostale';
import { demanderEffort } from './effort';
import {
  DEC, DEC_TXT, FRAGMENTS, IRIS, PLANETES, RES, TYPES, ajusterPente, anomalieDuJour, arriver, avancer, clamp, creerSeance, destOuverte, ecrireJournal,
  encaisser, esc, etape, evaluer, genererPlan, hash, mmss, nb, nettoyerSave, nomPlanete, pctGalaxie, planete, reprendre, resteTotal, rng, secteurOuvert, somme, surplus,
  type Evenement, type Mesure, type Phase, type Planete, type Ressource, type Save, type Seance, type Visite,
} from './logique';
import { creerRendu, type Rendu, type Vue } from './rendu';
import { Son } from './son';
import { CSS } from './style';
import saira from './saira.woff2?url';

type Ecran = 'carte' | 'vaisseau' | 'carnet' | 'vol' | 'arrivee';
type Pause = null | 'attente' | 'auto' | 'perdu';
interface Vol {
  s: Seance; p: Planete; pause: Pause; w: number; cad: number; ref: number; z: -1 | 0 | 1; cle: string; tz: number; bas: number; dist: number; q: number; perdus: number; /** le socle a affiché sa fenêtre de reconnexion */ socle: boolean;
  saveT: number; bip: number; iris: number; irisN: number; irisTxt: string; irisFin: number; depart: boolean; sprint: [number, number, number];
}

const ICO: Record<Ressource, string> = {
  plasma: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M11.5 1 4 11.5h4.6L7.6 19 16 8h-5z" fill="#ff7a4d"/></svg>',
  minerai: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1 17.5 7 14 18H6L2.5 7z" fill="#c78d4e"/><path d="M10 1 17.5 7 10 10z" fill="#e9b877"/></svg>',
  donnees: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3" fill="#36a897"/><circle cx="10" cy="10" r="7.6" fill="none" stroke="#36a897" stroke-width="2.4" stroke-dasharray="9 4"/></svg>',
};
const NRES: Record<Ressource, string> = { plasma: 'Plasma', minerai: 'Minerai', donnees: 'Données' };
const res = (k: Ressource, n: number, sig = '') => `<span class="res" title="${NRES[k]}">${ICO[k]}<span>${sig}${nb(n)}</span></span>`;
const EVN: Partial<Record<Phase, string>> = { asteroides: 'astéroïdes', hyper: 'hyperespace', pirates: 'pirates', fronde: 'fronde gravitationnelle', nebuleuse: 'nébuleuse' };
const RECIT: Record<Phase, string> = {
  chauffe: 'Chaque anneau du quai s’allume avec la chaleur du réacteur.', reprise: 'Le moteur a refroidi pendant l’escale. On le réveille.', croisiere: '',
  asteroides: 'Suis la cadence demandée : le pilote slalome sur ton rythme.', hyper: 'Continue de tourner jusqu’à fermer l’anneau.', saut: 'Le saut est lancé. Respire, laisse filer.',
  pirates: 'Ils sont derrière. Sprinte pour les distancer.', fronde: 'On prend l’élan de l’astre. Monte avec lui.', nebuleuse: 'Les capteurs ont besoin d’une allure régulière.',
  anomalie: 'Quelque chose nous suit. Reste à son allure.', recup: 'Le danger est passé. Fais redescendre le cœur.', approche: 'La planète grandit. Jambes souples jusqu’au sol.',
};
const virgule = (x: number, d = 1) => x.toFixed(d).replace('.', ',');
const pourcent = (x: number) => (x < 10 && x % 1 ? virgule(x) : nb(x));
const mods = Object.keys(MODULES) as ModuleId[];

export function monter(hote: HTMLElement, bridge: GameBridge): MountedGame {
  const racine = document.createElement('div');
  racine.style.cssText = 'position:absolute;inset:0';
  hote.append(racine);
  const ombre = racine.attachShadow({ mode: 'open' });
  ombre.innerHTML = `<style>${CSS}</style><div class="jeu" data-ecran="carte">
    <canvas class="espace" aria-hidden="true"></canvas><div class="voile"></div>
    <section class="carte"><canvas class="galaxie" aria-hidden="true"></canvas><div class="points"></div><div class="cartouche"></div><aside class="billet" aria-live="polite"></aside></section>
    <section class="vaisseau"><div class="mods"></div><div class="detail" aria-live="polite"></div></section>
    <section class="carnet"><div class="fil"></div></section>
    <section class="vol"><canvas class="profil" aria-hidden="true"></canvas>
      <div class="bordg"><span>Arrivée dans</span><b class="total"></b><em class="retard"></em><br><button class="demo" hidden></button></div><div class="bordd"></div>
      <div class="consigne"><p class="phase"></p><h2 class="ordre"></h2><p class="recit"></p></div><div class="toast" role="status"></div>
      <canvas class="cadran" aria-hidden="true"></canvas>
      <div class="mes watts"><b>0</b><div class="vit" aria-hidden="true"><i></i><u></u></div><span></span></div><div class="mes cadence"><b>0</b><span></span></div>
    </section>
    <section class="arrivee"><div class="recit-arr"></div></section>
    <div class="stock"></div>
    <nav class="nav" aria-label="Écrans"><button data-va="carte">Carte</button><button data-va="vaisseau">Vaisseau</button><button data-va="carnet">Carnet</button></nav>
    <div class="pause" role="dialog" aria-label="Pause" hidden></div></div>`;
  const $ = <E extends HTMLElement = HTMLElement>(s: string) => ombre.querySelector<E>(s)!;
  const jeu = $('.jeu'), vol = $('.vol'), cadran = $<HTMLCanvasElement>('.cadran'), profil = $<HTMLCanvasElement>('.profil'), galaxie = $<HTMLCanvasElement>('.galaxie'), demo = $<HTMLButtonElement>('.demo');
  // Les champs de saisie ne doivent pas déclencher les raccourcis du socle
  for (const t of ['keydown', 'keyup'] as const) ombre.addEventListener(t, (e) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) e.stopPropagation(); });

  let rendu: Rendu | null = null;
  try { rendu = creerRendu($<HTMLCanvasElement>('.espace')); } catch (e) { console.warn('WebGL indisponible', e); }
  const vign = (p: Planete, inconnu: boolean) => rendu?.vignette(p, inconnu) ?? 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="34" fill="${inconnu ? '#3d5654' : p.pal[1]}"/></svg>`);

  /* ----- sauvegarde : une galaxie pour le vrai home trainer, une pour la simulation ----- */
  let source = bridge.getTelemetry().source, save: Save, ecran: Ecran = 'carte', sel: string | null = null, vueSect: number | null = null, choix: ProfilId | null = null, focus: ModuleId = 'reacteur', V: Vol | null = null, vitesse = 1;
  const cle = () => `htg_interstellaire_${source === 'bluetooth' ? 'reel' : 'sim'}_v1`;
  const sauver = () => { try { localStorage.setItem(cle(), JSON.stringify(save)); } catch { /* stockage refusé : la partie vit jusqu'à la fermeture */ } };
  function lire(): Save { let o: unknown = null; try { o = JSON.parse(localStorage.getItem(cle()) ?? 'null'); } catch { /* illisible : on repart de zéro */ } return nettoyerSave(o); }
  function charger(s: Save) {
    save = s;
    for (const b of Object.values(save.balises)) ecrireJournal(save, b, encaisser(save, b), false);
    rendu?.vaisseau(save.mod); vueSect = secteurAuto(); sel = null;
  }
  const garder = () => { if (V && V.s.t > 0) { V.s.maj = Date.now(); save.balises[V.s.pid] = V.s; sauver(); } };
  const secteurAuto = () => { let m = 0; SECTEURS.forEach((_, i) => { if (secteurOuvert(save, i)) m = i; }); return pctGalaxie(save, m) >= 100 ? null : m; };

  function aller(e: Ecran) {
    ecran = e; jeu.dataset.ecran = e;
    ombre.querySelectorAll<HTMLElement>('[data-va]').forEach((b) => { if (b.dataset.va === e) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    $('.stock').innerHTML = RES.map((k) => res(k, save.res[k])).join('');
    if (e !== 'carte') { delete jeu.dataset.billet; delete jeu.dataset.secteur; }
    if (e === 'carte') dessinerCarte(); if (e === 'vaisseau') dessinerHangar(); if (e === 'carnet') dessinerCarnet();
  }
  ombre.querySelectorAll<HTMLElement>('[data-va]').forEach((b) => { b.onclick = () => aller(b.dataset.va as Ecran); });

  /* ----- carte ----- */
  let gal: HTMLCanvasElement | null = null;
  function peindreGalaxie() { // les étoiles d'un secteur s'allument avec sa découverte
    const n = 1000, c = (gal ??= document.createElement('canvas')), r = rng('galaxie'), pc = SECTEURS.map((_, i) => pctGalaxie(save, i) / 100), ouv = SECTEURS.map((_, i) => secteurOuvert(save, i));
    c.width = c.height = n; const x = c.getContext('2d')!, g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n * .24);
    g.addColorStop(0, 'rgba(255,214,150,.75)'); g.addColorStop(.35, 'rgba(230,130,80,.28)'); g.addColorStop(1, 'rgba(230,110,70,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n);
    for (let i = 0; i < 14000; i++) {
      const k = Math.pow(r(), .62), a = (i % 3) * 2.094 + k * 4.3 + .35 + (r() + r() + r() - 1.5) * (.5 - .2 * k), R = k * .97, u = Math.cos(a) * R, v = Math.sin(a) * R;
      let s = 5, d = 9; POS.forEach((p, j) => { const q = Math.hypot(p[0] - u, p[1] - v) + (j === 5 ? .12 : 0); if (q < d) { d = q; s = j; } });
      const vu = r() < pc[s], b = r(); x.globalAlpha = vu ? .55 + b * .45 : ouv[s] ? .2 + b * .4 : .09 + b * .2; x.fillStyle = vu ? (b > .55 ? '#ffe9c4' : SECTEURS[s].teinte[2]) : ouv[s] ? '#b5cfc7' : '#6f8f8b';
      x.beginPath(); x.arc(n / 2 + u * n / 2, n / 2 + v * n / 2, (vu ? 1.25 : 1) * (.7 + b * b * 2), 0, 7); x.fill();
    }
    x.globalAlpha = 1; return c;
  }
  const verrou = (r: number, b: number) => 'Demande ' + [save.mod.reacteur < r && `réacteur ${r}`, save.mod.bouclier < b && `bouclier ${b}`].filter(Boolean).join(' et ');
  function dessinerCarte() {
    const W = jeu.clientWidth, H = jeu.clientHeight; if (!W) return;
    const dpr = Math.min(2, devicePixelRatio || 1), port = W < H, bas = basSim, x = galaxie.getContext('2d')!; galaxie.width = W * dpr; galaxie.height = H * dpr; x.scale(dpr, dpr);
    const P = $('.points'), C = $('.cartouche'); P.innerHTML = '';
    const pc = pctGalaxie(save), bal = Object.values(save.balises).sort((a, b) => b.maj - a.maj)[0], bout = bal && !sel ? `<button class="lien" data-bal>Balise : ${esc(nomPlanete(save, planete(bal.pid)))}, encore ${mmss(resteTotal(bal))}</button>` : '';
    const ajoute = (cls: string, px: number, py: number, html: string, clic: () => void) => { const b = document.createElement('button'); b.className = cls; b.style.left = px + 'px'; b.style.top = py + 'px'; b.innerHTML = html; b.onclick = clic; P.append(b); };
    jeu.toggleAttribute('data-secteur', vueSect !== null);
    if (vueSect === null) {
      rendu?.ciel(5); x.fillStyle = 'rgba(4,16,15,.5)'; x.fillRect(0, 0, W, H);
      const T = port ? 190 : 62, B = H - bas - (port ? 74 : 20), rx = port ? W * .62 : Math.min(W * .37, Math.max((B - T) * 1.25, W * .3)), ry = Math.min((B - T) * .54, rx * (port ? 1.25 : .7)), cx = port ? W / 2 : W * .6, cy = (T + B) / 2;
      x.drawImage(peindreGalaxie(), cx - rx, cy - ry, 2 * rx, 2 * ry);
      const lieu = POS.map((p) => [clamp(cx + p[0] * rx * .9, 78, W - 78), cy + p[1] * ry * .9]);
      x.strokeStyle = '#ffb27a'; x.lineWidth = 2.5; x.setLineDash([3, 9]); x.lineCap = 'round'; x.beginPath(); lieu.forEach((p, i) => { if (!i) x.moveTo(p[0], p[1]); else if (secteurOuvert(save, i)) x.lineTo(p[0], p[1]); }); x.stroke(); x.setLineDash([]);
      SECTEURS.forEach((s, i) => ajoute('sec' + (secteurOuvert(save, i) ? '' : ' non') + (i === secteurAuto() ? ' ici' : ''), lieu[i][0], lieu[i][1], `<b>${s.nom}</b><span>${secteurOuvert(save, i) ? pourcent(pctGalaxie(save, i)) + ' % découvert' : verrou(s.r, s.b).slice(8).replace(' et', ',')}</span>`, () => { vueSect = i; sel = null; dessinerCarte(); }));
      C.innerHTML = `<div class="pct">${pourcent(pc)} %</div><p>de la galaxie découverte. Chaque escale allume ses étoiles.</p>${bout}`;
    } else {
      const s = SECTEURS[vueSect], l = PLANETES.filter((p) => p.si === vueSect), max = Math.max(...l.map((p) => p.min)); rendu?.ciel(vueSect);
      const cote = clamp((W - 440) / 2 - 24, 172, 340), large = port ? W : W - (sel ? cote + 10 : 0), ox = port ? W / 2 : cote - 10, oy = port ? H - bas - 62 : 50 + (H - bas - 50) * .5, prof = port ? oy - 246 : large - ox - 74, ech = (m: number) => .12 * prof + .88 * prof * m / max, demi = (H - bas - 56 - (jeu.classList.contains('serre') ? 66 : 118)) / 2;
      x.font = '700 14px Saira,sans-serif'; x.textAlign = 'center';
      for (const m of [20, 40, 60, 90, 120]) if (m <= max + 5) { const R = ech(m); x.strokeStyle = 'rgba(243,232,210,.26)'; x.lineWidth = 1.5; x.setLineDash([2, 8]); x.beginPath(); x.arc(ox, oy, R, 0, 7); x.stroke(); x.setLineDash([]); }
      const fan = port ? [-.72, .74, -.1, -.62, .5, .02] : [-.55, .62, -.62, .55, -.58, .3];
      l.forEach((p, i) => {
        const R = ech(p.min); let px: number, py: number;
        if (port) { px = clamp(ox + Math.sin(fan[i]) * R, 56, W - 56); py = oy - Math.sqrt(Math.max(0, R * R - (px - ox) ** 2)); } else { py = oy - 14 + Math.sign(fan[i]) * demi * (1 - .25 * (Math.abs(fan[i]) % .1) * 10); px = ox + Math.sqrt(Math.max(R * R * .3, R * R - (py - oy) ** 2)); }
        const vu = !!save.vus[p.id], ouv = destOuverte(save, p);
        x.strokeStyle = vu ? '#ffb27a' : 'rgba(243,232,210,.32)'; x.lineWidth = vu ? 3 : 1.5; x.beginPath(); x.moveTo(ox, oy); x.quadraticCurveTo((ox + px) / 2, (oy + py) / 2 + (port ? 0 : 16), px, py); x.stroke();
        const etat = save.balises[p.id] ? '<span class="bal">Balise posée</span>' : save.mod.scanner >= 2 && anomalieDuJour(p) ? '<span class="ano">Anomalie</span>' : ouv ? '' : '<span>Verrouillée</span>';
        ajoute('pl' + (sel === p.id ? ' sel' : '') + (ouv ? '' : ' non') + (p.anneaux ? ' anx' : ''), px, py + 14, `<img alt="" src="${vign(p, !vu)}"><b>${p.min} min</b><span>${esc(nomPlanete(save, p))}${vu ? ' · ' + save.vus[p.id].dec + '/4' : ''}</span>${etat}`, () => { sel = p.id; choix = null; dessinerCarte(); });
      });
      x.fillStyle = '#ff5b38'; x.beginPath(); x.arc(ox, oy, 8, 0, 7); x.fill();
      C.innerHTML = `<h2>${s.nom}</h2>${sel ? '' : `<p>${s.txt}</p>`}<button class="lien" data-gal>Toute la galaxie (${pourcent(pc)} %)</button>${bout}`;
      $('[data-gal]').onclick = () => { vueSect = null; sel = null; dessinerCarte(); };
    }
    const b = ombre.querySelector<HTMLElement>('[data-bal]'); if (b) b.onclick = () => { vueSect = planete(bal.pid).si; sel = bal.pid; dessinerCarte(); };
    dessinerBillet();
  }
  function dessinerBillet() {
    const B = $('.billet'), p = sel ? planete(sel) : null; B.classList.toggle('on', !!p); jeu.toggleAttribute('data-billet', !!p); if (!p) { B.innerHTML = ''; return; }
    const vu = save.vus[p.id], ouv = destOuverte(save, p), sc = save.mod.scanner, bal = save.balises[p.id] as Seance | undefined, prof = choix ?? bal?.prof ?? p.prof, ano = anomalieDuJour(p), P = PROFILS[prof];
    const plan = bal?.plan ?? genererPlan(p.min, prof, p.id + '#' + (vu?.n || 0), ano), reste = bal ? resteTotal(bal) : p.min * 60, arr = new Date(Date.now() + reste * 1000);
    const evs = [...new Set(plan.map((s) => EVN[s.k]).filter(Boolean))];
    B.innerHTML = `<div class="papier"><button class="fermer" aria-label="Fermer">×</button><div class="souche"><img alt="" src="${vign(p, !vu)}"><div><h2>${esc(nomPlanete(save, p))}</h2><div>${vu ? `${TYPES[p.type].nom}, ${vu.dec} découvertes sur 4` : 'Monde inexploré'}</div></div></div>
      <div class="corps"><div class="trajet"><b>${bal ? mmss(reste) : p.min + ' min'}</b><span>${bal ? 'encore, depuis ta balise.' : `${p.min} années-lumière.`} Arrivée vers ${arr.getHours()} h ${String(arr.getMinutes()).padStart(2, '0')}. Intensité ${P.intensite.toLowerCase()}.</span></div>
      ${sc >= 2 ? '<canvas class="barres"></canvas>' : ''}<p class="note">${sc >= 1 ? `<b>${P.nom}.</b> ${P.txt}${evs.length ? ', avec ' + evs.join(', ') : ''}.` : 'Le scanner de niveau 1 révélera les événements du trajet.'}${sc >= 2 && ano ? ' <b>Anomalie du jour :</b> une découverte de plus à l’arrivée.' : ''}</p>
      ${sc >= 3 && !bal && ouv ? `<div class="itin" role="group" aria-label="Itinéraire">${(Object.keys(PROFILS) as ProfilId[]).map((k) => `<button data-prof="${k}" aria-pressed="${k === prof}">${PROFILS[k].nom}</button>`).join('')}</div>` : ''}
      ${ouv ? `<button class="aller" data-partir>${bal ? 'Reprendre à la balise' : 'Embarquer'}</button>${bal ? '<button class="lien second" data-refaire>Repartir du port</button>' : ''}` : `<button class="aller" disabled>${verrou(SECTEURS[p.si].r, Math.max(SECTEURS[p.si].b, p.b))}</button>`}</div></div>`;
    const cv = B.querySelector<HTMLCanvasElement>('.barres'); if (cv) dessinerProfil(cv, plan);
    $('.fermer').onclick = () => { sel = null; dessinerCarte(); };
    B.querySelectorAll<HTMLElement>('[data-prof]').forEach((b) => { b.onclick = () => { choix = b.dataset.prof as ProfilId; dessinerBillet(); }; });
    if (ouv) { $('[data-partir]').onclick = () => partir(p, bal ?? null, prof); if (bal) $('[data-refaire]').onclick = () => partir(p, null, prof); }
  }

  /* ----- hangar : le vaisseau occupe l'écran, les modules se choisissent par leur nom ----- */
  function dessinerHangar() {
    const pips = (k: ModuleId) => `<span class="niv" role="img" aria-label="Niveau ${save.mod[k]} sur ${MODULES[k].max}">${Array.from({ length: MODULES[k].max }, (_, i) => `<i class="${i < save.mod[k] ? 'on' : ''}"></i>`).join('')}</span>`;
    $('.mods').innerHTML = mods.map((k) => `<button data-mod="${k}" aria-pressed="${k === focus}">${MODULES[k].nom}${pips(k)}</button>`).join('');
    ombre.querySelectorAll<HTMLElement>('[data-mod]').forEach((b) => { b.onclick = () => { focus = b.dataset.mod as ModuleId; dessinerHangar(); }; });
    const m = MODULES[focus], n = save.mod[focus], c = m.cout[n], ok = !!c && RES.every((r, i) => save.res[r] >= c[i]);
    $('.detail').innerHTML = `<h2>${m.nom} ${n}</h2><p>${m.but} ${c ? `Ensuite : ${m.niv[n + 1].replace(/^./, (a) => a.toLowerCase())}.` : `${m.niv[n]}.`}</p>${c ? `<div class="prix">${RES.map((r, i) => (c[i] ? `<span class="${save.res[r] < c[i] ? 'manque' : ''}">${res(r, c[i])}</span>` : '')).join('')}</div><button class="aller" ${ok ? '' : 'disabled'}>${ok ? 'Installer' : 'Pas encore assez'}</button>` : ''}`;
    const b = $('.detail').querySelector<HTMLButtonElement>('.aller');
    if (b && ok) b.onclick = () => { RES.forEach((r, i) => { save.res[r] -= c[i]; }); save.mod[focus]++; sauver(); Son.init(); Son.monte(); rendu?.vaisseau(save.mod); aller('vaisseau'); };
  }

  /* ----- carnet ----- */
  const decouvertes = (p: Planete, v: Visite, n0 = 0) => DEC.map((d, i) => {
    const r = rng(p.id + d.k), vue = i < v.dec;
    const t = d.k === 'vestige' ? (v.frag !== undefined ? 'Une page du journal de l’Aurore, sous une arche encore tiède.' : 'Une arche de l’Aurore, encore tiède.') : d.k === 'carte' ? `${r.pick(DEC_TXT.carte)} Gravité ${p.grav} g, ${p.temp} °C, jour de ${p.jour} h.` : r.pick(DEC_TXT[d.k as 'geo' | 'vie'][p.type]);
    return { nom: d.nom, t, vue, neuve: vue && i >= n0 };
  });
  function dessinerCarnet() {
    const lundi = new Date(); lundi.setHours(0, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7));
    const sem = save.journal.filter((j) => j.date >= +lundi), vus = Object.keys(save.vus).map(planete).sort((a, b) => save.vus[b.id].date - save.vus[a.id].date);
    $('.fil').innerHTML = `<p class="bilan"><b>${pourcent(pctGalaxie(save))} %</b> de la galaxie, <b>${vus.length}</b> monde${vus.length > 1 ? 's' : ''} sur ${PLANETES.length}. Cette semaine : <b>${sem.length}</b> sortie${sem.length > 1 ? 's' : ''}, <b>${nb(sem.reduce((a, j) => a + j.sec, 0) / 60)} min</b> pédalées. En vol au total : <b>${virgule(save.stats.sec / 3600)} h</b>.</p>
      <div class="cartes">${vus.length ? '' : '<p>Ta première carte postale t’attend à la fin du premier trajet.</p>'}</div>
      <div class="aurore"><h2>Le journal de l’Aurore</h2>${save.frag ? FRAGMENTS.slice(0, save.frag).map((f) => `<p>${f}</p>`).join('') : '<p>Un équipage est passé ici avant toi. Le quatrième relevé d’une planète, le vestige, livre une page de son journal.</p>'}</div>
      ${save.journal.length ? `<div class="sorties"><h2>Dernières sorties</h2>${save.journal.slice(-10).reverse().map((j) => `<div><span>${new Date(j.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span><b>${esc(nomPlanete(save, planete(j.pid)))}${j.fini ? '' : ' (balise)'}</b><span>${mmss(j.sec)}</span><span>${nb(j.moy)} W</span></div>`).join('')}</div>` : ''}
      <div class="garde"><button class="lien" data-exp>Copier ma sauvegarde</button><button class="lien" data-imp>Restaurer une sauvegarde</button><p role="status"></p></div>`;
    for (const p of vus) {
      const v = save.vus[p.id], d = document.createElement('article'); d.className = 'cp';
      d.innerHTML = `<canvas width="600" height="338"></canvas><h3>${esc(nomPlanete(save, p))}</h3><p>${TYPES[p.type].nom}, ${SECTEURS[p.si].nom}. ${v.n} escale${v.n > 1 ? 's' : ''}.</p><ul>${decouvertes(p, v).map((x) => (x.vue ? `<li><b>${x.nom}.</b> ${x.t}</li>` : `<li class="nr">${x.nom} : à découvrir en revenant</li>`)).join('')}</ul><button class="lien">Renommer</button>`;
      cartePostale(d.querySelector('canvas')!, p, v.dec);
      d.querySelector<HTMLElement>('.lien')!.onclick = (e) => {
        const f = document.createElement('form'), i = document.createElement('input'), ok = document.createElement('button'); i.maxLength = 24; i.value = nomPlanete(save, p); i.setAttribute('aria-label', 'Nouveau nom'); ok.className = 'lien'; ok.textContent = 'Valider'; f.append(i, ok);
        f.onsubmit = (ev) => { ev.preventDefault(); v.nom = i.value.trim().slice(0, 24) || undefined; sauver(); dessinerCarnet(); }; (e.target as HTMLElement).replaceWith(f); i.select();
      };
      $('.cartes').append(d);
    }
    const G = $('.garde'), msg = G.querySelector('p')!;
    const zone = (t: string) => { let z = G.querySelector('textarea'); if (!z) { z = document.createElement('textarea'); z.setAttribute('aria-label', 'Texte de la sauvegarde'); G.append(z); } z.value = t; return z; };
    $('[data-exp]').onclick = async () => { const t = JSON.stringify({ app: 'interstellaire', save }); try { await navigator.clipboard.writeText(t); msg.textContent = 'Copiée. Colle-la dans une note pour la garder.'; } catch { zone(t).select(); msg.textContent = 'Copie ce texte et garde-le.'; } };
    $('[data-imp]').onclick = () => {
      const z = G.querySelector('textarea');
      if (!z?.value.trim()) { zone('').focus(); msg.textContent = 'Colle ta sauvegarde ci-dessous, puis appuie encore sur « Restaurer ».'; return; }
      try { const o = JSON.parse(z.value) as { app?: string; save?: unknown }; if (!['interstellaire', 'long-cours'].includes(o.app ?? '') || !o.save) throw new Error(); charger(nettoyerSave(o.save)); sauver(); aller('carnet'); $('.garde p').textContent = 'Sauvegarde restaurée.'; } catch { msg.textContent = 'Ce texte n’est pas une sauvegarde du jeu. Rien n’a changé.'; }
    };
  }

  /* ----- vol ----- */
  function partir(p: Planete, bal: Seance | null, prof: ProfilId) {
    Son.init(); if (!bal) delete save.balises[p.id];
    const s = bal ? reprendre(bal) : creerSeance(save, p, prof), t = bridge.getTelemetry();
    V = { s, p, pause: 'attente', w: 0, cad: t.cadence, ref: t.cadence || 85, z: 0, cle: '', tz: 0, bas: 0, dist: .3, q: 0, perdus: 0, socle: false, saveT: 0, bip: -1, iris: 40, irisN: hash(p.id + s.t), irisTxt: '', irisFin: 0, depart: s.i > 0, sprint: [0, 0, 0] };
    vitesse = 1; majDemo(); rendu?.ciel(p.si); rendu?.destination(p, !save.vus[p.id]); aller('vol'); dessinerPause(); hud();
  }
  let minuteur = 0;
  function toast(h: string) { const t = $('.toast'); t.innerHTML = h; t.classList.add('on'); clearTimeout(minuteur); minuteur = window.setTimeout(() => t.classList.remove('on'), 4200); }
  const flash = () => { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) $('.voile').animate([{ opacity: .75 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' }); };
  function finSprint() { // la pente du sprint suivant s'adapte, sans jamais demander un autre braquet
    if (!V) return; const [t, w, c] = V.sprint; V.sprint = [0, 0, 0];
    if (t > 8 && source === 'bluetooth') save.pente = ajusterPente(save.pente, w / t, c / t);
  }
  function evenement(d: Evenement) {
    if (!V) return;
    if (d.t === 'trouvaille') { toast(`${ICO[d.m]} Épave récupérée : +${nb(d.n)}`); Son.gain(); }
    if (d.t === 'prime') toast(`${ICO[d.m]} ${d.note} : +${nb(d.n)} ${NRES[d.m].toLowerCase()}`);
    if (d.t === 'segment') {
      const k = d.sg.k; finSprint(); V.dist = .3; V.iris = 35;
      if (d.sg.intense || k === 'asteroides') Son.alerte(); else if (k === 'recup' || k === 'saut') Son.descend(); else Son.monte();
      if (d.avant.k === 'chauffe' || d.avant.k === 'reprise') V.depart = true;
      if (k === 'saut' || d.avant.k === 'chauffe') flash(); garder();
    }
    if (d.t === 'palier') { finSprint(); if (d.e.cible > .85 || (d.e.p.cad || 0) > 88) Son.monte(); else Son.descend(); }
  }
  const mesure = (): Mesure => { const t = bridge.getTelemetry(), p = bridge.getProfile(); return { watts: V?.w ?? t.power, cadence: V?.cad ?? t.cadence, reference: V?.ref ?? 85, ftp: p.ftp * (p.effortScale || 1), jugeable: t.effortPhase !== 'easing' && t.effortPhase !== 'relief', monte: t.effortPhase === 'easing' }; };

  /** Passe du vrai home trainer à la simulation, ou l'inverse, sans jamais mélanger les deux sauvegardes. */
  function changerSource(n: typeof source) {
    if (!V) return; garder(); const { p, s } = V; source = n; charger(lire()); vitesse = 1; majDemo();
    if (n === 'simulator') { V.pause = 'attente'; V.socle = false; dessinerPause(); return; } // « Continuer en simulation » : même trajet, partie de démo
    V = null; $('.pause').hidden = true;
    if (destOuverte(save, p)) partir(p, save.balises[p.id] ?? null, s.prof); else aller('carte');
  }

  let prec = performance.now();
  function tic() {
    const now = performance.now(), dr = Math.min((now - prec) / 1000, 2); prec = now;
    const t = bridge.getTelemetry();
    Son.muet(!bridge.audio.isEnabled());
    if (!V) {
      demanderEffort(bridge, null, 0);
      if (t.source !== source && ecran !== 'arrivee') { source = t.source; charger(lire()); aller('carte'); }
      return;
    }
    if (source === 'bluetooth' && t.source !== source) { if (bridge.isPaused()) V.socle = true; else if (V.socle) changerSource(t.source); } else V.socle = false;
    if (source === 'simulator' && t.source !== source) { changerSource(t.source); return; }
    $('.pause').classList.toggle('sous', bridge.isPaused());
    const sim = source === 'simulator', rapide = sim && vitesse > 1, perdu = t.source !== source && !sim;
    if (perdu && V.pause !== 'perdu') { V.pause = 'perdu'; garder(); dessinerPause(); }
    if (bridge.isPaused() && !(V.pause === 'attente' || V.pause === 'perdu')) { Son.moteur(0, false); demanderEffort(bridge, V.pause ? null : etape(V.s), save.pente); return hud(); }
    V.w = t.power; V.cad = t.cadence;
    const roule = !perdu && !bridge.isPaused() && t.isPedaling;
    if (V.pause) {
      if (roule) { V.pause = null; V.bas = 0; $('.pause').hidden = true; }
      else { Son.moteur(0, false); demanderEffort(bridge, null, 0); return hud(); }
    }
    if (!roule) { V.bas += dr; if (V.bas > CFG.pauseSec) { V.pause = 'auto'; garder(); dessinerPause(); return hud(); } } else V.bas = 0;
    demanderEffort(bridge, etape(V.s), save.pente);
    let dt = dr * (sim ? vitesse : 1), fini = false;
    while (dt > 1e-6 && !fini) {
      const h = Math.min(dt, .5), e = etape(V.s); dt -= h;
      if (rapide) { V.cad = e.p.cad ?? (e.p.sprint ? 102 : 86); V.w = e.cible * mesure().ftp; }
      const m = mesure(), ev = evaluer(e, m); V.ref += (V.cad - V.ref) * (1 - Math.exp(-h / (e.p.stable ? 45 : 8)));
      if (e.p.sprint && e.dans > 5) { V.sprint[0] += h; V.sprint[1] += (h * m.watts) / (e.cible * m.ftp); V.sprint[2] += h * m.cadence; }
      if (e.sg.k === 'pirates') V.dist = clamp(V.dist + h * (e.p.sprint ? (ev.z ? -.004 : .39 / e.p.d + .004) : -.0035), .06, 1);
      fini = avancer(V.s, h, m, save.mod.soute, evenement);
    }
    if (!fini) {
      const e = etape(V.s), r = Math.ceil(e.reste);
      if (r <= 3 && r > 0 && r !== V.bip && !rapide) { V.bip = r; Son.bip(); } if (r > 3) V.bip = -1;
      if (e.sg.k === 'croisiere' && (V.iris -= dr * vitesse) < 0) { V.iris = 110; V.irisTxt = IRIS[++V.irisN % IRIS.length]; V.irisFin = V.s.t + 22; }
      if ((V.saveT += dr) > 5) { V.saveT = 0; garder(); }
    }
    Son.moteur(V.w / mesure().ftp, true); hud(); if (fini) finir();
  }

  const texte = (el: HTMLElement, t: string) => { if (el.textContent !== t) el.textContent = t; };
  const H = { phase: $('.phase'), ordre: $('.ordre'), recit: $('.recit'), total: $('.total'), retard: $('.retard'), vit: $('.vit'), droite: $('.bordd'), w: $('.watts b'), cw: $('.watts span'), c: $('.cadence b'), cc: $('.cadence span') };
  function hud() {
    if (!V) return;
    const s = V.s, e = etape(s), k = e.sg.k, m = mesure(), ev = evaluer(e, m), t = bridge.getTelemetry(), now = performance.now(), rapide = vitesse > 1, sprint = !!e.p.sprint;
    const c = ev.z + ev.axe; if (c !== V.cle) { V.cle = c; V.tz = now; } if (now - V.tz > 1100 || rapide) V.z = ev.z;
    const doux = e.dans < CFG.graceSec, z = doux ? 0 : V.z, relief = t.effortPhase === 'relief' && !rapide;
    vol.classList.toggle('bas', z < 0); vol.classList.toggle('trop', z > 0); vol.classList.toggle('sprint', sprint);
    texte(H.phase, e.sg.lab);
    texte(H.ordre, relief ? 'Relance la cadence' : z ? (ev.axe === 'cad' ? (z < 0 ? 'Mouline plus vite' : 'Ralentis la cadence') : 'Accélère !') : e.p.txt);
    const iris = k === 'croisiere' && !!V.irisTxt && s.t < V.irisFin; H.recit.classList.toggle('iris', iris || relief);
    texte(H.recit, relief ? 'La résistance s’allège pour t’aider.' : iris ? V.irisTxt : k === 'croisiere' ? `Cap sur ${nomPlanete(save, V.p)}.` : RECIT[k]);
    texte(H.w, String(Math.round(m.watts)));
    const max = e.cible * m.ftp, perdus = (V.perdus = (m.monte && !rapide) || V.pause || e.dans < CFG.vitesse.graceSec ? 0 : surplus(s.wl ?? m.watts, max)), lent = (s.v ?? 1) < .97;
    vol.classList.toggle('lent', lent); vol.classList.toggle('exces', perdus > 0);
    texte(H.cw, m.monte && !rapide ? 'watts, ça monte' : perdus ? `${Math.round(perdus)} watts perdus` : lent ? `ralenti, vise ${Math.round(max)} W` : `vitesse max à ${Math.round(max)} W`);
    H.vit.style.setProperty('--w', clamp(m.watts / max, 0, 1).toFixed(3)); H.vit.style.setProperty('--s', (perdus ? clamp(m.watts / max - 1, 0, .3) / .3 : 0).toFixed(3));
    texte(H.retard, (s.retard ?? 0) >= 20 ? `+${mmss(s.retard ?? 0)}` : '');
    texte(H.c, m.cadence > 0 ? String(Math.round(m.cadence)) : '–'); texte(H.cc, 'tours/min');
    texte(H.total, mmss(resteTotal(s)));
    const dr = RES.map((r) => (s.gains[r] >= 1 ? res(r, s.gains[r]) : '')).join('') + `<span class="mult">Endurance ×${virgule(CFG.multi(s.ts))}</span>`; if (H.droite.innerHTML !== dr) H.droite.innerHTML = dr;
    V.q = clamp(s.st / e.sg.d, 0, 1);
    const avance = k === 'pirates' ? V.dist : V.q, visee = e.cible * m.ftp, sous = e.sg.steps.length > 1 && k !== 'croisiere' ? (e.sg.n ? `sprint ${Math.floor(e.idx / 2) + 1} sur ${e.sg.n}` : `virage ${e.idx + 1} sur ${e.sg.steps.length}`) : suite(s);
    const couleur = z < 0 ? '#8fc4ff' : z > 0 ? '#ff5b38' : '#7be0cd';
    dessinerCadran(cadran, sprint ? { min: visee * .3, max: visee * 1.5, lo: ev.lo, hi: visee * 1.5, val: m.watts, repere: '', couleur, avance, temps: mmss(Math.ceil(e.reste)), sous }
      : { min: 40, max: 120, lo: ev.lo, hi: ev.hi, val: m.cadence || 40, repere: e.p.cad ? String(e.p.cad) : '', couleur, avance, temps: mmss(Math.ceil(e.reste)), sous });
    dessinerProfil(profil, s.plan, somme(s.plan.slice(0, s.i)) + s.st);
  }
  function suite(s: Seance) { const n = s.plan[s.i + 1]; return n ? 'puis ' + (EVN[n.k] ?? { saut: 'saut', croisiere: 'croisière', recup: 'récupération', anomalie: 'anomalie', approche: 'approche', chauffe: '', reprise: '' }[n.k as string] ?? '') : 'dernière ligne droite'; }

  function dessinerPause() {
    if (!V) return; const P = $('.pause'), s = V.s, e = etape(s), fin = e.sg.k === 'approche' && s.st > e.sg.d / 3; P.hidden = false;
    const titre = V.pause === 'perdu' ? 'Signal perdu' : V.pause === 'attente' ? 'Pédale pour partir' : 'Le vaisseau dérive';
    const txt = V.pause === 'perdu' ? 'Le home trainer ne répond plus. Reconnecte-le avec le bouton Bluetooth en haut : le trajet reprendra ici.' : V.pause === 'auto' ? 'Pédale pour repartir. La résistance reviendra en douceur.'
      : s.t > 0 ? `Reprise à la balise, encore ${mmss(resteTotal(s))}.${s.plan[s.i].k === 'reprise' ? ' On commence par réchauffer le moteur.' : ''}` : `Cap sur ${nomPlanete(save, V.p)}, ${V.p.min} minutes. Aucune résistance au début, puis elle monte en douceur pendant que le réacteur chauffe.`;
    P.innerHTML = `<h2>${titre}</h2><p>${esc(txt)}</p><div>${fin ? '<button class="aller" data-att>Atterrir maintenant</button>' : ''}<button class="lien" data-rentrer>${s.t > 0 ? 'Poser une balise et rentrer' : 'Revenir à la carte'}</button></div>`;
    $('[data-rentrer]').onclick = rentrer;
    if (fin) $('[data-att]').onclick = () => finir();
  }
  function rentrer() {
    if (!V) return; const s = V.s; Son.moteur(0, false); $('.pause').hidden = true;
    if (s.t > 0) { ecrireJournal(save, s, encaisser(save, s), false); s.maj = Date.now(); save.balises[s.pid] = s; }
    sauver(); vueSect = V.p.si; sel = null; V = null; aller('carte');
  }
  function finir() {
    if (!V) return; const s = V.s, r = arriver(save, s), v = save.vus[r.p.id], juste = s.juge ? s.zone / s.juge : 1; V = null; sauver();
    Son.moteur(0, false); Son.arrivee(); $('.pause').hidden = true; flash(); rendu?.destination(r.p, false);
    bridge.reportScore(Math.round(r.pc * 10) / 10, { planete: nomPlanete(save, r.p), minutes: Math.round(s.t / 60) });
    const R = $('.recit-arr');
    R.innerHTML = `<div><canvas width="920" height="518"></canvas><h1>${esc(nomPlanete(save, r.p))}</h1><button class="aller">Revenir à la carte</button></div><div><p>${TYPES[r.p.type].nom}. ${r.premiere ? 'Personne ne s’y était encore posé.' : `Escale numéro ${v.n}.`} ${mmss(s.t)} de vol, ${nb((s.kJ * 1000) / Math.max(1, s.t))} W de moyenne, ${nb(juste * 100)} % du temps au bon rythme.</p>
      <div class="gal">Galaxie découverte : ${pourcent(r.pc)} %${r.pc > r.pcAvant ? ` <u>+${virgule(r.pc - r.pcAvant)}</u>` : ''}</div><div class="trace"><i style="width:${r.pcAvant}%"></i><u style="left:${r.pcAvant}%;width:${r.pc - r.pcAvant}%"></u></div>
      <div class="gagne">${RES.map((k) => res(k, s.gains[k], '+')).join('')}</div>
      <ul>${decouvertes(r.p, v, r.avant).map((d) => (d.vue ? `<li class="${d.neuve ? '' : 'vieux'}"><b>${d.nom}.</b> ${d.t}</li>` : '')).join('')}</ul>${r.dec < 4 ? `<p>Encore ${4 - r.dec} découverte${4 - r.dec > 1 ? 's' : ''} à faire ici, au prochain passage.</p>` : ''}${r.frag ? `<p class="frag">${r.frag}</p>` : ''}</div>`;
    cartePostale(R.querySelector('canvas')!, r.p, r.dec); R.querySelector<HTMLElement>('.aller')!.onclick = () => { vueSect = r.p.si; sel = null; aller('carte'); };
    aller('arrivee'); R.scrollTop = 0;
  }

  /* ----- accélération, seulement en simulation, pour essayer un trajet entier ----- */
  function majDemo() { demo.hidden = source !== 'simulator'; demo.textContent = vitesse > 1 ? `Démo accélérée ×${vitesse}` : 'Accélérer la démo'; }
  demo.onclick = () => { vitesse = { 1: 5, 5: 20, 20: 60 }[vitesse] ?? 1; majDemo(); };

  /* ----- place laissée aux barres du socle ----- */
  let basSim = 0, etatSocle = '';
  function mesurerSocle() {
    const cadre = racine.getBoundingClientRect(); let b = 0, gauche = 0;
    document.querySelectorAll('.sim-bar,.resistance-bar').forEach((el) => { const r = el.getBoundingClientRect(); if (r.height && r.bottom > cadre.bottom - 40) { b = Math.max(b, cadre.bottom - r.top + 4); gauche = r.left; } });
    b = Math.min(Math.round(b), cadre.height * .4);
    const cotes = cadre.width > cadre.height && b > 0 && gauche > cadre.left + 150, v = `${b} ${cotes} ${cadre.width > cadre.height}`;
    if (v !== etatSocle) { etatSocle = v; basSim = b; jeu.style.setProperty('--bas', b + 'px'); jeu.style.setProperty('--basc', (cotes ? 0 : b) + 'px'); jeu.classList.toggle('serre', cadre.width > cadre.height && b > cadre.height * .25); if (ecran === 'carte') dessinerCarte(); }
  }

  /* ----- boucle d'affichage ----- */
  let raf = 0, tImg = performance.now();
  function boucle(t: number) {
    raf = requestAnimationFrame(boucle); const dt = Math.max(0, (t - tImg) / 1000); tImg = t; if (!rendu) return;
    const W = jeu.clientWidth, Ha = jeu.clientHeight, port = W < Ha;
    let f: Vue = { vue: 'carte' };
    if (ecran === 'vaisseau') f = { vue: 'hangar', focus: mods.indexOf(focus), droite: port ? 0 : W * .04, bas: port ? Ha * .5 : 0 };
    if (ecran === 'arrivee') f = { vue: 'arrivee' };
    if (V) {
      const e = etape(V.s), k = e.sg.k === 'reprise' || e.sg.k === 'recup' ? 'croisiere' : e.sg.k;
      f = { vue: 'vol', w: V.w / mesure().ftp, vit: V.s.v ?? 1, surplus: clamp(V.perdus / (e.cible * mesure().ftp) / .2, 0, 1), k, q: V.q, z: V.pause || e.dans < CFG.graceSec ? 0 : V.z, chaud: k === 'chauffe' ? V.q : 1, sprint: !!e.p.sprint, dist: V.dist, arr: 1 - resteTotal(V.s) / somme(V.s.plan), marche: !V.pause && !bridge.isPaused(), bas: port ? basSim + Ha * .3 : Math.max(basSim, Ha * .4), haut: port ? 130 : 60, depart: V.depart };
    }
    rendu.image(f, dt);
  }

  const police = new FontFace('Saira', `url(${saira})`, { weight: '100 900', stretch: '50% 125%' });
  police.load().then((p) => { document.fonts.add(p); if (ecran === 'carte') dessinerCarte(); }).catch(() => { /* police de secours */ });
  const surTaille = new ResizeObserver(() => { mesurerSocle(); if (ecran === 'carte') dessinerCarte(); if (V) hud(); });
  const surCache = () => { if (document.hidden) garder(); };
  charger(lire()); mesurerSocle(); aller('carte'); surTaille.observe(jeu);
  document.addEventListener('visibilitychange', surCache); window.addEventListener('pagehide', garder);
  const horloge = window.setInterval(tic, 100), regle = window.setInterval(mesurerSocle, 800); raf = requestAnimationFrame(boucle);

  if (import.meta.env.DEV) Object.assign(racine, { essai: { get V() { return V; }, get save() { return save; }, charger, aller, partir, PLANETES, arreterRendu: () => cancelAnimationFrame(raf) } });

  return {
    restart: () => { if (!V) return; const p = V.p, prof = V.s.prof; if (V.s.t > 0) ecrireJournal(save, V.s, encaisser(save, V.s), false); delete save.balises[p.id]; sauver(); partir(p, null, prof); },
    dispose: () => {
      garder(); clearInterval(horloge); clearInterval(regle); clearTimeout(minuteur); cancelAnimationFrame(raf); surTaille.disconnect();
      document.removeEventListener('visibilitychange', surCache); window.removeEventListener('pagehide', garder); document.fonts.delete(police);
      Son.fermer(); rendu?.fermer(); racine.remove();
    },
  };
}
