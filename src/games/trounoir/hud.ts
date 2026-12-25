import {
  ECHELLES,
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
.tn-titre.on{opacity:1}.tn-j:has(.tn-titre.on) .tn-mot{opacity:0}
.tn-titre b{display:block;font-size:clamp(44px,15vmin,120px);font-weight:800;line-height:.95;letter-spacing:-.02em}
.tn-titre span{display:block;font-size:clamp(18px,5vmin,34px);font-weight:500;margin-top:10px;line-height:1.2}
.tn-gain{left:50%;top:44%;font-size:clamp(20px,6vmin,44px);font-weight:800;color:#ffe08a;animation:tnGain 1.5s ease-out forwards;white-space:nowrap}
@keyframes tnGain{0%{transform:translate(-50%,0) scale(.6);opacity:0}15%{transform:translate(-50%,-14px) scale(1.12);opacity:1}100%{transform:translate(-50%,-90px) scale(.95);opacity:0}}
.tn-j::before{content:'';position:absolute;inset:0;background:radial-gradient(ellipse 46% 48% at 0 0,rgba(6,5,16,.62),transparent),radial-gradient(ellipse 34% 40% at 100% 0,rgba(6,5,16,.55),transparent),radial-gradient(ellipse 40% 44% at 0 100%,rgba(6,5,16,.6),transparent),radial-gradient(ellipse 46% 44% at 100% 100%,rgba(6,5,16,.6),transparent)}
.tn-pan{position:absolute;inset:0;display:none;flex-direction:column;pointer-events:auto;background:radial-gradient(ellipse 90% 80% at 50% 45%,rgba(20,9,24,.86),rgba(5,4,13,.95));padding:58px var(--d) var(--centre) var(--g)}
.tn-pan.on{display:flex}
.tn-pan.leger{background:linear-gradient(90deg,rgba(6,5,16,.9) 26%,rgba(6,5,16,.62) 50%,rgba(6,5,16,0) 74%)}
.tn-int{box-sizing:border-box;flex:0 1 auto;min-height:0;margin:0 calc(var(--d)*-1) 0 calc(var(--g)*-1);padding:0 var(--d) 0 var(--g);overflow-y:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.tn-pan.leger .tn-int,.tn-pan.leger .tn-pied{max-width:min(56vw,640px)}
.tn-pied{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:6px 24px;padding-top:12px}
.tn-pan h2{margin:0;font-size:clamp(40px,13vmin,96px);font-weight:800;line-height:.9;letter-spacing:-.025em}
.tn-pan h3{margin:0;font-size:16px;font-weight:600;color:#d9cfe2}
.tn-pan p{margin:8px 0 0;font-size:clamp(16px,4vmin,21px);line-height:1.3;max-width:52ch}
.tn-pan p.note{font-size:15px;color:#d9d4e6}
.tn-regle{display:flex;align-items:center;margin:12px 4px 2px;padding:0;list-style:none;max-width:480px}
.tn-regle li{flex:1 1 0;display:flex;align-items:center;justify-content:flex-end;position:relative;height:38px}
.tn-regle li:first-child{flex:0 0 auto}
.tn-regle li:not(:first-child)::before{content:'';position:absolute;left:0;right:0;top:50%;height:2px;margin-top:-1px;background:rgba(255,255,255,.28)}
.tn-regle li.fait::before,.tn-regle li.ici::before{background:var(--or)!important}
.tn-regle i{position:relative;display:block;width:var(--t);height:var(--t);border-radius:50%;background:#2a2336;box-shadow:0 0 0 2px rgba(255,255,255,.4)}
.tn-regle .fait i{background:var(--or);box-shadow:none}
.tn-regle .ici i{background:#05040c;box-shadow:0 0 0 3px var(--or),0 0 18px 5px rgba(255,150,60,.75)}
.tn-ligne{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 18px;margin-top:6px}
.tn-ligne h3{flex:none;width:82px}
.tn-choix{display:flex;flex-wrap:wrap;gap:0 20px}
.tn-choix button{min-height:46px;padding:4px 2px;border:0;background:none;font-weight:600;font-size:19px;color:#cfc6da;border-bottom:3px solid transparent}
.tn-choix button.on{color:#fff;font-weight:800;border-bottom-color:var(--or)}
.tn-go{min-height:60px;padding:8px 36px;border:0;border-radius:30px;background:radial-gradient(ellipse 120% 190% at 50% 120%,#fff0c9,#ffb35c 48%,#ff7a35);color:#241202!important;font-weight:800!important;font-size:23px!important;box-shadow:0 0 34px rgba(255,130,50,.45)}
.tn-go2{min-height:52px;padding:8px 4px;border:0;background:none;font-weight:600!important;font-size:18px!important;text-decoration:underline;text-decoration-color:rgba(255,255,255,.45);text-underline-offset:6px}
.tn-passer{margin-top:4px;min-height:48px;display:none;text-shadow:inherit}
.tn-pan button:focus-visible{outline:3px solid #fff;outline-offset:3px;border-radius:10px}
.tn-tete{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 22px}
.tn-tete h2{font-size:clamp(32px,9.5vmin,66px)}
.tn-tete p{margin:4px 0 0}
.tn-orbites{position:relative;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:0 10px;margin-top:4px;padding:14px 0 4px}
.tn-orbites::before{content:'';position:absolute;left:4%;right:4%;top:-6px;height:122px;border-radius:50%;background:radial-gradient(ellipse 50% 50%,transparent 58%,rgba(255,140,60,.0) 60%,rgba(255,160,80,.5) 74%,rgba(255,225,170,.2) 80%,transparent 96%)}
.tn-orbites button{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;border:0;background:none;padding:0 2px 6px;min-height:48px}
.tn-orbites button:nth-child(2),.tn-orbites button:nth-child(4){transform:translateY(12px)}
.tn-orbites button:nth-child(3){transform:translateY(17px)}
.tn-astre{--p:0;flex:none;display:grid;place-items:center;width:78px;height:78px;border-radius:50%;background:radial-gradient(circle,#0a0714 63%,transparent 64%),conic-gradient(var(--or) calc(var(--p)*1turn),rgba(255,255,255,.22) 0)}
.tn-astre svg{width:44px;height:44px;opacity:.75}
.ok .tn-astre{box-shadow:0 0 26px 6px rgba(255,150,60,.6)}.ok .tn-astre svg{opacity:1}
.tn-orbites b{display:block;margin-top:5px;font-size:18px;font-weight:700;line-height:1.1}
.tn-orbites em{display:block;font-style:normal;font-size:15px;line-height:1.2;color:#e3ddef}
.tn-orbites i{display:block;font-style:normal;font-weight:700;font-size:16px;color:#d9cfe2;margin-top:2px}
.tn-orbites .ok i{color:var(--or)}
.tn-stats{display:flex;flex-wrap:wrap;gap:8px 30px;margin-top:12px}
.tn-stats b{display:block;font-size:clamp(26px,8vmin,46px);font-weight:800;line-height:1}
.tn-stats span{font-size:15px;color:#d9d4e6}
@media (orientation:portrait){
 .tn-masse{top:58px;max-width:62vw}.tn-masse b{font-size:clamp(46px,14.5vw,92px)}
 .tn-masse .tn-jauge{width:56vw}
 .tn-droite{top:58px}.tn-droite b{font-size:clamp(26px,8vw,54px)}
 .tn-defi{top:auto;bottom:calc(var(--bas) + 136px);width:90vw}.tn-mot{bottom:calc(var(--bas) + 136px);width:92vw}
 .tn-phase{max-width:52vw}.tn-phase .tn-jauge{width:40vw}
 .tn-pan.leger{background:linear-gradient(180deg,rgba(6,5,16,.8) 55%,rgba(6,5,16,.35))}.tn-pan.leger .tn-int,.tn-pan.leger .tn-pied{max-width:none}
 .tn-ligne{gap:0 10px}.tn-choix{gap:0 15px}.tn-regle{margin-right:10px}
 .tn-pan{padding-top:66px}.tn-pan.leger{background:linear-gradient(180deg,rgba(6,5,16,.92) 0,rgba(6,5,16,.8) 34%,rgba(6,5,16,.35) 52%,rgba(6,5,16,.88) 78%)}
 .tn-pan.leger .tn-pied{margin-top:auto}
 .tn-orbites{grid-template-columns:minmax(0,1fr);gap:8px;padding:8px 0}
 .tn-orbites::before{left:-62vw;right:auto;width:92vw;top:-4%;height:108%;background:radial-gradient(ellipse 50% 50%,transparent 60%,rgba(255,160,80,.42) 76%,rgba(255,225,170,.16) 83%,transparent 97%)}
 .tn-orbites button{display:grid;grid-template-columns:78px minmax(0,1fr) auto;gap:14px;text-align:left;padding:0}
 .tn-orbites button:nth-child(n){transform:none}
 .tn-orbites button:nth-child(2),.tn-orbites button:nth-child(4){margin-left:16px}.tn-orbites button:nth-child(3){margin-left:22px}
 .tn-orbites b{margin:0}.tn-orbites i{font-size:18px}
 .tn-defi.on+.tn-mot{opacity:0}
}
@media (orientation:landscape) and (max-height:480px){
 .tn-masse{max-width:31vw}.tn-defi{top:54px;width:34vw}.tn-masse .tn-jauge{width:27vw}.tn-pan h2{font-size:44px}.tn-regle{margin:4px 0 0}.tn-regle li{height:32px}.tn-ligne{margin-top:0}.tn-choix button{min-height:44px;font-size:18px}.tn-go{min-height:54px}.tn-pied{padding-top:8px}
 .tn-titre{top:46%}
}
@media (orientation:landscape) and (max-height:520px){
 .tn-pan.on{flex-direction:row;padding-bottom:0}
 .tn-int{flex:1 1 0;margin-right:0;padding-right:16px;margin-bottom:var(--centre)}
 .tn-pan.leger .tn-int{max-width:min(60vw,640px)}
 .tn-pan .tn-pied{flex:none;width:206px;margin-left:auto;padding:0 0 18px;flex-flow:column-reverse nowrap;align-items:flex-end;justify-content:flex-start;gap:4px;text-align:right}
 .tn-pied .tn-go{padding:8px 22px;font-size:21px!important}
 .tn-pied .tn-go2{min-height:46px}
 .tn-orbites{gap:0 4px}.tn-orbites b{font-size:17px}
}
@media (orientation:landscape) and (max-width:820px){.tn-masse{top:52px}}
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
  maj: (p: Partie, watts: number, cadence: number, ftp: number, effort: { phase: string; watts: number | null }) => void;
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
  const avales: string[] = [];
  let comptes = 0;
  let morceauVu = '';

  const montrer = (quoi: typeof ouvert, html: string, pied: string, leger = false) => {
    ouvert = quoi;
    pan.innerHTML = `<div class="tn-int">${html}</div><div class="tn-pied">${pied}</div>`;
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
    const regle = ECHELLES.map((e, i) => `<li class="${i < g.echelle ? 'fait' : i === g.echelle ? 'ici' : ''}" style="--t:${8 + i * 3}px" title="${e.nom}"><i></i></li>`).join('');
    const ligne = (titre: string, html: string) => `<div class="tn-ligne"><h3>${titre}</h3><div class="tn-choix">${html}</div></div>`;
    montrer('menu', `
      <h2>Trou noir</h2>
      <p>${neuf ? 'Tu hérites d’un trou noir d’un gramme. Il a faim.' : `Il pèse ${masseCourte(masseActuelle(g))}. ${ECHELLES[g.echelle].nom} : ${Math.round(progresEchelle(g) * 100)} % avalé.${g.graines ? ` Big Bangs : ${g.graines}.` : ''}`}</p>
      <ol class="tn-regle" aria-label="Échelle ${g.echelle + 1} sur ${ECHELLES.length}">${regle}</ol>
      ${ligne('Durée', durees.map(([v, l]) => b(`data-duree="${v}"`, l, g.duree === v)).join(''))}
      ${ligne('Effort', ints.map(([v, l]) => b(`data-int="${v}"`, l, g.intensite === v)).join(''))}
      ${o.simulateur ? ligne('Simulation', ([[0, 'Mes watts'], [1, 'Pilote'], [10, '×10'], [60, '×60']] as const).map(([v, l]) => b(`data-essai="${v}"`, l, o.essai === v)).join('')) : ''}
      ${g.univers ? `<p class="note">${uni.nom}. ${uni.description}</p>` : ''}
      ${o.simulateur && o.essai ? '<p class="note">Le pilote joue sur une progression d’essai, séparée de la tienne.</p>' : ''}
      ${o.bluetoothAbsent ? '<p class="note">Bluetooth indisponible dans cette page : le home trainer ne peut pas s’y connecter. On joue en simulation, avec les curseurs du bas.</p>' : ''}
      ${o.sauvegardeOk ? '' : '<p class="note">Ce navigateur refuse d’enregistrer la progression : elle sera perdue en fermant la page.</p>'}
      ${neuf ? '' : '<button type="button" class="tn-go2" data-a="effacer">Tout effacer</button>'}`,
    `${g.seance ? `<button type="button" class="tn-go" data-a="reprendre">Reprendre à ${formaterDuree(g.seance.ecouleSec)}</button><button type="button" class="tn-go2" data-a="go">Nouvelle séance</button>` : '<button type="button" class="tn-go" data-a="go">C’est parti</button>'}<span data-k="car"></span>`, true);
  };

  const rendreBoutique = () => {
    const g = dernierProg!;
    montrer('boutique', `
      <div class="tn-tete"><h2>${Math.floor(g.miettes).toLocaleString('fr-FR')} miette${g.miettes >= 2 ? 's' : ''}</h2>
      <p>${dernierArret || 'Tes watts rapporteront plus, à effort égal.'}</p></div>
      <div class="tn-orbites">${UPGRADES.map((u) => {
        const c = coutUpgrade(g, u.id);
        return `<button type="button" data-up="${u.id}" class="${g.miettes >= c ? 'ok' : ''}"><span class="tn-astre" style="--p:${Math.min(1, g.miettes / c).toFixed(2)}"><svg viewBox="0 0 48 48" aria-hidden="true">${ICONES[u.id]}</svg></span><span><b>${u.nom} ${g.niveaux[u.id]}</b><em>${u.effet}</em></span><i>${formaterMiettes(c)}</i></button>`;
      }).join('')}</div>`,
    `<button type="button" class="tn-go" data-a="fermer">Continuer</button><div class="tn-choix"><button type="button" data-auto="1" class="${g.upgradesAuto ? 'on' : ''}">Achat auto</button><button type="button" data-auto="0" class="${g.upgradesAuto ? '' : 'on'}">Je choisis</button></div><button type="button" class="tn-go2" data-a="calmer">Retour au calme</button><button type="button" class="tn-go2" data-a="finir">Finir</button>`);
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

  const passer = el('button', 'tn-go2 tn-passer', 'Déjà chaud, passer');
  passer.type = 'button';
  passer.dataset.a = 'passer';
  jeu.querySelector('.tn-phase')!.appendChild(passer);

  return {
    racine,
    maj: (p, watts, cadence, ftp, effort) => {
      dernierProg = p.prog;
      if (p.morceau) morceauVu = p.morceau.nom;
      if (p.grosMorceaux < comptes) { comptes = 0; avales.length = 0; }
      if (p.grosMorceaux > comptes) {
        comptes = p.grosMorceaux;
        if (morceauVu && !avales.includes(morceauVu)) avales.push(morceauVu);
      }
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
        ? 'Cadence libre, fais-toi plaisir'
        : p.phase === 'fini' ? ''
          : effort.phase === 'relief' ? 'Résistance relâchée, relance'
            // Le socle adoucit les départs et applique le réglage personnel : on affiche les watts réellement demandés.
            : effort.watts !== null ? `Cible ${Math.round(effort.watts)} W`
              : `Cible ${Math.round(p.consigne * ftp)} W`;
      txt(q.pc, p.arretSec > 1 ? 'En pause, résistance au minimum' : effort.phase === 'waiting' ? 'Résistance au minimum' : consigne);
      jauge(q.pj, p.phase === 'morceau' ? 1 - p.morceauProgres : 1 - p.phaseT / p.phaseDuree);
      passer.style.display = p.phase === 'echauffement' ? 'inline-block' : 'none';
      const defi = p.phase === 'morceau' && p.morceau !== null;
      q.d.classList.toggle('on', defi || p.phase === 'emballement');
      if (defi && p.morceau) {
        txt(q.dn, p.morceau.nom);
        txt(q.dt, p.morceauProgres < 0.25 ? p.morceau.defi : p.morceauProgres < 0.75 ? 'Tiens bon, ça s’étire.' : 'Ça va céder !');
        jauge(q.dj, p.morceauProgres);
      } else if (p.phase === 'emballement') {
        txt(q.dn, 'Le disque s’emballe');
        txt(q.dt, 'Résistance légère : tourne les jambes, tout compte double.');
        jauge(q.dj, 1 - p.phaseT / p.phaseDuree);
      }
      if (ouvert === 'boutique') {
        const h = pan.querySelector('h2');
        if (h) txt(h as HTMLElement, `${Math.floor(p.prog.miettes).toLocaleString('fr-FR')} miette${p.prog.miettes >= 2 ? 's' : ''}`);
        for (const b of pan.querySelectorAll<HTMLElement>('[data-up]')) {
          const part = p.prog.miettes / coutUpgrade(p.prog, b.dataset.up as IdUpgrade);
          b.classList.toggle('ok', part >= 1);
          b.querySelector<HTMLElement>('.tn-astre')!.style.setProperty('--p', Math.min(1, part).toFixed(2));
        }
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
      if (e) txt(e, s === null ? (derniereOpt?.simulateur ? '' : 'Ou commence simplement à pédaler.') : `Tu pédales : départ dans ${Math.ceil(s)} s.`);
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
      const liste = avales.slice(-6);
      montrer('bilan', `
        <h2>${masseCourte(masseActuelle(p.prog))}</h2>
        ${liste.length ? `<p>Au menu aujourd’hui : ${liste.map((n) => n.charAt(0).toLowerCase() + n.slice(1)).join(', ')}.</p>` : ''}
        <div class="tn-stats">${c(formaterDuree(p.ecoule), 'pédalées')}${c(`${Math.round(p.energieKj)} kJ`, 'produits')}${c(String(p.ecoule > 0 ? Math.round((p.energieKj * 1000) / p.ecoule) : 0), 'watts en moyenne')}${c(String(p.bouchees), p.bouchees > 1 ? 'bouchées' : 'bouchée')}${c(`×${endurance(p.ecoule).toLocaleString('fr-FR', { maximumFractionDigits: 2 })}`, 'endurance atteinte')}</div>
        <p>Il s’endort là : ${ECHELLES[p.prog.echelle].nom.toLowerCase()}, ${Math.round(progresEchelle(p.prog) * 100)} % avalé. Il reprendra au même endroit.</p>
        <p class="note">Depuis le début : ${formaterDuree(p.prog.stats.tempsSec)} de pédalage, ${p.prog.stats.grosMorceaux} gros morceaux, ${p.prog.stats.bigBangs} Big Bang${p.prog.stats.bigBangs > 1 ? 's' : ''}.</p>`,
      '<button type="button" class="tn-go" data-a="menu">Terminer</button>', true);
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
