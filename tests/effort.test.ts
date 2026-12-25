import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EffortDirector, type EffortCommand, type EffortRequest } from '../src/core/effort.ts';

const ERG: EffortRequest = { kind: 'erg', ftpRatio: 0.7 };
const run = (d: EffortDirector, sec: number, req: EffortRequest, cadence: number, power = cadence * 1.5, extra = {}) => {
  const out: EffortCommand[] = [];
  for (let t = 0; t < sec - 1e-9; t += 0.1) out.push(d.update(0.1, req, { cadence, power, ftp: 200, scale: 1, hold: false, ...extra }));
  return out;
};
const last = (c: EffortCommand[]) => c[c.length - 1];
const watts = (c: EffortCommand) => (c.op === 'erg' ? c.watts : -1);

test("aucune résistance tant qu'on ne pédale pas", () => {
  const d = new EffortDirector();
  for (const r of [ERG, { kind: 'slope', grade: 8 }] as EffortRequest[]) assert.ok(run(d, 120, r, 0).every((c) => c.op === 'release'));
});
test('rien pendant les premiers tours, puis montée douce sans à-coup', () => {
  const d = new EffortDirector();
  assert.ok(run(d, 2.8, ERG, 80).every((c) => c.op === 'release'));
  const w = run(d, 40, ERG, 80).filter((c) => c.op === 'erg').map(watts);
  assert.ok(w[0] <= 65, `départ à ${w[0]} W`);
  assert.ok(w.every((x, i) => !i || (x >= w[i - 1] && x - w[i - 1] <= 5)));
  assert.ok(w[100] < 110);
  assert.equal(w.at(-1), 140);
});
test('arrêt : relâchement rapide, puis reprise progressive courte', () => {
  const d = new EffortDirector();
  run(d, 40, ERG, 80);
  assert.equal(last(run(d, 1.4, ERG, 0)).op, 'release');
  run(d, 10, ERG, 0);
  const w = run(d, 14, ERG, 80).filter((c) => c.op === 'erg').map(watts);
  assert.ok(w[0] <= 65);
  assert.equal(w.at(-1), 140);
});
test('longue pause : montée longue', () => {
  const d = new EffortDirector();
  run(d, 40, ERG, 80);
  run(d, 200, ERG, 0);
  assert.ok(watts(last(run(d, 14, ERG, 80))) < 110);
});
test('cadence effondrée en ERG : on relâche, puis on revient', () => {
  const d = new EffortDirector();
  run(d, 40, ERG, 80);
  assert.equal(last(run(d, 2.5, ERG, 42)).op, 'release');
  assert.equal(d.phase, 'relief');
  assert.equal(watts(last(run(d, 14, ERG, 75))), 140);
});
test('la pente reste active à basse cadence', () => {
  const d = new EffortDirector();
  const s: EffortRequest = { kind: 'slope', grade: 5 };
  run(d, 40, s, 80);
  assert.deepEqual(last(run(d, 5, s, 40)), { op: 'slope', grade: 5 });
});
test('pause du jeu et mode libre : minimum immédiat', () => {
  const d = new EffortDirector();
  run(d, 40, ERG, 80);
  assert.equal(run(d, 0.1, ERG, 80, 120, { hold: true })[0].op, 'release');
  assert.equal(run(d, 0.1, { kind: 'free' }, 80)[0].op, 'release');
});
test('home trainer sans cadence : la puissance suffit', () => {
  const d = new EffortDirector();
  assert.equal(watts(last(run(d, 40, ERG, 0, 60))), 140);
});
test('réglage personnel des efforts', () => {
  const d = new EffortDirector();
  assert.equal(watts(last(run(d, 40, ERG, 80, 120, { scale: 0.8 }))), 110);
});
