import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CFG, PROFILS, SECTEURS, type ProfilId } from '../src/games/interstellaire/config.ts';
import { demanderEffort } from '../src/games/interstellaire/effort.ts';
import {
  PLANETES, SAVE0, ajusterPente, arriver, avancer, creerSeance, encaisser, etape, evaluer, genererPlan, nettoyerSave, pctGalaxie, reprendre, resteTotal, somme, surplus,
  type Mesure, type Seance,
} from '../src/games/interstellaire/logique.ts';

const FTP = 200;
const suivre = (s: Seance): Mesure => {
  const e = etape(s);
  return { watts: e.cible * FTP, cadence: e.p.cad ?? 86, reference: 86, ftp: FTP, jugeable: true, monte: false };
};
const voler = (s: Seance, secondes = Infinity, m = suivre): boolean => {
  for (let t = 0; t < secondes; t += 0.5) if (avancer(s, 0.5, m(s), 0)) return true;
  return false;
};

test('un plan dure exactement la distance, commence par le préchauffage et finit par l’approche', () => {
  for (const min of [20, 25, 30, 45, 60, 90, 120]) for (const prof of Object.keys(PROFILS) as ProfilId[]) for (let g = 0; g < 8; g++) {
    const plan = genererPlan(min, prof, 'g' + g, g % 2 === 0);
    assert.equal(somme(plan), min * 60);
    assert.equal(plan[0].k, 'chauffe'); assert.ok(plan[0].d >= 300);
    assert.equal(plan.at(-1)!.k, 'approche');
    plan.forEach((s, i) => { if (s.intense) assert.ok(['recup', 'saut'].includes(plan[i + 1].k), `${s.k} suivi d’une récupération`); });
  }
});
test('courts, moyens et longs trajets existent dès le premier secteur', () => {
  const d = SECTEURS[0].dest.filter((x) => x[2] === 0).map((x) => x[0]);
  assert.ok(Math.min(...d) <= 20 && Math.max(...d) >= 60 && d.some((x) => x >= 30 && x <= 45));
});
test('les améliorations ne changent ni la durée ni les efforts', () => {
  const p = PLANETES[0], a = SAVE0(), b = SAVE0(); b.mod = { reacteur: 4, bouclier: 3, scanner: 3, soute: 3, labo: 2 };
  assert.deepEqual(creerSeance(a, p).plan, creerSeance(b, p).plan);
});
test('un trajet complet fait progresser la galaxie', () => {
  const sv = SAVE0(), s = creerSeance(sv, PLANETES[0]);
  assert.ok(voler(s)); const r = arriver(sv, s);
  assert.ok(r.pc > r.pcAvant && sv.res.plasma > 100 && pctGalaxie(sv) > 0);
  assert.equal(encaisser(sv, s).gains.plasma, 0, 'pas de double versement');
});
test('une balise garde les gains et réchauffe après une vraie coupure', () => {
  const sv = SAVE0(), s = creerSeance(sv, PLANETES[0]); voler(s, 700);
  const g = s.gains.plasma, reste = resteTotal(s); encaisser(sv, s); assert.equal(sv.res.plasma, g);
  sv.balises[s.pid] = s; const relu = nettoyerSave(JSON.parse(JSON.stringify(sv))).balises[s.pid]; assert.ok(relu);
  assert.equal(resteTotal(reprendre(structuredClone(relu), relu.maj + 60_000)), reste);
  const tard = reprendre(relu, relu.maj + 3_600_000); assert.equal(tard.plan[tard.i].k, 'reprise'); assert.ok(voler(tard));
});
test('en puissance imposée, on juge la cadence ; dans un sprint, les watts', () => {
  const e = etape(creerSeance(SAVE0(), PLANETES[0])), m: Mesure = { watts: 20, cadence: 88, reference: 88, ftp: FTP, jugeable: true, monte: false };
  assert.equal(evaluer(e, m).z, 0); assert.equal(evaluer(e, { ...m, cadence: 45 }).z, -1); assert.equal(evaluer(e, { ...m, cadence: 0 }).z, 0, 'capteur sans cadence');
  const sp = { ...e, p: { ...e.p, sprint: 1 }, cible: 1.15 };
  assert.equal(evaluer(sp, m).z, -1); assert.equal(evaluer(sp, { ...m, watts: 260 }).z, 0);
});
test('la demande de résistance suit le palier', () => {
  const vus: unknown[] = [], pont = { setEffort: (r: unknown) => vus.push(r), setGrade: (g: number) => vus.push(g) } as never;
  const e = etape(creerSeance(SAVE0(), PLANETES[0]));
  demanderEffort(pont, null, 3); demanderEffort(pont, e, 3); demanderEffort(pont, { ...e, p: { ...e.p, sprint: 1 } }, 3);
  assert.deepEqual(vus, [{ kind: 'free' }, { kind: 'erg', ftpRatio: e.cible }, { kind: 'slope', grade: 3 }]);
  const ancien: number[] = []; demanderEffort({ setGrade: (g: number) => ancien.push(g) } as never, null, 3); assert.ok(ancien[0] <= 0);
});
test('la pente des sprints reste dans ses bornes', () => {
  assert.equal(ajusterPente(3, 0.8, 105), 4); assert.equal(ajusterPente(3, 1.3, 90), 2); assert.equal(ajusterPente(3, 1, 90), 3);
  assert.equal(ajusterPente(CFG.pente.max, 0.5, 120), CFG.pente.max); assert.equal(ajusterPente(CFG.pente.min, 2, 60), CFG.pente.min);
});
test('une sauvegarde abîmée ne casse rien', () => {
  for (const x of [null, 3, 'x', {}, { res: 1, vus: [], balises: { s0p0: { plan: [{}], i: 0 } }, journal: [null] }]) assert.equal(nettoyerSave(x).v, 1);
});

/** Vole tout le trajet à une part donnée de la cible. */
const aPart = (part: number, mod = SAVE0().mod) => {
  const sv = SAVE0(); sv.mod = mod; const s = creerSeance(sv, PLANETES[0]), intervalles = s.plan.filter((x) => !['croisiere', 'approche'].includes(x.k)).map((x) => x.d);
  let t = 0; while (!avancer(s, 0.5, { ...suivre(s), watts: suivre(s).watts * part }, 0)) t += 0.5;
  return { s, t: t + 0.5, fin: s.plan.filter((x) => !['croisiere', 'approche'].includes(x.k)).map((x) => x.d), intervalles };
};
test('au-dessus du max : même durée, mêmes gains, surplus visible', () => {
  const a = aPart(1), b = aPart(1.4);
  assert.equal(b.t, a.t); assert.equal(a.t, 1200); assert.ok(Math.abs(b.s.gains.plasma - a.s.gains.plasma) < 0.01);
  assert.equal(surplus(280, 200), 80); assert.equal(surplus(206, 200), 0);
});
test('dans la tolérance : aucun effet sur la durée', () => {
  const a = aPart(0.92); assert.equal(a.t, 1200); assert.equal(a.s.retard, 0);
});
test('20 % en dessous : le trajet s’allonge, sans rallonger les intervalles', () => {
  const a = aPart(0.8), b = aPart(1); assert.ok(a.t > 1290 && a.t < 1400, String(a.t));
  assert.ok(Math.abs(a.t - 1200 - a.s.retard!) < 1.5); assert.deepEqual(a.fin, a.intervalles);
  assert.ok(a.s.gains.plasma <= b.s.gains.plasma, 'ralentir ne rapporte pas plus');
});
test('le ralentissement est progressif, et la montée en résistance ne coûte rien', () => {
  const s = creerSeance(SAVE0(), PLANETES[0]); voler(s, 60); let v = s.v!;
  for (let i = 0; i < 60; i++) { avancer(s, 0.5, { ...suivre(s), watts: 40 }, 0); assert.ok(v - s.v! < 0.16 && s.v! <= v + 1e-9); v = s.v!; }
  assert.ok(v < 0.6 && v >= CFG.vitesse.mini);
  const m = creerSeance(SAVE0(), PLANETES[0]); voler(m, 30, (x) => ({ ...suivre(x), watts: 20, monte: true })); assert.equal(m.retard, 0);
});
test('les améliorations ne changent pas le max', () => {
  const a = aPart(0.8), b = aPart(0.8, { reacteur: 4, bouclier: 3, scanner: 3, soute: 3, labo: 2 }); assert.equal(a.t, b.t);
});
