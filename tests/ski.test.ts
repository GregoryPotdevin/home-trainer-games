import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EffortDirector } from '../src/core/effort.ts';
import type { EffortRequest } from '../src/core/types.ts';
import * as L from '../src/games/ski/logique.ts';
import { axePiste, COLS, colonnes, foret, hauteur, PAS, Sol, Z0, Z_BAS } from '../src/games/ski/relief.ts';
import { Resistance } from '../src/games/ski/resistance.ts';
import { ecrireStation, lireStation, seanceEnAttente } from '../src/games/ski/sauvegarde.ts';
import { PROJETS } from '../src/games/ski/station.ts';

/** Joue une séance comme un cycliste sérieux : la consigne en montée, léger en descente, fort quand il faut. */
function jouer(duree: L.Duree, st = L.stationNeuve(), o: { facteur?: number; max?: number; graine?: number } = {}) {
  const se = L.nouvelleSeance(duree, o.graine ?? 0.1);
  const vz = { v: 0 };
  const ev: (L.Evenement & { t: number })[] = [];
  const etapes: { type: string; duree: number; depart: number; fin: number }[] = [];
  const max = o.max ?? 4 * 3600;
  let debut = 0;
  let type: string = se.etape.type;
  let depart = se.etape.z;
  while (!se.finie && se.t < max) {
    const e = se.etape;
    let r = L.consigne(se);
    if (e.type === 'descente') r = e.sprint === 'oui' || e.avalanche?.phase === 'course' ? 1.05 : 0.5;
    if (e.type === 'flambeaux') r = 0.4;
    for (const x of L.avancer(st, se, r * (o.facteur ?? 1), 200, 0.1, vz)) ev.push({ ...x, t: se.t });
    if (se.etape !== e || se.finie) {
      etapes.push({ type, duree: se.t - debut, depart, fin: e.z });
      debut = se.t;
      type = se.etape.type;
      depart = se.etape.z;
    }
  }
  return { st, se, ev, etapes };
}

test('les séances de 20 à 90 minutes durent le temps annoncé, à 2 minutes près', () => {
  for (const d of [20, 40, 60, 90] as const) {
    const { se, etapes } = jouer(d);
    assert.ok(se.finie);
    assert.ok(Math.abs(se.t / 60 - d) < 2, `${d} min prévues, ${(se.t / 60).toFixed(1)} jouées`);
    assert.equal(etapes.at(-1)!.type, 'flambeaux');
    assert.ok(Math.abs(etapes.at(-1)!.duree - 300) < 45, `flambeaux : ${etapes.at(-1)!.duree}`);
    assert.ok(Math.abs(etapes[0].duree - 300) < 25);
    for (const e of etapes.slice(1, -1)) {
      if (e.type === 'montee') assert.ok(e.duree > 230 && e.duree < 510, `montée de ${e.duree} s`);
      else assert.ok(e.duree > 95 && e.duree < 200, `descente de ${e.duree} s`);
    }
  }
});

test('le premier télésiège est très léger puis durcit en douceur', () => {
  const se = L.nouvelleSeance(40);
  let avant = L.consigne(se);
  assert.ok(avant <= 0.4);
  for (let t = 1; t <= 300; t++) {
    se.etape.t = t;
    const c = L.consigne(se);
    assert.ok(c >= avant - 1e-9 && c - avant < 0.01);
    avant = c;
  }
  assert.ok(avant <= 0.65);
});

test('montées en ERG, descentes, sprints et avalanches en pente, menus libres', () => {
  const st = L.stationNeuve();
  st.achats = ['sommet2'];
  const se = L.nouvelleSeance(60, 0.1);
  const vz = { v: 0 };
  assert.deepEqual(L.demande(null), { kind: 'free' });
  const vus = new Set<string>();
  while (!se.finie) {
    const d = L.demande(se);
    const e = se.etape;
    assert.equal(d.kind, e.type === 'montee' ? 'erg' : 'slope');
    if (d.kind === 'erg') assert.ok(d.ftpRatio >= 0.35 && d.ftpRatio <= 0.97);
    if (d.kind === 'slope') {
      const fort = e.avalanche?.phase === 'course' || e.sprint === 'oui';
      assert.ok(fort ? d.grade >= 3 : d.grade <= 0);
      vus.add(e.avalanche?.phase === 'course' ? 'avalanche' : e.sprint === 'oui' ? 'sprint' : e.type);
    }
    L.avancer(st, se, L.consigne(se) * (vus.has('sprint') ? 1 : 1.1), 200, 0.1, vz);
  }
  assert.deepEqual([...vus].sort(), ['avalanche', 'descente', 'flambeaux', 'sprint']);
  assert.deepEqual(L.demande(se), { kind: 'free' });
});

test('à même part de FTP, tout le monde gagne pareil', () => {
  assert.equal(jouer(20).st.stats.gagne, jouer(20).st.stats.gagne);
  const a = L.stationNeuve();
  const b = L.stationNeuve();
  L.avancer(a, L.nouvelleSeance(0), 0.7, 150, 1, { v: 0 });
  L.avancer(b, L.nouvelleSeance(0), 0.7, 320, 1, { v: 0 });
  assert.equal(a.argent, b.argent);
});

test('mieux pédaler en montée fait partir de plus haut', () => {
  const depart = (f: number) => jouer(20, L.stationNeuve(), { facteur: f }).etapes[1].depart;
  assert.ok(depart(1.1) > depart(0.95));
  assert.ok(depart(0.95) > depart(0.85));
});

test('les watts règlent la vitesse et la longueur des sauts', () => {
  const e = L.nouvelleSeance(20).etape;
  e.type = 'descente';
  e.vitesse = 16;
  assert.ok(L.vitesseDescente(e, 1) > 1.4 * L.vitesseDescente(e, 0.5));
  assert.ok(L.vitesseDescente(e, 0.1) > 5, 'on glisse toujours');
  assert.ok(L.longueurSaut(true, 1.2, false) > 2 * L.longueurSaut(true, 0.6, false));
  assert.ok(L.longueurSaut(false, 1, false) > L.longueurSaut(false, 0.4, false));
});

test('sprint annoncé avant chaque grand saut, court', () => {
  const { ev } = jouer(60, L.stationNeuve(), { graine: 0.9 });
  const s = ev.filter((e) => e.k === 'annonceSprint' || e.k === 'sprint' || (e.k === 'envol' && e.grand));
  assert.ok(s.length >= 9);
  for (let i = 0; i < s.length; i += 3) {
    assert.deepEqual(s.slice(i, i + 3).map((e) => e.k), ['annonceSprint', 'sprint', 'envol']);
    assert.ok(s[i + 1].t - s[i].t > 5);
    const d = s[i + 2].t - s[i + 1].t;
    assert.ok(d > 8 && d < 20, `sprint de ${d} s`);
  }
});

test('avalanche : une au plus, annoncée, une minute, et désactivable', () => {
  const st = () => ({ ...L.stationNeuve(), achats: ['sommet2', 'sommet3'] });
  const { ev } = jouer(90, st(), { graine: 0.1 });
  const t = (k: string) => ev.filter((e) => e.k === k).map((e) => e.t);
  assert.equal(t('avalanche').length, 1);
  assert.ok(t('avalanche')[0] - t('annonceAvalanche')[0] >= 13);
  const d = t('finAvalanche')[0] - t('avalanche')[0];
  assert.ok(d > 50 && d < 61, `${d} s`);
  assert.equal(jouer(90, st(), { graine: 0.9 }).ev.some((e) => e.k === 'avalanche'), false);
  assert.equal(jouer(90, { ...st(), avalanche: false }).ev.some((e) => e.k === 'avalanche'), false);
});

test('progression : du neuf à chaque montée au début, une station complète en 6 à 20 h', () => {
  const st = L.stationNeuve();
  const un = jouer(40, st);
  const achats = un.ev.filter((e) => e.k === 'achat');
  assert.ok(achats.length >= 5 && achats.length <= 12, `${achats.length} achats`);
  assert.ok(achats[0].t < 300, `premier achat à ${achats[0].t} s`);
  let h = un.se.t;
  while (st.achats.length < PROJETS.length && h < 40 * 3600) h += jouer(60, st).se.t;
  assert.ok(h > 6 * 3600 && h < 20 * 3600, `${(h / 3600).toFixed(1)} h`);
});

test('la démo montre presque toute la station en moins de 12 minutes', () => {
  const { se, st, ev } = jouer(-1);
  assert.ok(se.finie && se.t < 720, `${se.t} s`);
  assert.ok(st.achats.length >= 10, `${st.achats.length} achats`);
  assert.ok(ev.some((e) => e.k === 'avalanche'));
});

test('la station ne perd jamais rien : pas de temps, pas de changement', () => {
  const st = L.stationNeuve();
  const se = L.nouvelleSeance(40);
  L.avancer(st, se, 0.6, 200, 5, { v: 0 });
  const copie = JSON.stringify([st, se]);
  L.avancer(st, se, 0, 200, 0, { v: 0 });
  assert.equal(JSON.stringify([st, se]), copie);
});

test('le chantier choisi passe en premier ; la Cime attend le col', () => {
  const st = L.stationNeuve();
  assert.equal(L.prochain(st)!.id, PROJETS[0].id);
  st.choix = PROJETS[2].id;
  assert.equal(L.prochain(st)!.id, PROJETS[2].id);
  st.choix = 'sommet3';
  assert.equal(L.prochain(st)!.id, PROJETS[0].id);
});

test('rentrer depuis une montée ou une descente mène aux flambeaux puis à la fin', () => {
  for (const attendre of [120, 380]) {
    const st = L.stationNeuve();
    const se = L.nouvelleSeance(0);
    const vz = { v: 0 };
    while (se.t < attendre) L.avancer(st, se, 0.6, 200, 0.1, vz);
    L.rentrer(st, se);
    const t = se.t;
    while (!se.finie && se.t < t + 700) L.avancer(st, se, 0.4, 200, 0.1, vz);
    assert.ok(se.finie && se.t - t < 400);
  }
});

test('dosage : appliqué aux pentes par le jeu, à l’ERG par le socle, jamais deux fois', () => {
  const envois: EffortRequest[] = [];
  const r = new Resistance({ setEffort: (e) => envois.push(e) });
  r.demander({ kind: 'slope', grade: 3 }, 0.8);
  r.demander({ kind: 'slope', grade: 3 }, 0.8);
  r.demander({ kind: 'erg', ftpRatio: 0.8 }, 0.8);
  r.demander({ kind: 'slope', grade: -3 }, 0.6);
  assert.deepEqual(envois, [{ kind: 'slope', grade: 1 }, { kind: 'erg', ftpRatio: 0.8 }, { kind: 'slope', grade: -4 }]);
});

test('avec le directeur du socle : minimum à l’arrêt, départ doux', () => {
  const d = new EffortDirector();
  const se = L.nouvelleSeance(40);
  const entree = { cadence: 0, power: 0, ftp: 200, scale: 1, hold: false };
  assert.equal(d.update(0.1, L.demande(se), entree).op, 'release');
  let c = d.update(0.1, L.demande(se), entree);
  for (let t = 0; t < 10; t += 0.1) c = d.update(0.1, L.demande(se), { ...entree, cadence: 80, power: 60 });
  assert.ok(c.op === 'erg' && c.watts <= 80);
  for (let t = 0; t < 2; t += 0.1) c = d.update(0.1, L.demande(se), entree);
  assert.equal(c.op, 'release');
});

test('sauvegardes réelle, simulée et de démo séparées ; séance reprise', () => {
  const st = L.stationNeuve();
  st.argent = 777;
  const se = L.nouvelleSeance(40);
  se.t = 100;
  ecrireStation('reel', st, se);
  assert.equal(lireStation('reel').argent, 777);
  assert.equal(lireStation('sim').argent, 0);
  assert.equal(lireStation('demo').argent, 0);
  assert.equal(seanceEnAttente('reel')!.t, 100);
  assert.equal(seanceEnAttente('sim'), null);
  se.finie = true;
  ecrireStation('reel', st, se);
  assert.equal(seanceEnAttente('reel'), null);
});

test('une sauvegarde abîmée ne casse rien', () => {
  const s = L.migrer({ argent: 'x', achats: ['chalets', 'pirate', 'chalets'], duree: 33, stats: { record: -4 } });
  assert.equal(s.argent, 0);
  assert.deepEqual(s.achats, ['chalets']);
  assert.equal(s.duree, 40);
  assert.equal(s.stats.record, 0);
  assert.deepEqual(L.migrer(null), L.stationNeuve());
});

test('relief : pistes en pente régulière, sans arbre ni croisement, sol identique à la grille', () => {
  for (let n = 0; n < 3; n++)
    for (let z = 120; z < 3600; z += 20) {
      const p = (hauteur(axePiste(n, z + 20), z + 20) - hauteur(axePiste(n, z), z)) / 20;
      assert.ok(p > 0.02 && p < 0.75, `piste ${n}, z ${z}, pente ${p.toFixed(2)}`);
      assert.equal(foret(axePiste(n, z) + 12, z), 0);
    }
  for (let z = 450; z < 3600; z += 20) {
    assert.ok(axePiste(1, z) - axePiste(0, z) > 60);
    assert.ok(axePiste(0, z) - axePiste(2, z) > 34);
  }
  const sol = new Sol();
  while (sol.calculer(400) < 1);
  for (const [i, j] of [[70, 300], [10, 500], [130, 200]])
    assert.ok(Math.abs(sol.sous(colonnes[i], Z0 + j * PAS) - sol.y[j * (COLS + 1) + i]) < 0.02);
  assert.ok(Math.abs(sol.sous(0, Z_BAS)) < 3);
});
