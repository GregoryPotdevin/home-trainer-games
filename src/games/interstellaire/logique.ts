/* ===== OUTILS ===== */
import { CFG, MODULES, PROFILS, SECTEURS, type ModuleId, type ProfilId } from './config.ts';

export type Ressource = 'plasma' | 'minerai' | 'donnees';
export const RES: Ressource[] = ['plasma', 'minerai', 'donnees'];
export type Stock = Record<Ressource, number>;

export const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export function hash(x: string | number) { let h = 2166136261; const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export interface Alea { (): number; pick<X>(a: readonly X[]): X; r(a: number, b: number): number }
export function rng(seed: string | number): Alea { let a = hash(seed); const f = (() => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }) as Alea; f.pick = (l) => l[Math.floor(f() * l.length)]; f.r = (a, b) => a + (b - a) * f(); return f; }
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
export const mmss = (s: number) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
export const nb = (x: number) => Math.round(x).toLocaleString('fr-FR');
export const jourLocal = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/* ===== PLANÈTES PROCÉDURALES ===== */
export type TypeId = 'ocean' | 'desert' | 'glace' | 'volcan' | 'gazeuse' | 'foret' | 'cristal';
interface TypePlanete { nom: string; pal: string[][]; freq: number; sea?: number; cloud?: number; band?: number; ridge?: number; emis?: number }
export interface Planete { id: string; si: number; j: number; min: number; prof: ProfilId; b: number; type: TypeId; nom: string; code: string; pal: string[]; anneaux: boolean; lunes: number; incl: number; seed: number; jour: number; temp: number; grav: string }
export const TYPES: Record<TypeId, TypePlanete> = {
  ocean: { nom: 'Monde océan', pal: [['#0b3c5d', '#2f8f9d', '#d9b26a', '#5f7f3f'], ['#123a4a', '#3fa796', '#c98b5a', '#8a4f3d']], sea: .56, cloud: .55, freq: 1.7 },
  desert: { nom: 'Monde désertique', pal: [['#8c3f1f', '#d9803f', '#f0c17a', '#6d2d1c'], ['#a0522d', '#e0a458', '#f4dfae', '#7b3b2a']], band: .25, cloud: .12, freq: 2.2 },
  glace: { nom: 'Monde de glace', pal: [['#9cc9d6', '#dfeff0', '#ffffff', '#4c8ca3'], ['#86b7c9', '#cfe5e2', '#fbfdf8', '#c0657a']], ridge: .8, cloud: .2, freq: 2 },
  volcan: { nom: 'Monde volcanique', pal: [['#1d1514', '#3a2622', '#5b3a30', '#ff5a2a'], ['#201a1c', '#3b2f35', '#6a4a44', '#ffa12e']], ridge: 1, emis: 1, cloud: .1, freq: 2.1 },
  gazeuse: { nom: 'Géante gazeuse', pal: [['#b5653a', '#e8c08e', '#f6e6c8', '#8a3b2b'], ['#2f7f86', '#9fd0c0', '#ecdfb5', '#d0693f'], ['#a83f45', '#e08e6d', '#f7d9ae', '#5d2a3b']], band: 1, freq: 1.1 },
  foret: { nom: 'Monde sylvestre', pal: [['#173f35', '#2f6f4e', '#9cb95a', '#d8673f'], ['#3a2347', '#7d3f63', '#e08a6f', '#f2cf86']], sea: .4, cloud: .45, freq: 2 },
  cristal: { nom: 'Monde de cristal', pal: [['#214e5c', '#53a7a1', '#c9ead0', '#ff8f70'], ['#4a2a3f', '#b0567a', '#f6b7a0', '#ffe7b0']], ridge: .55, emis: .45, freq: 3.2 },
};
const SYL = [['Ka', 'Ve', 'Os', 'Mi', 'Tha', 'Lu', 'Or', 'Sé', 'Bel', 'Ny', 'Ar', 'Pho', 'Zé', 'Ila', 'Dra', 'Eu'], ['ra', 'lé', 'mi', 'ssa', 'ndo', 'ri', 'the', 'va', 'no', 'lu', 'ké', 'ma'], ['s', 'ne', 'ris', 'lia', 'don', 'th', 'mée', 'ra', 'x', 'nn', 'lis', 'phée']];
export const PLANETES: Planete[] = [];
SECTEURS.forEach((s, si) => s.dest.forEach(([min, prof, b], j) => {
  const id = `s${si}p${j}`, r = rng('planete' + id);
  const tk: TypeId = ((si === 0 ? ['ocean', 'desert', 'foret', 'gazeuse', 'volcan', 'cristal'] : si === 4 ? ['glace', 'cristal', 'glace', 'gazeuse', 'ocean', 'glace'] : null) as TypeId[] | null)?.[j] || r.pick(Object.keys(TYPES) as TypeId[]);
  let nom = r.pick(SYL[0]) + r.pick(SYL[1]) + r.pick(SYL[2]); if (r() < .3) nom += ' ' + r.pick(['II', 'III', 'IV', 'Majeure', 'Mineure', 'Prime']);
  PLANETES.push({ id, si, j, min, prof, b, type: tk, nom, code: `LC-${si + 1}${String(j * 17 + 11 + si * 3).padStart(2, '0')}`, pal: r.pick(TYPES[tk].pal), anneaux: tk === 'gazeuse' ? r() < .75 : r() < .22, lunes: Math.floor(r() * 3), incl: r.r(-.5, .5), seed: r.r(0, 60), jour: Math.round(r.r(9, 70)), temp: { ocean: 18, desert: 51, glace: -94, volcan: 240, gazeuse: -120, foret: 24, cristal: -12 }[tk] + Math.round(r.r(-15, 15)), grav: r.r(.3, 1.7).toFixed(2).replace('.', ',') });
}));
export const planete = (id: string) => PLANETES.find(p => p.id === id)!;

export const DEC = [
  { k: 'carte', nom: 'Relevé d’orbite' }, { k: 'geo', nom: 'Géologie' }, { k: 'vie', nom: 'Faune et flore' }, { k: 'vestige', nom: 'Vestige' }];
export const DEC_TXT: { geo: Record<TypeId, string[]>; vie: Record<TypeId, string[]>; carte: string[] } = {
  geo: { ocean: ['Des atolls de basalte dessinent des spirales parfaites.', 'Les marées soulèvent la mer de quarante mètres.'], desert: ['Les dunes avancent toutes dans le même sens, même sans vent.', 'Un canyon si long qu’il fait presque le tour du monde.'], glace: ['Sous la croûte, l’eau tiède chante quand la glace se fend.', 'Des geysers retombent en neige sur leur propre cratère.'], volcan: ['Les coulées de lave suivent d’anciens lits de rivière.', 'Un volcan crache des perles de verre, une par une.'], gazeuse: ['Une tempête ovale tourne ici depuis au moins mille ans.', 'Il pleut des diamants, très bas, là où personne ne va.'], foret: ['Le sol est une tourbe vivante, tiède comme une main.', 'Les rivières changent de lit chaque nuit.'], cristal: ['Les cristaux poussent d’un centimètre à chaque lever de soleil.', 'Des plaines entières résonnent au même la.'] },
  vie: { ocean: ['Des raies translucides planent au-dessus des vagues.', 'Un récif s’illumine quand le vaisseau passe.'], desert: ['Des lézards-voiliers glissent sur les crêtes.', 'Des fleurs s’ouvrent quatre minutes par an.'], glace: ['Des lucioles bleues hibernent dans la glace.', 'De grands herbivores blancs suivent notre ombre.'], volcan: ['Des oiseaux de cendre nichent au bord des coulées.', 'Un lichen rouge se nourrit de chaleur.'], gazeuse: ['Des baleines-ballons dérivent entre deux nuages.', 'Des bancs de cerfs-volants vivants chassent les éclairs.'], foret: ['Des champignons hauts comme des phares pulsent la nuit.', 'Des créatures à six pattes imitent notre radio.'], cristal: ['Des papillons de quartz se posent sur la coque.', 'Une mousse phosphorescente écrit des cercles.'] },
  carte: ['Orbite relevée, zones de poser marquées.', 'Carte de surface complétée à la première révolution.', 'Deux sites de poser sûrs, un troisième magnifique.'],
};
// Fil rouge : chaque vestige livre la page suivante du journal de l'Aurore.
export const FRAGMENTS = [
  'Journal de l’Aurore, jour 1. Nous partons à onze. Le réacteur est froid et tout le monde a peur, sauf la mécanicienne.',
  'Jour 19. La mécanicienne dit qu’un vaisseau, ça ne se pousse pas : ça s’entretient, un tour après l’autre.',
  'Jour 44. Première ceinture d’astéroïdes. Nous avons appris à changer de rythme avant que la roche ne nous y oblige.',
  'Jour 71. Un signal, très faible, vient du Cœur. Toujours la même mesure, comme une cadence.',
  'Jour 103. Les corsaires nous ont suivis six heures. Ils se fatiguent. C’est leur seul défaut.',
  'Jour 140. Le Voile a tout effacé, même le temps. Nous avons tenu la vitesse, et le Voile s’est ouvert.',
  'Jour 188. Il manque un nom sur la liste de quart. Il est resté sur un monde de forêts, volontairement.',
  'Jour 231. Le signal répond. Quand nous accélérons, il accélère.',
  'Jour 270. Le Grand Froid. Nous laissons des balises pour ceux qui viendront, qui iront à leur propre allure.',
  'Jour 312. Ce n’est pas un signal. C’est un moteur. Quelqu’un tourne, là-bas, depuis très longtemps.',
  'Jour 340. Le port existe. Il est vide, éclairé, et le réacteur du quai est encore chaud.',
  'Dernier jour. Si vous lisez ceci, le quai a de la place. Nous sommes repartis plus loin. Suivez les balises.',
];
export const IRIS = [
  'Ici Iris, l’ordinateur de bord. Tout est au vert. Ce rythme-là, on peut le tenir longtemps.',
  'La coque craque un peu. C’est normal, elle se détend.',
  'J’ai repéré une comète à bâbord. Je la note dans le carnet.',
  'Une épaule plus basse que l’autre ? Relâche les deux.',
  'Le vide est très calme aujourd’hui. On entend presque la chaîne.',
  'Pense à boire une gorgée. Moi, je n’ai droit qu’au liquide de refroidissement.',
  'À cette vitesse, la lumière du port mettra des années à nous rattraper.',
  'Chaque minute de plus fait monter la prime d’endurance. Je dis ça comme ça.',
  'Je capte une vieille chanson sur une fréquence morte. Elle est dans ton tempo.',
  'Desserre les mains sur le guidon. Le vaisseau tient son cap tout seul.',
  'Si tu regardes assez longtemps, une des étoiles clignote. Pas celle-là. L’autre.',
  'Le réacteur ronronne. J’aime quand il ronronne.',
];

/* ===== PLAN DE SÉANCE ===== */
export type Phase = 'chauffe' | 'croisiere' | 'asteroides' | 'hyper' | 'saut' | 'pirates' | 'fronde' | 'nebuleuse' | 'anomalie' | 'recup' | 'reprise' | 'approche';
/** Palier : p0 → p1 en part de FTP. cad : cadence demandée. sprint : résistance en pente. */
export interface Palier { d: number; p0: number; p1: number; txt: string; cad?: number; sprint?: number; repos?: number; stable?: number }
export interface Segment { k: Phase; lab: string; steps: Palier[]; d: number; ok: number; tot: number; intense?: number; n?: number }
const seg = (k: Phase, lab: string, steps: Palier[], x: Partial<Segment> = {}): Segment => ({ k, lab, steps, d: steps.reduce((a, s) => a + s.d, 0), ok: 0, tot: 0, ...x });
const pas = (d: number, p0: number, p1 = p0, txt = '', x: Partial<Palier> = {}): Palier => ({ d: Math.round(d), p0, p1, txt, ...x });
export const EVT: Record<string, (r: Alea, prof: ProfilId, D: number) => Segment[]> = {
  asteroides(r, prof, D) {
    const n = D <= 30 ? 5 : r.pick([6, 7, 8]), p = prof === 'endurance' ? .68 : .74; let c = 85; const st: Palier[] = [];
    for (let i = 0; i < n; i++) { c = i % 2 ? r.pick([75, 78, 80]) : r.pick([92, 95, 98]); st.push(pas(30, p, p, i % 2 ? 'Ralentis la cadence' : 'Mouline plus vite', { cad: c })); }
    return [seg('asteroides', 'Champ d’astéroïdes', st), rec(60, .58, 'Sortie du champ')];
  },
  hyperespace(r, prof, D) {
    const m = D <= 30 ? 3 : prof === 'tempo' ? r.pick([5, 6, 8]) : 4;
    return [seg('hyper', 'Charge de l’hyperespace', [pas(m * 60, .93, .95, 'Tiens bon')], { intense: 1 }), seg('saut', 'Saut hyperespace', [pas(D <= 30 ? 120 : 150, .5, .5, 'Récupère')])];
  },
  pirates(r, _prof, D) {
    const [n, on, off, p] = D <= 30 ? [4, 30, 30, 1.15] : r.pick([[8, 30, 30, 1.18], [6, 40, 40, 1.15], [5, 60, 60, 1.1]]), st: Palier[] = [];
    for (let i = 0; i < n; i++) st.push(pas(on, p, p, 'Sprint !', { sprint: 1 }), pas(off, .5, .5, 'Souffle', { repos: 1 }));
    return [seg('pirates', 'Poursuite de pirates', st, { intense: 1, n }), rec(D <= 30 ? 90 : 150, .5, 'Pirates semés')];
  },
  fronde(_r, prof, D) {
    const m = D <= 30 ? 3 : 4, h = prof === 'endurance' ? .82 : .98;
    return [seg('fronde', 'Fronde gravitationnelle', [pas(m * 60, .65, h, 'Monte avec l’astre')], { intense: h > .9 ? 1 : 0 }), rec(h > .9 ? 120 : 75, .53, 'Sortie d’orbite')];
  },
  nebuleuse(_r, prof, D) {
    const p = prof === 'endurance' ? .7 : .82;
    return [seg('nebuleuse', 'Traversée de la nébuleuse', [pas((D <= 30 ? 3 : 5) * 60, p, p, 'Garde la même cadence', { stable: 1 })]), rec(60, .58, 'Sortie de la nébuleuse')];
  },
  anomalie() { return [seg('anomalie', 'Anomalie inconnue', [pas(120, .75, .75, 'Garde le contact', { stable: 1 })]), rec(45, .58, 'Contact enregistré')]; },
};
const rec = (d: number, p: number, lab: string) => seg('recup', lab, [pas(d, p, p, 'Récupère')]);
export const somme = (l: { d: number }[]) => l.reduce((a, s) => a + s.d, 0);

export function genererPlan(min: number, prof: ProfilId, seed: string, anomalie: boolean): Segment[] {
  const r = rng('plan' + seed + prof + min), P = PROFILS[prof], tot = min * 60;
  const chaud = CFG.prechauffage(min) * 60, fin = CFG.approche(min) * 60, dispo = tot - chaud - fin, sec = min <= 25 ? 60 : 75;
  const blocs: Segment[][] = []; let somm = 0, i = 0, essais = 0;
  if (min < 40) anomalie = false; // pas la place dans un trajet court
  if (anomalie) { const b = EVT.anomalie(r, prof, min); blocs.push(b); somm += somme(b); }
  while (essais < 4 && blocs.length < 14) {
    const b = EVT[P.evts[i++ % P.evts.length]](r, prof, min), s = somme(b);
    if (somm + s > dispo * P.part + 90 || somm + s + (blocs.length + 2) * sec > dispo) { essais++; continue; }
    blocs.push(b); somm += s;
  }
  if (anomalie && blocs.length > 1) blocs.splice(1 + Math.floor(r() * (blocs.length - 1)), 0, blocs.shift()!);
  const reste = dispo - somm; const n = blocs.length + 1, plan = [seg('chauffe', 'Préchauffage du réacteur', [pas(chaud, .45, .70, 'Fais monter la chaleur')])];
  const parts = Array.from({ length: n }, () => r.r(.8, 1.2)), sp = parts.reduce((a, b) => a + b);
  const croisiere = (d: number) => { // longue croisière : paliers de 3 à 5 min pour varier
    const k = Math.max(1, Math.round(d / 240)), st: Palier[] = []; let q = d;
    for (let m = 0; m < k; m++) { const x = m === k - 1 ? q : Math.round(d / k); q -= x; const p = r.r(...P.croisiere); st.push(pas(x, p, p, 'Garde ce rythme')); }
    return seg('croisiere', 'Croisière', st);
  };
  let q = reste;
  for (let m = 0; m < n; m++) { const d = m === n - 1 ? q : Math.round(reste * parts[m] / sp); q -= d; plan.push(croisiere(d)); if (blocs[m]) plan.push(...blocs[m]); }
  plan.push(seg('approche', 'Approche et atterrissage', [pas(fin, .6, .4, 'Ralentis en douceur')]));
  return plan;
}
export const anomalieDuJour = (p: Planete, jour = jourLocal()) => { const d = PLANETES.filter(q => q.si === p.si && q.min >= 40); return d[hash('ano' + jour + p.si) % d.length].id === p.id; };


/* ===== SAUVEGARDE ===== */
export interface Visite { dec: number; n: number; date: number; nom?: string; frag?: number }
export interface Sortie { pid: string; date: number; sec: number; kJ: number; moy: number; fini: boolean; gains: Stock }
export interface Seance { pid: string; prof: ProfilId; ano: boolean; plan: Segment[]; i: number; st: number; t: number; ts: number; gains: Stock; banque: Stock; kJ: number; zone: number; juge: number; trouv: number; maj: number; tBanque: number; kJBanque: number; rst?: number; jid?: number | null; /** vitesse 0 à 1, watts lissés, retard total et part pas encore ajoutée à la route (s) */ v?: number; wl?: number; retard?: number; dette?: number }
export interface Save { v: 1; res: Stock; mod: Record<ModuleId, number>; vus: Record<string, Visite>; balises: Record<string, Seance>; journal: Sortie[]; stats: { sec: number; kJ: number; sorties: number }; frag: number; pente: number }

const vide = (): Stock => ({ plasma: 0, minerai: 0, donnees: 0 });
export const SAVE0 = (): Save => ({ v: 1, res: vide(), mod: { reacteur: 0, bouclier: 0, scanner: 0, soute: 0, labo: 0 }, vus: {}, balises: {}, journal: [], stats: { sec: 0, kJ: 0, sorties: 0 }, frag: 0, pente: CFG.pente.depart });
const num = (x: unknown, a: number, b: number, d: number) => (Number.isFinite(Number(x)) && x !== null ? clamp(Number(x), a, b) : d);

/** Relit une sauvegarde, même ancienne ou abîmée. */
export function nettoyerSave(brut: unknown): Save {
  const s = SAVE0();
  if (!brut || typeof brut !== 'object') return s;
  const o = brut as Partial<Save>;
  for (const k of RES) s.res[k] = num(o.res?.[k], 0, 1e9, 0);
  for (const k of Object.keys(s.mod) as ModuleId[]) s.mod[k] = Math.round(num(o.mod?.[k], 0, MODULES[k].max, 0));
  for (const p of PLANETES) {
    const v = o.vus?.[p.id];
    if (v) s.vus[p.id] = { dec: Math.round(num(v.dec, 0, 4, 1)), n: num(v.n, 1, 1e6, 1), date: num(v.date, 0, 9e15, 0), nom: typeof v.nom === 'string' ? v.nom.slice(0, 24) : undefined, frag: Number.isInteger(v.frag) ? clamp(v.frag as number, 0, 11) : undefined };
    const b = o.balises?.[p.id];
    if (b && seanceValide(b)) s.balises[p.id] = b;
  }
  if (Array.isArray(o.journal)) {
    s.journal = o.journal.filter((j) => j && planete(j.pid)).slice(-400).map((j) => ({ pid: j.pid, date: num(j.date, 0, 9e15, 0), sec: num(j.sec, 0, 1e6, 0), kJ: num(j.kJ, 0, 1e6, 0), moy: num(j.moy, 0, 3000, 0), fini: !!j.fini, gains: { plasma: num(j.gains?.plasma, 0, 1e7, 0), minerai: num(j.gains?.minerai, 0, 1e7, 0), donnees: num(j.gains?.donnees, 0, 1e7, 0) } }));
  }
  s.stats = { sec: num(o.stats?.sec, 0, 1e9, 0), kJ: num(o.stats?.kJ, 0, 1e9, 0), sorties: num(o.stats?.sorties, 0, 1e9, 0) };
  s.frag = Math.round(num(o.frag, 0, 12, 0));
  s.pente = num(o.pente, CFG.pente.min, CFG.pente.max, CFG.pente.depart);
  return s;
}
function seanceValide(b: Seance): boolean {
  const f = Number.isFinite;
  return Array.isArray(b.plan) && b.plan.length > 0 && b.plan.length < 200 && Number.isInteger(b.i) && b.i >= 0 && b.i < b.plan.length &&
    [b.st, b.t, b.ts, b.kJ].every(f) && RES.every((k) => f(b.gains?.[k]) && f(b.banque?.[k])) &&
    b.plan.every((s) => typeof s.k === 'string' && typeof s.lab === 'string' && f(s.d) && f(s.ok) && f(s.tot) && Array.isArray(s.steps) && s.steps.length > 0 && s.steps.every((p) => f(p.d) && f(p.p0) && f(p.p1) && typeof p.txt === 'string'));
}
export const pctGalaxie = (s: Save, si: number | null = null) => { const l = PLANETES.filter((p) => si === null || p.si === si); return (l.reduce((a, p) => a + (s.vus[p.id]?.dec || 0), 0) / (4 * l.length)) * 100; };
export const secteurOuvert = (s: Save, si: number) => s.mod.reacteur >= SECTEURS[si].r && s.mod.bouclier >= SECTEURS[si].b;
export const destOuverte = (s: Save, p: Planete) => secteurOuvert(s, p.si) && s.mod.bouclier >= p.b;
export const nomPlanete = (s: Save, p: Planete) => (s.vus[p.id] ? s.vus[p.id].nom || p.nom : p.code);

/* ===== MOTEUR DE SÉANCE (sans affichage) ===== */
export function creerSeance(save: Save, p: Planete, prof: ProfilId = p.prof): Seance {
  const ano = anomalieDuJour(p);
  return { pid: p.id, prof, ano, plan: genererPlan(p.min, prof, p.id + '#' + (save.vus[p.id]?.n || 0), ano), i: 0, st: 0, t: 0, ts: 0, gains: vide(), banque: vide(), kJ: 0, zone: 0, juge: 0, trouv: 0, maj: Date.now(), tBanque: 0, kJBanque: 0 };
}
export interface Etape { sg: Segment; p: Palier; idx: number; dans: number; reste: number; /** part de FTP, avant dosage personnel */ cible: number }
export function etape(s: Seance): Etape {
  const sg = s.plan[s.i];
  let x = Math.min(s.st, sg.d - 1e-6), idx = 0;
  while (idx < sg.steps.length - 1 && x >= sg.steps[idx].d) x -= sg.steps[idx++].d;
  const p = sg.steps[idx];
  return { sg, p, idx, dans: x, reste: p.d - x, cible: lerp(p.p0, p.p1, clamp(x / p.d, 0, 1)) };
}
export const resteTotal = (s: Seance) => somme(s.plan.slice(s.i)) - s.st + (s.dette ?? 0);

/** Part de la vitesse max : 1 tant qu'on est dans la tolérance, puis baisse continue. */
export const vitesseVisee = (watts: number, cible: number) => clamp(watts / Math.max(1, cible) / (1 - CFG.vitesse.tolerance), CFG.vitesse.mini, 1);
/** Watts au-dessus du max, sans effet sur le voyage. Le petit bruit du capteur est ignoré. */
export const surplus = (watts: number, cible: number) => (watts > cible * (1 + CFG.vitesse.surplus) ? watts - cible : 0);
/** Un palier plus dur vient de commencer : on laisse le temps à la résistance d'arriver. */
function palierNeuf(s: Seance, e: Etape): boolean {
  if (e.dans >= CFG.vitesse.graceSec) return false;
  const avant = e.idx ? e.sg.steps[e.idx - 1] : s.plan[s.i - 1]?.steps.at(-1);
  return !avant || Math.abs(avant.p1 - e.p.p0) > 0.03;
}
/** Met à jour la vitesse. Le retard rallonge la croisière en cours ou la prochaine, jamais un intervalle. */
function ralentir(s: Seance, e: Etape, dt: number, m: Mesure): number {
  const c = CFG.vitesse, cible = e.cible * m.ftp;
  s.wl = lerp(m.watts, s.wl ?? m.watts, Math.exp(-dt / c.lissageSec));
  const vise = m.monte || palierNeuf(s, e) ? 1 : vitesseVisee(s.wl, cible);
  s.v = lerp(vise, s.v ?? 1, Math.exp(-dt / 2)); if (s.v > 0.995) s.v = 1;
  const perdu = (1 - s.v) * dt; s.retard = (s.retard ?? 0) + perdu; s.dette = (s.dette ?? 0) + perdu;
  // la dernière croisière précède toujours l'approche ; ensuite, seule l'approche peut s'allonger
  if (s.dette > 0 && (e.sg.k === 'croisiere' || e.sg.k === 'approche')) { e.p.d += s.dette; e.sg.d += s.dette; s.dette = 0; }
  return s.v;
}

export interface Mesure {
  watts: number;
  cadence: number;
  /** ta cadence moyenne récente, référence des phases « stables » */
  reference: number;
  /** FTP × dosage personnel */
  ftp: number;
  /** false pendant la montée progressive ou le relâchement : on ne juge pas */
  jugeable: boolean;
  /** true pendant la montée progressive : les watts manquent sans que ce soit le cycliste */
  monte: boolean;
}
export interface Avis { z: -1 | 0 | 1; axe: 'cad' | 'w'; lo: number; hi: number }
/** Bande visée et position du cycliste. Les watts ne sont jugés que dans les sprints. */
export function evaluer(e: Etape, m: Mesure): Avis {
  if (e.p.sprint) {
    const lo = e.cible * m.ftp * CFG.sprintMini;
    return { z: m.watts < lo ? -1 : 0, axe: 'w', lo, hi: Infinity };
  }
  const calme = ['recup', 'saut', 'approche', 'reprise'].includes(e.sg.k) || e.p.repos;
  const [lo, hi] = e.p.cad ? [e.p.cad - CFG.tolCadence, e.p.cad + CFG.tolCadence]
    : e.p.stable ? [m.reference - CFG.tolStable, m.reference + CFG.tolStable]
    : CFG.bandeCadence[calme ? 'calme' : e.sg.k === 'hyper' || e.sg.k === 'fronde' ? 'effort' : 'route'];
  // Capteur sans cadence : pédaler suffit
  const z = m.cadence <= 0 ? 0 : m.cadence < lo ? -1 : m.cadence > hi ? 1 : 0;
  return { z, axe: 'cad', lo, hi };
}
export const note = (q: number) => (q >= CFG.parfait ? { nom: 'Parfait', k: 1.5 } : q >= CFG.reussi ? { nom: 'Réussi', k: 1 } : { nom: 'Traversé', k: 0.5 });
const PRIMES: Partial<Record<Phase, [Ressource, number]>> = { asteroides: ['minerai', 11], hyper: ['plasma', 14], pirates: ['minerai', 10], fronde: ['plasma', 12], nebuleuse: ['donnees', 10], anomalie: ['donnees', 24], chauffe: ['plasma', 3] };
export type Evenement =
  | { t: 'trouvaille'; m: Ressource; n: number }
  | { t: 'prime'; sg: Segment; note: string; m: Ressource; n: number }
  | { t: 'segment'; sg: Segment; avant: Segment }
  | { t: 'palier'; e: Etape };
/** Avance d'un petit pas (≤ 0,5 s). Renvoie true à l'arrivée. */
export function avancer(s: Seance, dt: number, m: Mesure, soute: number, emettre?: (ev: Evenement) => void): boolean {
  const e = etape(s), v = ralentir(s, e, dt, m), ev = evaluer(e, m), mult = CFG.multi(s.ts) * (1 + CFG.bonusSoute * soute), { k } = e.sg;
  s.t += dt; s.ts += dt * v; s.st += dt; s.kJ += (m.watts * dt) / 1000;
  s.gains.plasma += (CFG.plasmaParMin * clamp(m.watts / m.ftp, 0, e.cible) * mult * (ev.z ? CFG.horsZone : 1) * dt) / 60;
  if (e.dans > CFG.graceSec && m.jugeable) {
    s.juge += dt; e.sg.tot += dt;
    if (!ev.z) { s.zone += dt; e.sg.ok += dt; }
  }
  if (k === 'croisiere' && !ev.z) {
    s.trouv += dt * v;
    if (s.trouv >= CFG.trouvailleSec) {
      s.trouv = 0;
      const r: Ressource = hash(s.pid + Math.round(s.t)) % 3 ? 'minerai' : 'donnees', n = 4 * mult;
      s.gains[r] += n; emettre?.({ t: 'trouvaille', m: r, n });
    }
  }
  if (s.st >= e.sg.d - 1e-6) {
    const prime = PRIMES[k];
    if (prime) {
      const nt = note(e.sg.tot ? e.sg.ok / e.sg.tot : 1), n = ((prime[1] * e.sg.d) / 60) * nt.k * mult;
      s.gains[prime[0]] += n; emettre?.({ t: 'prime', sg: e.sg, note: nt.nom, m: prime[0], n });
    }
    if (s.i === s.plan.length - 1) { s.st = e.sg.d; return true; }
    s.st = Math.max(0, s.st - e.sg.d); s.i++;
    if (k === 'reprise' && s.rst) { s.st = Math.min(s.rst, s.plan[s.i].d - 1); s.rst = 0; }
    emettre?.({ t: 'segment', sg: s.plan[s.i], avant: e.sg });
  } else {
    const f = etape(s);
    if (f.idx !== e.idx) emettre?.({ t: 'palier', e: f });
  }
  return false;
}
export interface Versement { gains: Stock; sec: number; kJ: number }
/** Verse les gains pas encore versés. Sans danger si on l'appelle plusieurs fois. */
export function encaisser(save: Save, s: Seance): Versement {
  const gains = vide();
  for (const k of RES) { gains[k] = Math.max(0, s.gains[k] - s.banque[k]); save.res[k] += gains[k]; s.banque[k] = s.gains[k]; }
  const sec = s.t - s.tBanque, kJ = s.kJ - s.kJBanque;
  save.stats.sec += sec; save.stats.kJ += kJ; s.tBanque = s.t; s.kJBanque = s.kJ;
  return { gains, sec, kJ };
}
export function ecrireJournal(save: Save, s: Seance, b: Versement, fini: boolean): void {
  if (b.sec < 1) return;
  const j = save.journal[save.journal.length - 1];
  if (j && j.pid === s.pid && !j.fini && s.jid === j.date) {
    j.sec += b.sec; j.kJ += b.kJ; j.moy = (j.kJ * 1000) / j.sec; j.fini = fini;
    for (const k of RES) j.gains[k] += b.gains[k];
    return;
  }
  s.jid = Date.now(); save.stats.sorties++;
  save.journal.push({ pid: s.pid, date: s.jid, sec: b.sec, kJ: b.kJ, moy: (b.kJ * 1000) / b.sec, fini, gains: b.gains });
}
/** Reprise à la balise. Après une vraie coupure, on réchauffe et la prime d'endurance repart de zéro. */
export function reprendre(s: Seance, maintenant = Date.now()): Seance {
  const min = (maintenant - s.maj) / 60000, sg = s.plan[s.i];
  if (min > 30) { s.ts = 0; s.jid = null; }
  if (min > CFG.coupureMin && !['chauffe', 'reprise', 'approche'].includes(sg.k)) {
    s.rst = sg.intense ? 0 : s.st;
    if (!s.rst) sg.ok = sg.tot = 0;
    s.plan.splice(s.i, 0, seg('reprise', 'Réchauffe du réacteur', [pas(CFG.rechauffeSec, 0.45, 0.65, 'Remonte en température')]));
    s.st = 0;
  }
  return s;
}
export interface Arrivee { p: Planete; avant: number; dec: number; frag: string | null; premiere: boolean; pcAvant: number; pc: number }
export function arriver(save: Save, s: Seance): Arrivee {
  const p = planete(s.pid), avant = save.vus[p.id]?.dec || 0, pcAvant = pctGalaxie(save);
  const n = CFG.decouvertesBase + save.mod.labo + (p.min >= CFG.longTrajetMin ? 1 : 0) + (s.ano ? 1 : 0), dec = Math.min(4, avant + n);
  s.gains.donnees += (15 * (dec - avant) + (avant === 4 ? 10 : 0)) * (1 + CFG.bonusSoute * save.mod.soute);
  const v = (save.vus[p.id] ||= { dec: 0, n: 0, date: Date.now() });
  v.dec = dec; v.n++;
  let frag: string | null = null;
  if (dec === 4 && avant < 4 && save.frag < FRAGMENTS.length) { v.frag = save.frag; frag = FRAGMENTS[save.frag++]; }
  ecrireJournal(save, s, encaisser(save, s), true);
  delete save.balises[p.id];
  return { p, avant, dec, frag, premiere: avant === 0, pcAvant, pc: pctGalaxie(save) };
}
/** Après un sprint : durcit ou adoucit la pente du suivant pour que le même braquet convienne. */
export function ajusterPente(pente: number, ratio: number, cadence: number): number {
  const d = ratio < 0.92 && cadence > 95 ? 1 : ratio > 1.2 || cadence < 72 ? -1 : 0;
  return clamp(pente + d, CFG.pente.min, CFG.pente.max);
}
