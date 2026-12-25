import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EffortDirector, type EffortRequest } from '../src/core/effort.ts';
import type { GameBridge } from '../src/core/types.ts';
import * as M from '../src/games/desert/monde.ts';
import { itineraire, penteA, PENTES } from '../src/games/desert/relief.ts';
import { Resistance } from '../src/games/desert/resistance.ts';

/** Roule `min` minutes à une part constante de la FTP. */
function rouler(ftp: number, ratio: number, min: number, st = M.newState()) {
  st.ftp = ftp;
  const se = M.newSession(st, 0);
  const ev: M.Evenement[] = [];
  for (let t = 0; t < min * 60; t++) ev.push(...M.step(st, se, ftp * ratio, 1));
  return { st, se, ev };
}

test('à effort égal en % de FTP, tout le monde reverdit pareil', () => {
  const a = rouler(150, 0.65, 30).st;
  const b = rouler(300, 0.65, 30).st;
  M.growth(a).forEach((g, i) => assert.ok(Math.abs(g - M.growth(b)[i]) < 1e-6));
});

test('plus de watts, plus d’eau, au prorata', () => {
  const eau = (r: number) => rouler(200, r, 5).se.litres;
  assert.ok(Math.abs(eau(0.8) / eau(0.4) - 2) < 1e-6);
});

test('un changement visible au moins toutes les 80 s', () => {
  const st = M.newState();
  const se = M.newSession(st, 0);
  let der = 0;
  for (let t = 1; t <= 3600; t++)
    if (M.step(st, se, 130, 1).some((e) => e.k === 'vague')) {
      assert.ok(t - der <= 80, `trou de ${t - der} s à ${t} s`);
      der = t;
    }
  assert.ok(der > 3500);
});

test('à l’arrêt, rien ne fane et rien ne pousse', () => {
  const { st, se } = rouler(200, 0.6, 20);
  const g = M.growth(st).join();
  for (let t = 0; t < 600; t++) M.step(st, se, 0, 1);
  assert.equal(M.growth(st).join(), g);
  assert.equal(se.pause, true);
});

test('la sauvegarde se relit à l’identique, un texte étranger est refusé', () => {
  const { st, se } = rouler(200, 0.7, 45);
  M.finSeance(st, se);
  assert.deepEqual(M.migrate(JSON.parse(JSON.stringify(st))), st);
  assert.throws(() => M.migrate({ v: 9 }));
});

test('relief : pentes bornées et changements très lents', () => {
  for (const duree of [0, 20, 40, 60, 90])
    for (const ampleur of [0, 1, 1.4])
      for (let graine = 0; graine < 12; graine++) {
        const P = itineraire(graine, duree);
        let avant = penteA(P, 0, ampleur);
        assert.equal(avant, PENTES.depart);
        for (let t = 1; t < (duree || 180) * 60; t++) {
          const p = penteA(P, t, ampleur);
          assert.ok(p >= PENTES.min && p <= PENTES.max);
          assert.ok(Math.abs(p - avant) < 0.2, `saut de ${p - avant} % à ${t} s`);
          avant = p;
        }
        if (duree) assert.ok(Math.abs(avant - PENTES.soir) < 0.1, 'la séance finit en douceur');
      }
});

test('la résistance passe par le socle : minimale à l’arrêt, puis le relief', () => {
  let demande: EffortRequest = { kind: 'free' };
  const r = new Resistance({ setEffort: (e: EffortRequest) => (demande = e) } as unknown as GameBridge);
  const d = new EffortDirector();
  const entree = (cadence: number) => ({ cadence, power: cadence * 1.5, ftp: 200, scale: 1, hold: false });
  r.pente(PENTES.dune);
  assert.deepEqual(demande, { kind: 'slope', grade: 3 });
  assert.equal(d.update(0.1, demande, entree(0)).op, 'release');
  let c = d.update(0.1, demande, entree(80));
  for (let t = 0; t < 40; t += 0.1) c = d.update(0.1, demande, entree(80));
  assert.deepEqual(c, { op: 'slope', grade: 3 });
  r.pente(PENTES.dune, 0.8);
  assert.deepEqual(demande, { kind: 'slope', grade: 1 });
  r.libre();
  assert.equal(demande.kind, 'free');
});

test('sans setEffort, repli sur setGrade', () => {
  const vu: number[] = [];
  const r = new Resistance({ setGrade: (g: number) => vu.push(g) } as unknown as GameBridge);
  r.pente(2);
  r.pente(2);
  r.libre();
  assert.deepEqual(vu, [2, -4]);
});
