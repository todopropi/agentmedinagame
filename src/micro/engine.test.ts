import test from 'node:test';
import assert from 'node:assert/strict';
import { BANC, TEMES } from './bank';
import { MICRO } from './config';
import * as M from './engine';

let llavor = 1;
const rnd = () => { llavor = (llavor * 1103515245 + 12345) % 2147483648; return llavor / 2147483648; };
const t = (a: number, m: number, d: number, h = 10) => new Date(a, m - 1, d, h).getTime();
const obre = (s: M.MicroEstat, ara: number) => M.obre(M.reprens(s), BANC, ara, rnd);
const desa = (s: M.MicroEstat): M.MicroEstat => JSON.parse(JSON.stringify(s)); // tancar i reobrir
/** Contesta n preguntes; ok(i) diu si s'encerten. */
function fes(s: M.MicroEstat, n: number, ara: number, ok: (i: number) => boolean = () => true, ms = 8000) {
  const ev: M.Esdeveniment[] = [];
  for (let i = 0; i < n; i++) {
    const c = s.dia!.cua[M.actual(s)!];
    const bona = c.ordre.indexOf(0);
    const r = M.respon(s, BANC, ok(i) ? bona : (bona + 1) % 4, ms, ara);
    const q = M.segueix(r.s, BANC, ara, rnd);
    s = q.s; ev.push(...r.ev, ...q.ev);
  }
  return { s, ev };
}
const dies = (s: M.MicroEstat, any: number, mes: number, des: number, plans: number[]) => {
  plans.forEach((n, i) => { s = obre(s, t(any, mes, des + i)); s = fes(s, n, t(any, mes, des + i)).s; });
  return s;
};

test('1. surt després de 3, tanca i reprèn a la 4 sense perdre res', () => {
  let s = fes(obre(M.nouEstat(), t(2026, 12, 21)), 3, t(2026, 12, 21)).s;
  const cua = JSON.stringify(s.dia!.cua);
  s = obre(desa(s), t(2026, 12, 21, 18));
  assert.equal(s.dia!.fetes, 3); assert.equal(M.actual(s), 3); assert.equal(JSON.stringify(s.dia!.cua), cua);
});
test('1b. tancar just després de fallar torna a la correcció i no perd la resposta', () => {
  let s = obre(M.nouEstat(), t(2026, 12, 21));
  const b = s.dia!.cua[0].ordre.indexOf(0);
  s = M.respon(s, BANC, (b + 1) % 4, 8000, t(2026, 12, 21)).s;
  s = obre(desa(s), t(2026, 12, 21, 12));
  assert.equal(s.dia!.correccio, 0); assert.equal(s.dia!.fetes, 0);
  s = M.segueix(s, BANC, t(2026, 12, 21, 12), rnd).s; assert.equal(s.dia!.fetes, 1);
});
test('1c. tancar just després d’encertar passa a la següent', () => {
  let s = obre(M.nouEstat(), t(2026, 12, 21));
  s = M.respon(s, BANC, s.dia!.cua[0].ordre.indexOf(0), 8000, t(2026, 12, 21)).s;
  s = obre(desa(s), t(2026, 12, 21, 12));
  assert.equal(M.actual(s), 1); assert.equal(s.dia!.correccio, null);
});
test('2. el temps suma només estones actives', () => {
  let s = fes(obre(M.nouEstat(), t(2026, 12, 21, 10)), 3, t(2026, 12, 21, 10), undefined, 10_000).s;
  assert.equal(s.dia!.actiuMs, 30_000);
  s = obre(desa(s), t(2026, 12, 21, 11)); // una hora fora
  assert.equal(s.dia!.actiuMs, 30_000);
  s = fes(s, 1, t(2026, 12, 21, 11), undefined, 10_000).s;
  assert.equal(s.dia!.actiuMs, 40_000);
  s = M.tempsActiu(s, 3_600_000);
  assert.equal(s.dia!.actiuMs, 40_000 + MICRO.MAX_ACTIU_PREGUNTA_MS);
});
test('3. una fallada reinicia la ratxa, no el comptador del dia', () => {
  let s = fes(obre(M.nouEstat(), t(2026, 12, 21)), 4, t(2026, 12, 21)).s;
  assert.equal(s.ratxa, 4);
  s = fes(s, 1, t(2026, 12, 21), () => false).s;
  assert.equal(s.ratxa, 0); assert.equal(s.dia!.fetes, 5); assert.equal(s.record, 4);
});
test('4. 15 contestades amb fallades tanquen el dia i aturen l’empenta', () => {
  const r = fes(obre(M.nouEstat(), t(2026, 12, 21)), 15, t(2026, 12, 21), i => i % 3 !== 0);
  assert.equal(r.s.dia!.tancat, true); assert.equal(M.actual(r.s), null); assert.equal(r.s.dies['2026-12-21'].estat, 'fet');
  assert.ok(r.ev.some(e => e.tipus === 'diaFet'));
  assert.deepEqual(M.respon(r.s, BANC, 0, 5000, t(2026, 12, 21)).s, r.s);
});
test('5. 15 encerts seguits donen descans a 7 dies i rècord', () => {
  const { s, ev } = fes(obre(M.nouEstat(), t(2026, 12, 21)), 15, t(2026, 12, 21));
  assert.deepEqual(s.descansos, [{ clau: '2026-12-21', caduca: '2026-12-28' }]);
  assert.equal(s.record, 15); assert.equal(s.recordData, '2026-12-21');
  assert.deepEqual(ev.filter(e => e.tipus === 'ratxa').map(e => (e as any).n), [3, 5, 7, 10, 15]);
});
test('5b. el descans salva la cadena dins dels 7 dies i caduca després', () => {
  const base = fes(obre(M.nouEstat(), t(2026, 12, 21)), 15, t(2026, 12, 21)).s;
  // dt buit (setmanal), dc buit (ratxa)
  let s = obre(base, t(2026, 12, 24));
  assert.equal(s.dies['2026-12-22'].amb, 'setmanal'); assert.equal(s.dies['2026-12-23'].amb, 'ratxa'); assert.equal(s.cadena, 1);
  s = obre(base, t(2026, 12, 25)); assert.equal(s.dies['2026-12-24'].estat, 'perdut'); assert.equal(s.cadena, 0);
  const vell = { ...M.nouEstat(), cadena: 3, ultimTancat: '2026-12-28', descansos: [{ clau: '2026-12-21', caduca: '2026-12-28' }], opcions: { tema: 'auto' as const, descans: 6 } };
  assert.equal(obre(vell, t(2026, 12, 30)).dies['2026-12-29'].estat, 'perdut');
});
test('6. el crèdit no acumula més d’1 dia', () => {
  let s = obre(M.nouEstat(), t(2026, 12, 21));
  s.dia!.cua.forEach(c => (c.tipus = 'calent'));
  s = fes(s, 15, t(2026, 12, 21)).s; // 30 punts, 15 sobrants
  assert.equal(s.creditDia, '2026-12-21'); assert.equal(s.credit, 0);
  s = obre(s, t(2026, 12, 22)); s.dia!.cua.forEach(c => (c.tipus = 'calent'));
  s = fes(s, 15, t(2026, 12, 22)).s;
  assert.equal(s.creditDia, '2026-12-21'); assert.equal(s.credit, 0);
  // l'endemà, 5 preguntes valen com a dia fet i el crèdit es gasta
  s = fes(obre(s, t(2026, 12, 23)), 5, t(2026, 12, 23)).s;
  s = obre(s, t(2026, 12, 24));
  assert.equal(s.dies['2026-12-23'].estat, 'fet'); assert.equal(s.dies['2026-12-23'].amb, 'credit'); assert.equal(s.creditDia, null);
});
test('6b. un dia de preguntes normals no genera crèdit', () => {
  assert.equal(fes(obre(M.nouEstat(), t(2026, 12, 21)), 15, t(2026, 12, 21)).s.credit, 0);
});
test('7. 5 de 7 dies marca el premi setmanal', () => {
  const quatre = dies(M.nouEstat(), 2026, 12, 21, [15, 15, 15, 15]);
  assert.equal(M.setmana(quatre, '2026-12-24').premi, false);
  const s = obre(quatre, t(2026, 12, 25)); const r = fes(s, 15, t(2026, 12, 25));
  assert.equal(M.setmana(r.s, '2026-12-25').premi, true); assert.ok(r.ev.some(e => e.tipus === 'premi'));
  assert.equal(M.setmana(r.s, '2026-12-28').fets, 0);
});
test('8. una pregunta sense cita oficial no entra a la cua', () => {
  const f = BANC[0];
  for (const dolent of [{ norma: '' }, { article: 'art.' }, { cita: '' }, { verificat: '' }, { url: 'https://exemple.com/llei' }, { url: 'https://boe.es.fals.com/x' }, { url: '' }])
    assert.equal(M.teCita({ ...f, ...dolent }), false, JSON.stringify(dolent));
  const banc = BANC.map((x, i) => (i < 20 ? { ...x, article: '' } : x));
  for (let i = 0; i < 50; i++) assert.ok(M.construeixCua(M.nouEstat(), banc, t(2026, 12, 21), rnd).every(c => !banc.slice(0, 20).some(x => x.id === c.fet)));
});
test('9. en auditoria, obrir un tema no el marca; i es pot desmarcar', () => {
  const s = M.nouEstat();
  assert.equal(M.obreTema(s, 'ce', true, t(2026, 12, 21)), s);
  const m = M.obreTema(s, 'ce', false, t(2026, 12, 21));
  assert.equal(m.llegits.ce, '2026-12-21'); assert.deepEqual(M.desmarcaTema(m, 'ce').llegits, {});
});
test('regla: 5 mantenen la cadena sense deute; fallar un dia no dobla el següent', () => {
  let s = dies(M.nouEstat(), 2026, 12, 21, [15, 5]);
  s = obre(s, t(2026, 12, 25)); // dc i dj buits
  assert.equal(s.dies['2026-12-22'].estat, 'minim'); assert.equal(s.dia!.cua.length, 15); assert.equal(s.dia!.fetes, 0);
});
test('regla: un sol descans setmanal per setmana', () => {
  let s = fes(obre(M.nouEstat(), t(2026, 12, 21)), 6, t(2026, 12, 21)).s;
  s = obre(s, t(2026, 12, 23)); assert.equal(s.dies['2026-12-22'].estat, 'descans'); assert.equal(s.cadena, 1);
  s = obre(s, t(2026, 12, 24)); assert.equal(s.dies['2026-12-23'].estat, 'perdut'); assert.equal(s.cadena, 0);
});
test('regla: la fallada torna com a variant a les 24 h, 3 i 7 dies', () => {
  const T0 = t(2026, 12, 21);
  let s = obre(M.nouEstat(), T0);
  const fet = s.dia!.cua[0].fet, v0 = s.dia!.cua[0].variant;
  s = fes(s, 1, T0, () => false).s;
  const troba = (x: M.MicroEstat) => x.dia!.cua.find(c => c.fet === fet && c.tipus === 'repas');
  assert.equal(troba(obre(s, t(2026, 12, 22, 9))), undefined); // 23 h: encara no
  let v = v0;
  for (const [d, e] of [[22, 1], [24, 2], [28, 3]] as const) {
    s = obre(s, t(2026, 12, d));
    const c = troba(s)!; assert.ok(c, `dia ${d}`); assert.notEqual(c.variant, v); v = c.variant;
    s = fes(s, 1, t(2026, 12, d)).s; // els repassos van primer
    if (e < 3) assert.equal(s.repassos[fet].etapa, e); else assert.equal(s.repassos[fet], undefined);
  }
});
test('regla: un repàs que venç a mig dia entra sense moure la pregunta oberta', () => {
  let s = obre(M.nouEstat(), t(2026, 12, 21, 20)); const fet = s.dia!.cua[0].fet;
  s = fes(s, 1, t(2026, 12, 21, 20), () => false).s;
  s = M.marcaVista(obre(s, t(2026, 12, 22, 8))); const oberta = s.dia!.cua[0].fet;
  s = obre(s, t(2026, 12, 22, 21));
  assert.equal(s.dia!.cua[0].fet, oberta); assert.ok(s.dia!.cua.some(c => c.fet === fet && c.tipus === 'repas'));
});
test('regla: respostes ràpides seguides no compten per al domini', () => {
  const { s } = fes(obre(M.nouEstat(), t(2026, 12, 21)), 6, t(2026, 12, 21), undefined, 1000);
  assert.equal(s.dia!.fetes, 6);
  assert.equal(Object.values(s.fets).filter(f => f.domini).length, 1); assert.equal(s.intents.length, 1);
});
test('regla: nota en punts només amb prou mostra', () => {
  const s = M.nouEstat(); s.intents = Array.from({ length: 14 }, () => ({ t: 'ce', ok: true }));
  assert.equal(M.notaEstimada(s).nota, null);
  s.intents = Array.from({ length: 20 }, (_, i) => ({ t: 'ce', ok: i < 13 })); assert.equal(M.notaEstimada(s).nota, 6.5);
});
test('banc: cites, distractors, longituds i biaix', () => {
  assert.equal(M.bancActiu(BANC).length, BANC.length);
  assert.equal(new Set(BANC.map(f => f.id)).size, BANC.length);
  for (const f of BANC) {
    assert.ok(TEMES[f.tema], f.id); assert.ok(f.variants.length >= 2, f.id);
    for (const q of f.variants) {
      const o = [q.ok, ...q.no]; assert.equal(new Set(o).size, 4, f.id);
      const l = o.map(x => x.length); assert.ok(Math.max(...l) - Math.min(...l) <= 15, `${f.id}: ${o.join(' | ')}`);
    }
  }
  const b = M.biaixLlarga(BANC); console.log(`biaix opció més llarga: ${(b * 100).toFixed(1)} % (atzar 25 %)`); assert.ok(b < 0.25);
});
test('simulació: 400 dies a l’atzar sense cues trencades ni crèdit de més', () => {
  let s = M.nouEstat();
  for (let i = 0; i < 400; i++) {
    const ara = t(2026, 12, 21 + i); s = obre(desa(s), ara);
    assert.equal(s.dia!.cua.length, 15); assert.equal(new Set(s.dia!.cua.map(c => c.fet)).size, 15);
    s = fes(s, Math.floor(rnd() * 16), ara, () => rnd() < 0.6).s;
    assert.ok(s.credit < MICRO.CREDIT_PER_DIA); assert.ok(s.cadena <= s.millorCadena || s.cadena === 0);
  }
});
