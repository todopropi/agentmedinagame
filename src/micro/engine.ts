/**
 * Motor del mode joc: funcions pures, sense React ni emmagatzematge.
 * Cada funció rep un estat i en torna un de nou. El temps sempre entra per paràmetre.
 */
import { MICRO } from './config';
import type { Fet } from './bank';

export type Tipus = 'repas' | 'calent' | 'nova' | 'record';
export type EstatDia = 'fet' | 'minim' | 'descans' | 'perdut';

export interface Casella {
  fet: string;
  variant: number;
  /** ordre[i] = 0 per a la correcta, 1..3 per als distractors. */
  ordre: number[];
  tipus: Tipus;
  ms: number;
  vista: boolean;
  resposta?: { opcio: number; ok: boolean; rapida: boolean };
}
export interface Dia {
  clau: string;
  cua: Casella[];
  fetes: number;
  encerts: number;
  punts: number;
  actiuMs: number;
  /** Correcció oberta: casella que s'està mostrant ja contestada. */
  correccio: number | null;
  tancat: boolean;
}
export interface Descans { clau: string; caduca: string }
export interface DiaPassat { fetes: number; encerts: number; ms: number; estat: EstatDia; amb?: 'setmanal' | 'ratxa' | 'credit' }
export interface Repas { des: number; etapa: number; toca: number }
export interface MicroEstat {
  v: 1;
  dia: Dia | null;
  dies: Record<string, DiaPassat>;
  ultimTancat: string | null;
  cadena: number;
  millorCadena: number;
  ratxa: number;
  record: number;
  recordData: string | null;
  descansos: Descans[];
  /** Punts sobrants que encara no fan un dia, i dia guardat (com a màxim un). */
  credit: number;
  creditDia: string | null;
  repassos: Record<string, Repas>;
  fets: Record<string, { variant: number; vist: number; domini: boolean }>;
  /** Últims intents vàlids (sense els ràpids), del més antic al més nou. */
  intents: { t: string; ok: boolean }[];
  rapidesSeguides: number;
  llegits: Record<string, string>;
  opcions: { tema: 'auto' | 'clar' | 'fosc'; descans: number | null };
}
export type Esdeveniment =
  | { tipus: 'ratxa'; n: number; record: boolean }
  | { tipus: 'descans'; caduca: string }
  | { tipus: 'credit' }
  | { tipus: 'diaFet' }
  | { tipus: 'premi' };

export const nouEstat = (): MicroEstat => ({
  v: 1, dia: null, dies: {}, ultimTancat: null, cadena: 0, millorCadena: 0, ratxa: 0, record: 0, recordData: null,
  descansos: [], credit: 0, creditDia: null, repassos: {}, fets: {}, intents: [], rapidesSeguides: 0, llegits: {},
  opcions: { tema: 'auto', descans: null },
});

// ── Dates (sempre en hora local del mòbil) ─────────────────────
const p2 = (n: number) => String(n).padStart(2, '0');
export const clauDia = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const sumaDies = (clau: string, n: number) => { const [a, m, d] = clau.split('-').map(Number); return clauDia(new Date(a, m - 1, d + n, 12).getTime()); };
/** 0 = dilluns … 6 = diumenge */
export const diaSetmana = (clau: string) => { const [a, m, d] = clau.split('-').map(Number); return (new Date(a, m - 1, d, 12).getDay() + 6) % 7; };
const dilluns = (clau: string) => sumaDies(clau, -diaSetmana(clau));

// ── Filtre de veracitat ────────────────────────────────────────
const OFICIALS = ['boe.es', 'gencat.cat'];
export function teCita(f: Partial<Fet>): boolean {
  if (!f.norma?.trim() || !f.cita?.trim() || !/\d/.test(f.article || '') || !/^\d{4}-\d{2}-\d{2}$/.test(f.verificat || '')) return false;
  try {
    const u = new URL(f.url || '');
    return u.protocol === 'https:' && OFICIALS.some(d => u.hostname === d || u.hostname.endsWith('.' + d));
  } catch { return false; }
}
export const bancActiu = (banc: Fet[]) => banc.filter(f => teCita(f) && f.variants.length > 0);

/** Part de preguntes en què la correcta és l'única opció més llarga. L'atzar és 0,25. */
export function biaixLlarga(banc: Fet[]): number {
  const v = banc.flatMap(f => f.variants);
  return v.length ? v.filter(q => q.ok.length > Math.max(...q.no.map(o => o.length))).length / v.length : 0;
}

// ── Cua diària ─────────────────────────────────────────────────
function barreja<T>(xs: T[], rnd: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function temaCalent(s: MicroEstat, tema: string): boolean {
  const r = s.intents.filter(i => i.t === tema).slice(-MICRO.CALENT_FINESTRA);
  return r.length >= MICRO.CALENT_MOSTRES && r.filter(i => i.ok).length / r.length < MICRO.CALENT_ENCERT;
}
function casella(s: MicroEstat, f: Fet, tipus: Tipus, rnd: () => number): Casella {
  const vist = s.fets[f.id];
  const variant = vist ? (vist.variant + 1) % f.variants.length : Math.floor(rnd() * f.variants.length);
  return { fet: f.id, variant, ordre: barreja([0, 1, 2, 3], rnd), tipus, ms: 0, vista: false };
}
const pendents = (s: MicroEstat, banc: Fet[], ara: number) =>
  banc.filter(f => s.repassos[f.id] && s.repassos[f.id].toca <= ara).sort((a, b) => s.repassos[a.id].toca - s.repassos[b.id].toca);

export function construeixCua(s: MicroEstat, banc: Fet[], ara: number, rnd: () => number): Casella[] {
  const actiu = bancActiu(banc);
  const usats = new Set<string>();
  const agafa = (fs: Fet[], n: number) => { const r = fs.filter(f => !usats.has(f.id)).slice(0, Math.max(0, n)); r.forEach(f => usats.add(f.id)); return r; };
  const max = MICRO.OBJECTIU_DIA;
  const repas = agafa(pendents(s, actiu, ara), max).map(f => casella(s, f, 'repas', rnd));
  // Una fallada que encara no toca no s'avança: tornarà quan li pertoqui.
  const lliures = actiu.filter(f => !s.repassos[f.id]);
  const mesAntic = (a: Fet, b: Fet) => (s.fets[a.id]?.vist || 0) - (s.fets[b.id]?.vist || 0);
  const calents = agafa(barreja(lliures.filter(f => temaCalent(s, f.tema)), rnd).sort(mesAntic), Math.min(MICRO.MAX_CALENTES_DIA, max - repas.length)).map(f => casella(s, f, 'calent', rnd));
  let falten = max - repas.length - calents.length;
  const noves = agafa(barreja(lliures.filter(f => !s.fets[f.id]), rnd), falten).map(f => casella(s, f, 'nova', rnd));
  falten -= noves.length;
  const record = agafa([...lliures].sort(mesAntic), falten).map(f => casella(s, f, 'record', rnd));
  falten -= record.length;
  // Banc curt: només llavors s'avancen repassos pendents, sense valor doble.
  const avancats = agafa(actiu, falten).map(f => casella(s, f, 'record', rnd));
  return [...repas, ...barreja([...calents, ...noves, ...record, ...avancats], rnd)];
}

/** Si un repàs venç a mig matí, entra al lloc d'una pregunta que encara no s'ha vist. */
function entraRepassos(s: MicroEstat, banc: Fet[], ara: number, rnd: () => number) {
  const d = s.dia!;
  if (d.tancat) return;
  const dins = new Set(d.cua.map(c => c.fet));
  for (const f of pendents(s, bancActiu(banc), ara)) {
    if (dins.has(f.id)) continue;
    const i = d.cua.findIndex((c, k) => k >= d.fetes && !c.vista && !c.resposta && c.tipus !== 'repas');
    if (i < 0) return;
    d.cua[i] = casella(s, f, 'repas', rnd);
    dins.add(f.id);
  }
}

// ── Tancament de dies ──────────────────────────────────────────
function tancaDia(s: MicroEstat, clau: string, fetes: number, encerts: number, ms: number) {
  let estat: EstatDia; let amb: DiaPassat['amb'];
  const creditUsable = s.creditDia !== null && s.creditDia < clau;
  if (fetes >= MICRO.OBJECTIU_DIA) estat = 'fet';
  else if (fetes >= MICRO.MINIM_DIA) {
    estat = creditUsable ? 'fet' : 'minim';
    if (creditUsable) { amb = 'credit'; s.creditDia = null; }
  } else if (s.cadena === 0) estat = 'perdut'; // no hi ha cadena a protegir: no es gasta cap descans
  else {
    const ini = dilluns(clau);
    let usats = 0;
    for (let i = 0; i < 7; i++) if (s.dies[sumaDies(ini, i)]?.amb === 'setmanal') usats++;
    const setmanal = usats < MICRO.DESCANSOS_SETMANA && (s.opcions.descans === null || s.opcions.descans === diaSetmana(clau));
    const r = s.descansos.findIndex(x => x.clau < clau && clau <= x.caduca);
    if (setmanal) { estat = 'descans'; amb = 'setmanal'; }
    else if (r >= 0) { estat = 'descans'; amb = 'ratxa'; s.descansos.splice(r, 1); }
    else if (creditUsable) { estat = 'descans'; amb = 'credit'; s.creditDia = null; }
    else estat = 'perdut';
  }
  s.dies[clau] = { fetes, encerts, ms, estat, ...(amb ? { amb } : {}) };
  if (estat === 'perdut') s.cadena = 0;
  else if (estat !== 'descans') s.cadena++;
  s.millorCadena = Math.max(s.millorCadena, s.cadena);
  s.ultimTancat = clau;
}

/** Prepara el dia d'avui: tanca els anteriors, crea la cua o la deixa tal com estava. */
export function obre(s0: MicroEstat, banc: Fet[], ara: number, rnd: () => number = Math.random): MicroEstat {
  const s = structuredClone(s0);
  const avui = clauDia(ara);
  if (s.dia && avui <= s.dia.clau) { // mateix dia (o rellotge endarrerit): res no es perd
    entraRepassos(s, banc, ara, rnd);
    return s;
  }
  if (s.dia) {
    if (s.dia.correccio !== null) confirma(s); // la fallada contestada ahir també compta
    if (!s.dia.tancat) tancaDia(s, s.dia.clau, s.dia.fetes, s.dia.encerts, s.dia.actiuMs);
  }
  if (s.ultimTancat) for (let c = sumaDies(s.ultimTancat, 1); c < avui; c = sumaDies(c, 1)) tancaDia(s, c, 0, 0, 0);
  s.descansos = s.descansos.filter(d => d.caduca >= avui);
  s.dia = { clau: avui, cua: construeixCua(s, banc, ara, rnd), fetes: 0, encerts: 0, punts: 0, actiuMs: 0, correccio: null, tancat: false };
  return s;
}

// ── Jugar ──────────────────────────────────────────────────────
export const actual = (s: MicroEstat): number | null => {
  const d = s.dia;
  if (!d) return null;
  if (d.correccio !== null) return d.correccio;
  return d.tancat || d.fetes >= d.cua.length ? null : d.fetes;
};
export function marcaVista(s0: MicroEstat): MicroEstat {
  const i = actual(s0);
  if (i === null || s0.dia!.cua[i].vista) return s0;
  const s = structuredClone(s0); s.dia!.cua[i].vista = true; return s;
}
function sumaTemps(s: MicroEstat, ms: number) {
  const d = s.dia!, c = d.cua[d.fetes];
  if (!c || c.resposta || d.correccio !== null || d.tancat) return;
  const net = Math.max(0, Math.min(ms, MICRO.MAX_ACTIU_PREGUNTA_MS - c.ms));
  c.ms += net; d.actiuMs += net;
}
/** Suma una estona amb la pregunta a la vista. Mai no rep l'estona amb l'app tancada. */
export function tempsActiu(s0: MicroEstat, ms: number): MicroEstat { const s = structuredClone(s0); if (s.dia) sumaTemps(s, ms); return s; }

function confirma(s: MicroEstat) {
  const d = s.dia!, c = d.cua[d.correccio!];
  if (!c.resposta!.ok) compta(s, c);
  d.correccio = null;
}
function compta(s: MicroEstat, c: Casella): Esdeveniment[] {
  const d = s.dia!, ev: Esdeveniment[] = [];
  d.fetes++;
  const productiva = c.tipus === 'repas' || c.tipus === 'calent';
  d.punts += productiva && !c.resposta!.rapida ? MICRO.PUNTS_PRODUCTIVA : MICRO.PUNTS_NORMAL;
  if (d.fetes >= MICRO.OBJECTIU_DIA && !d.tancat) {
    d.tancat = true;
    const abans = setmana(s, d.clau).fets;
    tancaDia(s, d.clau, d.fetes, d.encerts, d.actiuMs);
    ev.push({ tipus: 'diaFet' });
    if (s.creditDia === null) { // amb un dia ja guardat, el sobrant no s'acumula
      s.credit += Math.max(0, d.punts - MICRO.OBJECTIU_DIA);
      if (s.credit >= MICRO.CREDIT_PER_DIA) { s.creditDia = d.clau; s.credit = 0; ev.push({ tipus: 'credit' }); }
    }
    if (abans < MICRO.PREMI_SETMANAL && setmana(s, d.clau).fets >= MICRO.PREMI_SETMANAL) ev.push({ tipus: 'premi' });
  }
  return ev;
}

const DIA_MS = 86_400_000;
/** opcio = posició que es veu a la pantalla (0..3). ms = estona activa des de l'últim apunt. */
export function respon(s0: MicroEstat, banc: Fet[], opcio: number, ms: number, ara: number): { s: MicroEstat; ev: Esdeveniment[] } {
  const i = actual(s0);
  if (i === null || s0.dia!.correccio !== null) return { s: s0, ev: [] };
  const s = structuredClone(s0), d = s.dia!, c = d.cua[i];
  const f = banc.find(x => x.id === c.fet)!;
  let ev: Esdeveniment[] = [];
  sumaTemps(s, ms);
  const ok = c.ordre[opcio] === 0;
  s.rapidesSeguides = c.ms < MICRO.RAPIDA_MS ? s.rapidesSeguides + 1 : 0;
  const rapida = s.rapidesSeguides >= MICRO.RAPIDES_SEGUIDES;
  c.resposta = { opcio, ok, rapida };
  d.correccio = i;

  // Ratxa d'encerts: independent del comptador del dia.
  if (ok) {
    d.encerts++;
    s.ratxa++;
    const esRecord = s.ratxa > s.record;
    if (esRecord) { s.record = s.ratxa; s.recordData = d.clau; }
    if ((MICRO.FITES as readonly number[]).includes(s.ratxa) || s.ratxa % MICRO.RATXA_DESCANS === 0) ev.push({ tipus: 'ratxa', n: s.ratxa, record: esRecord });
    if (s.ratxa % MICRO.RATXA_DESCANS === 0) {
      const caduca = sumaDies(d.clau, MICRO.CADUCITAT_DESCANS_DIES);
      s.descansos.push({ clau: d.clau, caduca });
      ev.push({ tipus: 'descans', caduca });
    }
  } else s.ratxa = 0;

  // Repàs espaiat: 1, 3 i 7 dies comptats des de la fallada.
  const dies = MICRO.REPAS_DIES;
  if (!ok) s.repassos[c.fet] = { des: ara, etapa: 0, toca: ara + dies[0] * DIA_MS };
  else if (c.tipus === 'repas' && s.repassos[c.fet] && !rapida) {
    const r = s.repassos[c.fet], e = r.etapa + 1;
    if (e >= dies.length) delete s.repassos[c.fet];
    else s.repassos[c.fet] = { des: r.des, etapa: e, toca: Math.max(r.des + dies[e] * DIA_MS, ara + DIA_MS) };
  }
  const abans = s.fets[c.fet];
  s.fets[c.fet] = { variant: c.variant, vist: ara, domini: rapida ? (ok && !!abans?.domini) : ok };
  if (!rapida) s.intents = [...s.intents, { t: f.tema, ok }].slice(-300);
  if (ok) ev = [...compta(s, c), ...ev]; // la fallada compta quan se n'ha llegit la correcció
  return { s, ev };
}

/** «Una més» o «Surt» des de la correcció. */
export function segueix(s0: MicroEstat, banc: Fet[], ara: number, rnd: () => number = Math.random): { s: MicroEstat; ev: Esdeveniment[] } {
  if (!s0.dia || s0.dia.correccio === null) return { s: s0, ev: [] };
  const s = structuredClone(s0), d = s.dia!, c = d.cua[d.correccio!];
  const ev = c.resposta!.ok ? [] : compta(s, c);
  d.correccio = null;
  entraRepassos(s, banc, ara, rnd);
  return { s, ev };
}
/** En reobrir l'app: un encert ja està comptat, passa a la següent; una fallada torna a ensenyar la correcció. */
export function reprens(s0: MicroEstat): MicroEstat {
  const d = s0.dia;
  if (!d || d.correccio === null || !d.cua[d.correccio].resposta!.ok) return s0;
  const s = structuredClone(s0); s.dia!.correccio = null; return s;
}

// ── Lectures ───────────────────────────────────────────────────
export function setmana(s: MicroEstat, clau: string) {
  const ini = dilluns(clau);
  const dies = Array.from({ length: 7 }, (_, i) => { const c = sumaDies(ini, i); return { clau: c, estat: s.dies[c]?.estat ?? null, avui: c === clau }; });
  const fets = dies.filter(d => d.estat === 'fet').length;
  return { dies, fets, premi: fets >= MICRO.PREMI_SETMANAL };
}
/** Cadena que es veu: la tancada més avui, si avui ja arriba al mínim. */
export const cadenaVisible = (s: MicroEstat) => s.cadena + (s.dia && !s.dia.tancat && s.dia.fetes >= MICRO.MINIM_DIA ? 1 : 0);

export function progresTemes(s: MicroEstat, banc: Fet[]) {
  const r: Record<string, { total: number; domini: number; calent: boolean }> = {};
  for (const f of bancActiu(banc)) {
    const t = (r[f.tema] ??= { total: 0, domini: 0, calent: temaCalent(s, f.tema) });
    t.total++; if (s.fets[f.id]?.domini) t.domini++;
  }
  return r;
}
/** Nota sobre 10 amb els últims intents vàlids; null si encara no hi ha prou mostra. */
export function notaEstimada(s: MicroEstat): { nota: number | null; mostres: number } {
  const u = s.intents.slice(-MICRO.NOTA_FINESTRA), n = u.length;
  if (n < MICRO.NOTA_MOSTRES) return { nota: null, mostres: n };
  const ok = u.filter(i => i.ok).length;
  return { nota: Math.max(0, Math.round(100 * (ok - (n - ok) * MICRO.NOTA_PENALITZACIO) / n) / 10), mostres: n };
}
export const seguentFita = (n: number) => MICRO.FITES.find(f => f > n) ?? null;

// ── Temes llegits i auditoria ──────────────────────────────────
export function obreTema(s0: MicroEstat, tema: string, auditoria: boolean, ara: number): MicroEstat {
  if (auditoria || s0.llegits[tema]) return s0;
  return { ...s0, llegits: { ...s0.llegits, [tema]: clauDia(ara) } };
}
export function desmarcaTema(s0: MicroEstat, tema: string): MicroEstat {
  const llegits = { ...s0.llegits }; delete llegits[tema]; return { ...s0, llegits };
}
