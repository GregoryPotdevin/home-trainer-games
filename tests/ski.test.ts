import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EffortDirector } from '../src/core/effort.ts';
import type { EffortRequest } from '../src/core/types.ts';
import * as L from '../src/games/ski/logique.ts';
import * as C from '../src/games/ski/course.ts';
import { axePiste, COLS, colonnes, foret, hauteur, PAS, Sol, Z0, Z_BAS } from '../src/games/ski/relief.ts';
import { Resistance } from '../src/games/ski/resistance.ts';
import { ecrireStation, lireStation, seanceEnAttente } from '../src/games/ski/sauvegarde.ts';
import { PROJETS } from '../src/games/ski/station.ts';

/** Joue une séance comme un cycliste sérieux : la consigne en montée, léger en descente, fort quand il faut. */
function jouer(duree: L.Duree, st = L.stationNeuve(), o: { facteur?: number; doux?: number; fort?: number; max?: number; graine?: number } = {}) {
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
    if (e.type === 'descente') r = L.effortFort(e) ? (o.fort ?? 1.05) : (o.doux ?? 0.5);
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

test('montées en ERG, descentes, relances, sprints et avalanches en pente, menus libres', () => {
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
      const fort = L.effortFort(e);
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
  assert.ok(L.longueurSaut(true, 1.2) > 2 * L.longueurSaut(true, 0.6));
  assert.ok(L.longueurSaut(false, 1) > L.longueurSaut(false, 0.4));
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

test('avalanches : annoncées, une minute, espacées d’au moins 25 min, et désactivables', () => {
  const st = () => ({ ...L.stationNeuve(), achats: ['sommet2', 'sommet3'] });
  const { ev } = jouer(90, st(), { graine: 0.1 });
  const t = (k: string) => ev.filter((e) => e.k === k).map((e) => e.t);
  const a = t('avalanche');
  assert.ok(a.length >= 2 && a.length <= 3, `${a.length} avalanches`);
  a.forEach((x, i) => {
    assert.ok(x - t('annonceAvalanche')[i] >= 13);
    if (i) assert.ok(x - a[i - 1] > 1500);
    const d = t('finAvalanche')[i] - x;
    assert.ok(d > 45 && d < 61, `${d} s`);
  });
  assert.equal(jouer(90, st(), { graine: 0.9 }).ev.some((e) => e.k === 'avalanche'), false);
  assert.equal(jouer(90, { ...st(), avalanche: false }).ev.some((e) => e.k === 'avalanche'), false);
});

const complete = () => ({ ...L.stationNeuve(), achats: ['sommet2', 'sommet3'], avalanche: false });

test('la descente reste une récupération : relances de moins de 14 s, annoncées, un tiers du temps au plus', () => {
  const { ev, etapes } = jouer(60, complete());
  const s = ev.filter((e) => e.k === 'annonceRelance' || e.k === 'relance' || (e.k === 'envol' && !e.grand));
  let fort = 0;
  let nb = 0;
  s.forEach((e, i) => {
    if (e.k !== 'relance') return;
    nb++;
    assert.equal(s[i - 1].k, 'annonceRelance');
    assert.ok(e.t - s[i - 1].t > 3);
    assert.equal(s[i + 1].k, 'envol');
    const d = s[i + 1].t - e.t;
    assert.ok(d > 4 && d < 14, `relance de ${d.toFixed(1)} s`);
    fort += d;
  });
  assert.ok(nb >= 6, `${nb} relances`);
  const total = etapes.filter((e) => e.type === 'descente').reduce((x, e) => x + e.duree, 0);
  assert.ok(fort + 15 * ev.filter((e) => e.k === 'sprint').length < total / 3);
});

const places = (doux: number, fort: number) => {
  const p = jouer(90, complete(), { doux, fort }).ev.flatMap((e) => (e.k === 'arrivee' ? [e.place] : []));
  return p.reduce((a, b) => a + b, 0) / p.length;
};

test('course : les relances bien poussées gagnent, la récupération tranquille perd des places', () => {
  const [mou, normal, vif] = [places(0.38, 0.6), places(0.5, 0.95), places(0.6, 1.2)];
  assert.ok(vif < normal && normal < mou, `${vif} < ${normal} < ${mou}`);
  assert.ok(vif <= 1.6 && mou > 3.2 && normal > 1.5 && normal < 3.2, `${vif}, ${normal}, ${mou}`);
});

test('un rival reste à portée de vue, qu’on récupère ou qu’on pousse', () => {
  const temps: number[] = [];
  const rang: number[] = [];
  for (const r of [0.4, 0.6, 0.85, 1]) {
    const st = complete();
    const se = L.nouvelleSeance(60, 0.9);
    const vz = { v: 0 };
    let n = 0;
    let vus = 0;
    let pres = 0;
    let max = 0;
    let t = 0;
    const places: number[] = [];
    while (!se.finie) {
      const montee = se.etape.type === 'montee';
      for (const x of L.avancer(st, se, montee ? L.consigne(se) : r, 200, 0.1, vz))
        if (x.k === 'arrivee') {
          places.push(x.place);
          t += x.temps;
        }
      const c = se.etape.course;
      // Le temps que les rivaux rattrapent l'avance prise au départ
      if (!c || c.finie || c.t < 15) continue;
      const devant = c.rivaux.map((a) => se.etape.z - a.z);
      const ecart = Math.min(...devant.map(Math.abs)) / Math.max(6, vz.v);
      n++;
      max = Math.max(max, ecart);
      if (ecart < 1.4) pres++;
      // La caméra suit à 5 m : ce qui est plus loin derrière ne se voit pas
      if (devant.some((d) => d > -4 && d < 55)) vus++;
    }
    const mot = `${r * 100} % : écart max ${max.toFixed(2)} s, à moins d’1,4 s ${((pres / n) * 100).toFixed(0)} %, en vue ${((vus / n) * 100).toFixed(0)} %, places ${places}`;
    assert.ok(max < 2 && pres / n > 0.8 && vus / n > 0.75, mot);
    temps.push(t);
    rang.push(places.reduce((a, b) => a + b, 0) / places.length);
  }
  for (let i = 1; i < 4; i++) assert.ok(temps[i] < temps[i - 1] && rang[i] <= rang[i - 1], `${temps} ${rang}`);
  assert.ok(rang[3] < 1.5 && rang[0] > 3);
});

test('perdre des places ne coûte rien : la dernière place rapporte aussi', () => {
  const { ev } = jouer(40, L.stationNeuve(), { doux: 0.3, fort: 0.3 });
  const a = ev.filter((e) => e.k === 'arrivee');
  assert.ok(a.length >= 3);
  for (const e of a) assert.ok(e.gain > 0);
});

test('une montée régulière donne de l’avance au départ', () => {
  const avance = (secoue: boolean) => {
    const st = L.stationNeuve();
    const se = L.nouvelleSeance(40, 0.9);
    const vz = { v: 0 };
    for (let i = 0; se.etape.type === 'montee'; i++) L.avancer(st, se, L.consigne(se) * (secoue ? (i % 300 < 150 ? 0.5 : 1.5) : 1), 200, 0.1, vz);
    return se.etape.course!.avance;
  };
  assert.ok(avance(false) > 3.9);
  assert.ok(avance(true) < 2);
});

test('fantôme : seul un meilleur temps valide le remplace, et il rejoue ses passages', () => {
  const st = complete();
  const un = jouer(20, st, { doux: 0.5 });
  const [cle, r] = Object.entries(st.records)[0];
  assert.ok(un.ev.some((e) => e.k === 'arrivee' && e.record && e.ecart === null));
  const [piste, depart] = cle.split(':').map(Number);
  assert.equal(depart % 150, 0);
  const c = C.nouvelleCourse(piste, depart, 0, r);
  assert.equal(C.zFantome(c), depart);
  c.t = r.t / 2;
  const z = C.zFantome(c)!;
  assert.ok(z < depart && z > C.Z_ARRIVEE);
  assert.ok(Math.abs(C.ecartFantome(c, z)!) < 0.05);
  const avant = r.t;
  jouer(20, st, { doux: 0.4, fort: 0.8 });
  assert.equal(st.records[cle].t, avant);
  jouer(20, st, { doux: 0.65, fort: 1.2 });
  assert.ok(st.records[cle].t < avant);
  assert.deepEqual(L.migrer(JSON.parse(JSON.stringify(st))).records, JSON.parse(JSON.stringify(st.records)));
  assert.deepEqual(L.migrer({ records: { '0:1950': { t: 'x' }, pirate: r } }).records, {});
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

test("résister à l'avalanche compte pour le classement, même sans sprint final", () => {
  const place = (r: number) => {
    const c = C.nouvelleCourse(0, 2700, 2, null);
    let z = 2700;
    const dt = 0.1;
    while (z > C.Z_ARRIVEE) {
      const phase = z > 2400 ? 'leger' : z > 1000 ? 'avalanche' : 'final';
      const part = phase === 'avalanche' ? r : 0.5;
      const v = phase === 'avalanche' ? 17 + 11 * part : 20;
      z -= v * dt;
      C.avancerCourse(c, { z, v, r: part, phase, victoires: 0, vmin: 6, vmax: 45 }, dt);
    }
    return c.place;
  };
  assert.equal(place(0.5), 4);
  assert.ok(place(1.05) <= 2);
});
