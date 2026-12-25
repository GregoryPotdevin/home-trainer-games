import {
  ECHELLES,
  FACTEUR_INTENSITE,
  UPGRADES,
  universCourant,
  type DureeSeance,
  type IdUpgrade,
  type Intensite,
} from './constantes';
import { formaterDuree, formaterMasse, formaterMiettes, masseCourte } from './format';
import {
  coutUpgrade,
  endurance,
  masseActuelle,
  prochainUpgrade,
  progresEchelle,
  type Partie,
  type Phase,
} from './logique';
import type { Progression } from './sauvegarde';

export const CSS = `
.tn{position:absolute;inset:0;pointer-events:none;z-index:10;overflow:hidden;user-select:none;-webkit-user-select:none;
 color:#fff;font-family:'Outfit','Segoe UI',Roboto,sans-serif;font-variant-numeric:tabular-nums;--or:#ffb35c;--bas:76px;--centre:76px;
 --g:max(18px,env(safe-area-inset-left));--d:max(18px,env(safe-area-inset-right))}
.tn button{font:inherit;color:inherit;pointer-events:auto;cursor:pointer;touch-action:manipulation}
.tn-j>div{position:absolute;text-shadow:0 0 3px rgba(4,4,12,.75),0 2px 14px rgba(4,4,12,.85)}
.tn-masse{left:var(--g);top:12px;max-width:min(44vw,520px)}
.tn-masse b{display:block;font-size:clamp(44px,13vmin,92px);line-height:.95;font-weight:800;letter-spacing:-.02em}
.tn-masse span{display:block;font-size:clamp(17px,4.8vmin,30px);font-weight:600;line-height:1.1;color:#ffe3c2}
.tn-ech{margin-top:9px;font-size:clamp(14px,3.6vmin,21px);font-weight:600;line-height:1.2}
.tn-jauge{height:9px;border-radius:5px;background:rgba(8,8,18,.55);overflow:hidden;margin-top:5px;width:min(34vw,330px);box-shadow:0 0 0 1px rgba(255,255,255,.22)}
.tn-jauge i{display:block;height:100%;width:100%;background:var(--or);transform-origin:left;transform:scaleX(0)}
.tn-droite{right:var(--d);top:12px;text-align:right}
.tn-droite b{display:block;font-size:clamp(28px,8vmin,54px);font-weight:700;line-height:1}
.tn-droite em{display:block;font-style:normal;font-size:clamp(14px,3.6vmin,21px);font-weight:600;margin-top:4px;color:#ffe3c2}
.tn-miettes{margin-top:8px;min-height:44px;padding:6px 14px;border-radius:22px;border:0;background:rgba(8,8,18,.62)!important;font-weight:700!important;font-size:clamp(14px,3.6vmin,20px)!important;box-shadow:0 0 0 1.5px rgba(255,255,255,.28)}
.tn-miettes.pret{background:var(--or)!important;color:#241202!important;box-shadow:none;text-shadow:none}
.tn-watts{left:var(--g);bottom:var(--bas);line-height:.95}
.tn-watts b{font-size:clamp(50px,15vmin,104px);font-weight:800;letter-spacing:-.02em}
.tn-watts small{font-size:clamp(17px,4.6vmin,28px);font-weight:600;margin-left:4px}
.tn-watts p{margin:3px 0 0;font-size:clamp(17px,4.8vmin,30px);font-weight:600}
.tn-watts p u{text-decoration:none;color:#9ff0c0}
.tn-phase{right:var(--d);bottom:var(--bas);text-align:right;max-width:46vw}
.tn-phase b{display:block;font-size:clamp(22px,6.4vmin,42px);font-weight:700;line-height:1.05}
.tn-phase span{display:block;font-size:clamp(15px,4vmin,24px);font-weight:600;color:#ffe3c2;margin-top:3px}
.tn-phase .tn-jauge{margin-left:auto;width:min(26vw,230px);margin-top:8px}
.tn-phase .tn-jauge i{background:#fff}
.tn-defi{left:50%;top:clamp(56px,17vh,150px);transform:translateX(-50%);text-align:center;width:min(48vw,640px);opacity:0;transition:opacity .3s}
.tn-defi.on{opacity:1}
.tn-defi b{display:block;font-size:clamp(26px,8.2vmin,58px);font-weight:800;line-height:1}
.tn-defi span{display:block;font-size:clamp(14px,3.8vmin,23px);font-weight:600;margin-top:5px;line-height:1.2}
.tn-defi .tn-jauge{width:100%;height:16px;border-radius:8px;margin-top:9px}
.tn-defi .tn-jauge i{background:linear-gradient(90deg,#ff5a2c,#ffd27a)}
.tn-mot{left:50%;bottom:calc(var(--centre) + 2px);transform:translateX(-50%);width:min(44vw,600px);text-align:center;opacity:0;transition:opacity .35s}
.tn-mot.on{opacity:1}
.tn-mot b{display:block;font-size:clamp(17px,4.8vmin,30px);font-weight:700;color:var(--or);line-height:1.1}
.tn-mot span{display:block;font-size:clamp(16px,4.4vmin,27px);font-weight:500;line-height:1.2;margin-top:3px}
.tn-titre{left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;padding:0 6vw;opacity:0;transition:opacity .6s}
.tn-titre.on{opacity:1}
.tn-titre b{display:block;font-size:clamp(44px,15vmin,120px);font-weight:800;line-height:.95;letter-spacing:-.02em}
.tn-titre span{display:block;font-size:clamp(18px,5vmin,34px);font-weight:500;margin-top:10px;line-height:1.2}
.tn-gain{left:50%;top:44%;font-size:clamp(20px,6vmin,44px);font-weight:800;color:#ffe08a;animation:tnGain 1.5s ease-out forwards;white-space:nowrap}
@keyframes tnGain{0%{transform:translate(-50%,0) scale(.6);opacity:0}15%{transform:translate(-50%,-14px) scale(1.12);opacity:1}100%{transform:translate(-50%,-90px) scale(.95);opacity:0}}
.tn-pan{position:absolute;inset:0;display:none;pointer-events:auto;background:rgba(6,5,16,.8);padding:56px var(--d) var(--centre) var(--g)}
.tn-pan.on{display:block}
.tn-pan.leger{background:linear-gradient(90deg,rgba(6,5,16,.86) 30%,rgba(6,5,16,.55) 58%,rgba(6,5,16,0) 88%)}
.tn-int{max-width:900px;max-height:100%;margin:0 auto;overflow-y:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding-bottom:14px}
.tn-pan.leger .tn-int{margin:0;max-width:min(60vw,760px)}
.tn-pan h2{margin:0;font-size:clamp(38px,12vmin,84px);font-weight:800;line-height:.92;letter-spacing:-.02em}
.tn-pan h3{margin:18px 0 8px;font-size:18px;font-weight:700}
.tn-pan p{margin:8px 0;font-size:clamp(16px,4vmin,20px);line-height:1.35;max-width:62ch}
.tn-pan p.note{font-size:15px;color:#d9d4e6}
.tn-choix{display:flex;flex-wrap:wrap;gap:8px}
.tn-choix button{min-height:48px;padding:8px 18px;border-radius:24px;border:1.5px solid rgba(255,255,255,.34);background:rgba(255,255,255,.07);font-weight:600;font-size:17px}
.tn-choix button.on{background:#fff;color:#120c22;border-color:#fff}
.tn-go{margin-top:20px;min-height:60px;padding:10px 34px;border:0;border-radius:30px;background:var(--or);color:#241202!important;font-weight:800!important;font-size:22px!important}
.tn-go2{margin:20px 0 0 10px;min-height:52px;padding:10px 20px;border:1.5px solid rgba(255,255,255,.34);border-radius:30px;background:transparent;font-weight:600!important;font-size:17px!important}
.tn-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px 36px}
.tn-up{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px;margin-top:12px}
.tn-up button{display:grid;grid-template-columns:46px minmax(0,1fr) auto;gap:12px;align-items:center;text-align:left;min-height:72px;padding:10px 14px;border-radius:16px;border:1.5px solid rgba(255,255,255,.2);background:rgba(20,16,38,.75);opacity:.62}
.tn-up button.ok{opacity:1;border-color:var(--or)}
.tn-up svg{width:46px;height:46px}
.tn-up b{display:block;font-size:18px;font-weight:700;line-height:1.15}
.tn-up span{font-size:15px;line-height:1.2;color:#e3ddef}
.tn-up i{font-style:normal;font-weight:800;font-size:18px;color:var(--or)}
.tn-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px 22px;margin-top:16px}
.tn-stats div b{display:block;font-size:clamp(28px,8vmin,46px);font-weight:800;line-height:1}
.tn-stats div span{font-size:15px;color:#d9d4e6}
@media (orientation:portrait){
 .tn-masse{top:58px;max-width:62vw}.tn-masse b{font-size:clamp(46px,14.5vw,92px)}
 .tn-masse .tn-jauge{width:56vw}
 .tn-droite{top:58px}.tn-droite b{font-size:clamp(26px,8vw,54px)}
 .tn-defi{top:auto;bottom:calc(var(--bas) + 136px);width:90vw}.tn-mot{bottom:calc(var(--bas) + 136px);width:92vw}
 .tn-phase{max-width:52vw}.tn-phase .tn-jauge{width:40vw}
 .tn-cols{grid-template-columns:minmax(0,1fr)}
 .tn-pan.leger{background:linear-gradient(180deg,rgba(6,5,16,.8) 55%,rgba(6,5,16,.35))}.tn-pan.leger .tn-int{max-width:none}
 .tn-defi.on+.tn-mot{opacity:0}
}
@media (orientation:landscape) and (max-height:480px){
 .tn-defi{top:54px;width:34vw}.tn-masse .tn-jauge{width:27vw}.tn-pan h3{margin-top:12px}
 .tn-titre{top:46%}
}
@media (prefers-reduced-motion:reduce){.tn-gain{animation-duration:.01s}}
`;

const NOMS_PHASES: Record<Phase, string> = {
  echauffement: 'Échauffement',
  croisiere: 'Croisière',
  morceau: 'Gros morceau',
  digestion: 'Digestion',
  emballement: 'Disque emballé',
  dezoom: 'Changement d’échelle',
  bigbang: 'Big Bang',
  calme: 'Retour au calme',
  fini: 'Séance finie',
};

const ICONES: Record<IdUpgrade, string> = {
  horizon: '<circle cx="24" cy="24" r="11" fill="#05040c" stroke="#ffb35c" stroke-width="3"/><circle cx="24" cy="24" r="19" fill="none" stroke="#ffb35c" stroke-width="1.6" stroke-dasharray="5 5"/>',
  attraction: '<circle cx="24" cy="24" r="5" fill="#05040c" stroke="#8fd0ff" stroke-width="2.5"/><path d="M6 10 Q20 10 21 18 M42 38 Q28 38 27 30 M38 6 Q38 20 30 21 M10 42 Q10 28 18 27" fill="none" stroke="#8fd0ff" stroke-width="3" stroke-linecap="round"/>',
  disque: '<ellipse cx="24" cy="24" rx="21" ry="7" fill="none" stroke="#ff8a4a" stroke-width="5"/><circle cx="24" cy="22" r="8" fill="#05040c"/><path d="M4 26 Q24 38 44 26" fill="none" stroke="#ffd27a" stroke-width="3"/>',
  digestion: '<path d="M10 16 Q24 4 38 16 Q46 32 24 42 Q2 32 10 16Z" fill="none" stroke="#9ff0c0" stroke-width="3"/><path d="M16 24 Q20 18 24 24 T32 24" fill="none" stroke="#9ff0c0" stroke-width="3" stroke-linecap="round"/>',
  jets: '<path d="M24 20 L18 2 H30Z M24 28 L18 46 H30Z" fill="#a9b8ff"/><ellipse cx="24" cy="24" rx="15" ry="4.5" fill="none" stroke="#a9b8ff" stroke-width="3"/>',
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, classe: string, html = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = classe;
  e.innerHTML = html;
  return e;
};

export interface OptionsMenu {
  simulateur: boolean;
  bluetoothAbsent: boolean;
  essai: number;
  sauvegardeOk: boolean;
}

export interface ActionsHud {
  demarrer: (reprendre: boolean) => void;
  regler: (d: DureeSeance, i: Intensite) => void;
  essai: (vitesse: number) => void;
  acheter: (id: IdUpgrade) => void;
  auto: (v: boolean) => void;
  passer: () => void;
  calmer: () => void;
  finir: () => void;
  menu: () => void;
  effacer: () => void;
}

export interface Hud {
  racine: HTMLDivElement;
  maj: (p: Partie, watts: number, cadence: number, ftp: number) => void;
  mot: (titre: string, texte: string, ms?: number) => void;
  titre: (t: string, s: string, ms: number) => void;
  gain: (t: string) => void;
  menu: (prog: Progression, o: OptionsMenu) => void;
  compteARebours: (s: number | null) => void;
  boutique: (prog: Progression | null, arret?: string) => void;
  boutiqueOuverte: () => boolean;
  bilan: (p: Partie) => void;
  fermer: () => void;
  dispose: () => void;
}

export function creerHud(conteneur: HTMLElement, act: ActionsHud): Hud {
  const racine = el('div', 'tn');
  const jeu = el('div', 'tn-j', `
    <div class="tn-masse"><b data-k="m"></b><span data-k="u"></span><div class="tn-ech" data-k="e"></div><div class="tn-jauge"><i data-k="ej"></i></div></div>
    <div class="tn-droite"><b data-k="t"></b><em data-k="x"></em><button type="button" class="tn-miettes" data-k="mi"></button></div>
    <div class="tn-watts"><b data-k="w"></b><small>W</small><p data-k="c"></p></div>
    <div class="tn-phase"><b data-k="p"></b><span data-k="pc"></span><div class="tn-jauge"><i data-k="pj"></i></div></div>
    <div class="tn-defi" data-k="d"><b data-k="dn"></b><span data-k="dt"></span><div class="tn-jauge"><i data-k="dj"></i></div></div>
    <div class="tn-mot" data-k="mo"><b data-k="mt"></b><span data-k="ms"></span></div>
    <div class="tn-titre" data-k="ti"><b data-k="tt"></b><span data-k="ts"></span></div>`);
  const pan = el('div', 'tn-pan');
  racine.append(jeu, pan);
  conteneur.appendChild(racine);
  const q = Object.fromEntries([...jeu.querySelectorAll<HTMLElement>('[data-k]')].map((e) => [e.dataset.k!, e])) as Record<string, HTMLElement>;

  const minuteries = new Map<string, number>();
  const apres = (cle: string, ms: number, f: () => void) => {
    clearTimeout(minuteries.get(cle));
    minuteries.set(cle, window.setTimeout(f, ms));
  };
  const txt = (e: HTMLElement, s: string) => {
    if (e.textContent !== s) e.textContent = s;
  };
  const jauge = (e: HTMLElement, v: number) => {
    e.style.transform = `scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})`;
  };

  // La barre du simulateur ou de résistance occupe le bas : les messages passent au-dessus.
  const eviterBarres = () => {
    const barre = document.querySelector('.sim-bar, .resistance-bar');
    const h = barre ? window.innerHeight - barre.getBoundingClientRect().top + 10 : 18;
    racine.style.setProperty('--centre', `${Math.round(h)}px`);
    const etroit = window.innerWidth < 760;
    racine.style.setProperty('--bas', `${Math.round(etroit ? h : 18)}px`);
  };
  eviterBarres();
  const veille = window.setInterval(eviterBarres, 700);

  let ouvert: 'rien' | 'menu' | 'boutique' | 'bilan' = 'rien';
  let effacerArme = false;
  let dernierProg: Progression | null = null;
  let derniereOpt: OptionsMenu | null = null;
  let dernierArret = '';

  const montrer = (quoi: typeof ouvert, html: string, leger = false) => {
    ouvert = quoi;
    pan.innerHTML = `<div class="tn-int">${html}</div>`;
    pan.classList.add('on');
    pan.classList.toggle('leger', leger);
    jeu.style.visibility = 'hidden';
  };
  const fermer = () => {
    ouvert = 'rien';
    pan.classList.remove('on');
    pan.innerHTML = '';
    jeu.style.visibility = 'visible';
  };

  const rendreMenu = () => {
    const g = dernierProg!;
    const o = derniereOpt!;
    const uni = universCourant(g.univers);
    const neuf = g.points === 0 && g.echelle === 0 && g.univers === 0;
    const b = (attr: string, lib: string, on: boolean) => `<button type="button" ${attr} class="${on ? 'on' : ''}" aria-pressed="${on}">${lib}</button>`;
    const durees: Array<[DureeSeance, string]> = [[0, 'Libre'], [20, '20 min'], [40, '40 min'], [60, '60 min']];
    const ints: Array<[Intensite, string]> = [['douce', 'Douce'], ['normale', 'Normale'], ['costaude', 'Costaude']];
    montrer('menu', `
      <h2>Trou noir</h2>
      <p>${neuf ? 'Vous venez d’hériter d’un trou noir d’un gramme. Pédalez pour le nourrir. Il commencera par un caillou.' : `Il pèse ${masseCourte(masseActuelle(g))} et grignote ${ECHELLES[g.echelle].nom.toLowerCase()} (${Math.round(progresEchelle(g) * 100)} %).${g.graines ? ` Big Bangs : ${g.graines}, gains de base ×${(1 + g.graines * 0.5).toLocaleString('fr-FR')}.` : ''}`}</p>
      ${g.univers ? `<p class="note">${uni.nom}. ${uni.description}</p>` : ''}
      <div class="tn-cols"><div><h3>Durée</h3><div class="tn-choix">${durees.map(([v, l]) => b(`data-duree="${v}"`, l, g.duree === v)).join('')}</div></div>
      <div><h3>Intensité</h3><div class="tn-choix">${ints.map(([v, l]) => b(`data-int="${v}"`, l, g.intensite === v)).join('')}</div></div></div>
      ${g.seance ? `<button type="button" class="tn-go" data-a="reprendre">Reprendre à ${formaterDuree(g.seance.ecouleSec)}</button><button type="button" class="tn-go2" data-a="go">Nouvelle séance</button>` : '<button type="button" class="tn-go" data-a="go">C’est parti</button>'}
      <p class="note" data-k="car"></p>
      ${o.bluetoothAbsent ? '<p class="note">Bluetooth indisponible dans cette page : le home trainer ne peut pas s’y connecter. La partie se joue en simulation avec les curseurs du bas.</p>' : ''}
      ${o.sauvegardeOk ? '' : '<p class="note">Ce navigateur refuse d’enregistrer la progression : elle sera perdue en quittant.</p>'}
      ${o.simulateur ? `<h3>Mode simulation</h3><div class="tn-choix">${([[0, 'Je règle les watts'], [1, 'Pilote automatique'], [10, 'Accéléré ×10'], [60, 'Accéléré ×60']] as const).map(([v, l]) => b(`data-essai="${v}"`, l, o.essai === v)).join('')}</div><p class="note">Le pilote automatique joue sur une progression d’essai séparée de la vôtre.</p>` : ''}
      ${neuf ? '' : '<button type="button" class="tn-go2" style="margin-left:0" data-a="effacer">Tout effacer</button>'}`, true);
  };

  const rendreBoutique = () => {
    const g = dernierProg!;
    montrer('boutique', `
      <h2 style="font-size:clamp(30px,9vmin,60px)">${Math.floor(g.miettes).toLocaleString('fr-FR')} miette${g.miettes >= 2 ? 's' : ''}</h2>
      <p>${dernierArret || 'Chaque upgrade augmente ce que vos watts rapportent. L’effort demandé ne change pas.'}</p>
      <div class="tn-up">${UPGRADES.map((u) => {
        const c = coutUpgrade(g, u.id);
        return `<button type="button" data-up="${u.id}" class="${g.miettes >= c ? 'ok' : ''}"><svg viewBox="0 0 48 48" aria-hidden="true">${ICONES[u.id]}</svg><span><b>${u.nom}, niveau ${g.niveaux[u.id]}</b>${u.effet}</span><i>${formaterMiettes(c)}</i></button>`;
      }).join('')}</div>
      <div class="tn-choix" style="margin-top:16px"><button type="button" data-auto="1" class="${g.upgradesAuto ? 'on' : ''}">Achat automatique</button><button type="button" data-auto="0" class="${g.upgradesAuto ? '' : 'on'}">Je choisis</button></div>
      <button type="button" class="tn-go" data-a="fermer">Continuer</button><button type="button" class="tn-go2" data-a="calmer">Retour au calme</button><button type="button" class="tn-go2" data-a="finir">Finir la séance</button>`);
  };

  const clic = (e: Event) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    e.stopPropagation();
    const d = b.dataset;
    if (b === q.mi) {
      if (dernierProg) {
        dernierArret = '';
        rendreBoutique();
      }
    } else if (d.duree !== undefined) act.regler(Number(d.duree) as DureeSeance, dernierProg!.intensite);
    else if (d.int) act.regler(dernierProg!.duree, d.int as Intensite);
    else if (d.essai !== undefined) act.essai(Number(d.essai));
    else if (d.up) act.acheter(d.up as IdUpgrade);
    else if (d.auto !== undefined) act.auto(d.auto === '1');
    else if (d.a === 'go') act.demarrer(false);
    else if (d.a === 'reprendre') act.demarrer(true);
    else if (d.a === 'fermer') fermer();
    else if (d.a === 'calmer') { fermer(); act.calmer(); }
    else if (d.a === 'finir') { fermer(); act.finir(); }
    else if (d.a === 'menu') act.menu();
    else if (d.a === 'passer') act.passer();
    else if (d.a === 'effacer') {
      if (effacerArme) {
        effacerArme = false;
        act.effacer();
      } else {
        effacerArme = true;
        b.textContent = 'Appuyer encore pour tout effacer';
        apres('eff', 4000, () => {
          effacerArme = false;
          if (b.isConnected) b.textContent = 'Tout effacer';
        });
      }
    }
  };
  racine.addEventListener('click', clic);

  const passer = el('button', 'tn-go2', 'Déjà chaud, passer');
  passer.type = 'button';
  passer.dataset.a = 'passer';
  passer.style.cssText = 'margin:8px 0 0;min-height:44px;padding:6px 16px;font-size:16px;background:rgba(8,8,18,.6);display:none';
  jeu.querySelector('.tn-phase')!.appendChild(passer);

  return {
    racine,
    maj: (p, watts, cadence, ftp) => {
      dernierProg = p.prog;
      const [n, u] = formaterMasse(masseActuelle(p.prog));
      txt(q.m, n);
      txt(q.u, u);
      const e = ECHELLES[p.prog.echelle];
      txt(q.e, `${e.nom} ${Math.floor(progresEchelle(p.prog) * 100)} %`);
      jauge(q.ej, progresEchelle(p.prog));
      txt(q.t, formaterDuree(p.duree ? p.duree * 60 - p.ecoule : p.ecoule));
      txt(q.x, `Endurance ×${endurance(p.ecoule).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
      const pret = !p.prog.upgradesAuto && p.prog.miettes >= coutUpgrade(p.prog, prochainUpgrade(p.prog));
      txt(q.mi, pret ? 'Upgrade prêt' : `${formaterMiettes(p.prog.miettes)} miette${p.prog.miettes >= 2 ? 's' : ''}`);
      q.mi.classList.toggle('pret', pret);
      txt(q.w, String(Math.round(watts)));
      const reg = p.regularite > 0.7 ? '<u> régulier</u>' : '';
      const ch = `${cadence > 0 ? `${Math.round(cadence)} tr/min` : ''}${reg}`;
      if (q.c.innerHTML !== ch) q.c.innerHTML = ch;
      txt(q.p, NOMS_PHASES[p.phase]);
      const consigne = p.phase === 'emballement'
        ? 'Cadence libre, faites-vous plaisir'
        : p.phase === 'fini' ? '' : `${Math.round(p.consigne * 100)} % FTP, ${Math.round(p.consigne * ftp)} W`;
      txt(q.pc, p.arretSec > 1 ? 'En pause, résistance au minimum' : consigne);
      jauge(q.pj, p.phase === 'morceau' ? 1 - p.morceauProgres : 1 - p.phaseT / p.phaseDuree);
      passer.style.display = p.phase === 'echauffement' ? 'inline-block' : 'none';
      const defi = p.phase === 'morceau' && p.morceau !== null;
      q.d.classList.toggle('on', defi || p.phase === 'emballement');
      if (defi && p.morceau) {
        txt(q.dn, p.morceau.nom);
        txt(q.dt, p.morceauProgres < 0.25 ? p.morceau.defi : p.morceauProgres < 0.75 ? 'Tenez bon, ça s’étire.' : 'Ça va céder !');
        jauge(q.dj, p.morceauProgres);
      } else if (p.phase === 'emballement') {
        txt(q.dn, 'Le disque s’emballe');
        txt(q.dt, 'Résistance légère : tournez les jambes, tout compte double.');
        jauge(q.dj, 1 - p.phaseT / p.phaseDuree);
      }
      if (ouvert === 'boutique') {
        const h = pan.querySelector('h2');
        if (h) txt(h as HTMLElement, `${Math.floor(p.prog.miettes).toLocaleString('fr-FR')} miette${p.prog.miettes >= 2 ? 's' : ''}`);
        for (const b of pan.querySelectorAll<HTMLElement>('[data-up]')) b.classList.toggle('ok', p.prog.miettes >= coutUpgrade(p.prog, b.dataset.up as IdUpgrade));
      }
    },
    mot: (t, s, ms = 4600) => {
      txt(q.mt, t);
      txt(q.ms, s);
      q.mo.classList.add('on');
      apres('mot', ms, () => q.mo.classList.remove('on'));
    },
    titre: (t, s, ms) => {
      txt(q.tt, t);
      txt(q.ts, s);
      q.ti.classList.add('on');
      apres('titre', ms, () => q.ti.classList.remove('on'));
    },
    gain: (t) => {
      jeu.querySelectorAll('.tn-gain').forEach((e, i, l) => { if (i < l.length - 1) e.remove(); });
      const e = el('div', 'tn-gain');
      e.textContent = t;
      e.addEventListener('animationend', () => e.remove());
      jeu.appendChild(e);
    },
    menu: (prog, o) => { dernierProg = prog; derniereOpt = o; effacerArme = false; rendreMenu(); },
    compteARebours: (s) => {
      const e = pan.querySelector<HTMLElement>('[data-k="car"]');
      if (e) txt(e, s === null ? (derniereOpt?.simulateur ? '' : 'Ou commencez simplement à pédaler.') : `Vous pédalez : départ dans ${Math.ceil(s)} s.`);
    },
    boutique: (prog, arret = '') => {
      if (!prog) { if (ouvert === 'boutique') fermer(); return; }
      dernierProg = prog;
      dernierArret = arret;
      const haut = pan.scrollTop;
      rendreBoutique();
      pan.scrollTop = haut;
    },
    boutiqueOuverte: () => ouvert === 'boutique',
    bilan: (p) => {
      const c = (v: string, l: string) => `<div><b>${v}</b><span>${l}</span></div>`;
      montrer('bilan', `
        <h2>${masseCourte(masseActuelle(p.prog))}</h2>
        <p>Le trou noir s’endort dans ${ECHELLES[p.prog.echelle].nom.toLowerCase()}, à ${Math.round(progresEchelle(p.prog) * 100)} %. Il reprendra exactement là.</p>
        <div class="tn-stats">${c(formaterDuree(p.ecoule), 'pédalées')}${c(`${Math.round(p.energieKj)} kJ`, 'produits')}${c(String(p.ecoule > 0 ? Math.round((p.energieKj * 1000) / p.ecoule) : 0), 'watts en moyenne')}${c(String(p.bouchees), 'bouchées')}${c(String(p.grosMorceaux), 'gros morceaux')}${c(`×${endurance(p.ecoule).toLocaleString('fr-FR', { maximumFractionDigits: 2 })}`, 'endurance atteinte')}</div>
        <button type="button" class="tn-go" data-a="menu">Retour au jeu</button>
        <p class="note">Depuis le début : ${formaterDuree(p.prog.stats.tempsSec)} de pédalage, ${p.prog.stats.grosMorceaux} gros morceaux, ${p.prog.stats.bigBangs} Big Bang${p.prog.stats.bigBangs > 1 ? 's' : ''}. Intensité ${Math.round(FACTEUR_INTENSITE[p.intensite] * 100)} %.</p>`, true);
    },
    fermer,
    dispose: () => {
      clearInterval(veille);
      minuteries.forEach((m) => clearTimeout(m));
      racine.removeEventListener('click', clic);
      racine.remove();
    },
  };
}
