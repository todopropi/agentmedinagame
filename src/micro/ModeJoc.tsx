import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BANC, TEMES } from './bank';
import { MICRO } from './config';
import { carrega, desa } from './store';
import { auditoriaActiva, entraAuditoria } from './audit';
import * as M from './engine';
import './joc.css';

const LLETRES = ['A', 'B', 'C', 'D'];
const DIES = ['dl', 'dt', 'dc', 'dj', 'dv', 'ds', 'dg'];
const DIES_LLARGS = ['Dilluns', 'Dimarts', 'Dimecres', 'Dijous', 'Divendres', 'Dissabte', 'Diumenge'];
const curta = (clau: string) => clau.split('-').slice(1).reverse().join('/');
/** Més d'un minut fora ja és una altra obertura: el bloc «una més» torna a zero. */
const ALTRA_OBERTURA_MS = 60_000;

type Vista = 'inici' | 'joc' | 'progres' | { tema: string };

export function ModeJoc({ uid, onAltres }: { uid: string; onAltres: () => void }) {
  const [s, setS] = useState<M.MicroEstat>(() => M.obre(M.reprens(carrega(uid)), BANC, Date.now()));
  const ref = useRef(s);
  const [vista, setVista] = useState<Vista>('inici');
  const [bloc, setBloc] = useState(0);
  const [ev, setEv] = useState<M.Esdeveniment[]>([]);
  const [desat, setDesat] = useState(true);
  const inici = useRef<number | null>(null); // quan s'ha començat a mirar la pregunta
  const contestat = useRef(0);
  const jugant = vista === 'joc';

  const aplica = useCallback((n: M.MicroEstat) => {
    ref.current = n; setS(n); setDesat(desa(uid, n));
  }, [uid]);

  useEffect(() => { setDesat(desa(uid, ref.current)); }, [uid]);

  // ── Temps actiu: només amb la pregunta a la vista ──
  const talla = () => { const ms = inici.current === null ? 0 : performance.now() - inici.current; inici.current = null; return ms; };
  const casellaOberta = s.dia && s.dia.correccio === null ? M.actual(s) : null;
  useEffect(() => {
    if (!jugant || casellaOberta === null) return;
    aplica(M.marcaVista(ref.current));
    if (document.visibilityState === 'visible') inici.current = performance.now();
    return () => { const ms = talla(); if (ms > 0) aplica(M.tempsActiu(ref.current, ms)); };
  }, [jugant, casellaOberta, aplica]);

  useEffect(() => {
    let fora = 0;
    const amaga = () => { fora = Date.now(); const ms = talla(); if (ms > 0) aplica(M.tempsActiu(ref.current, ms)); };
    const torna = () => {
      if (document.visibilityState !== 'visible') return amaga();
      if (fora && Date.now() - fora > ALTRA_OBERTURA_MS) setBloc(0);
      const abans = ref.current.dia?.clau;
      aplica(M.obre(ref.current, BANC, Date.now()));
      if (abans !== ref.current.dia?.clau) { setVista('inici'); setBloc(0); setEv([]); }
      else if (vista === 'joc' && ref.current.dia?.correccio === null && M.actual(ref.current) !== null) inici.current = performance.now();
    };
    const enrere = () => { setVista('inici'); setBloc(0); setEv([]); };
    document.addEventListener('visibilitychange', torna);
    window.addEventListener('pagehide', amaga);
    window.addEventListener('popstate', enrere);
    return () => {
      document.removeEventListener('visibilitychange', torna);
      window.removeEventListener('pagehide', amaga);
      window.removeEventListener('popstate', enrere);
    };
  }, [aplica, vista]);

  // ── Tema clar, fosc o automàtic ──
  const [sistemaFosc, setSistemaFosc] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)');
    const f = () => setSistemaFosc(m.matches);
    m.addEventListener('change', f); return () => m.removeEventListener('change', f);
  }, []);
  const fosc = s.opcions.tema === 'fosc' || (s.opcions.tema === 'auto' && sistemaFosc);
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]'), abans = meta?.getAttribute('content');
    meta?.setAttribute('content', fosc ? '#0a111e' : '#e8ede7');
    return () => { if (abans) meta?.setAttribute('content', abans); };
  }, [fosc]);

  // ── Accions ──
  const ves = (v: Vista) => {
    if (v !== 'inici' && vista === 'inici') history.pushState({ joc: true }, ''); // el botó «enrere» d'Android torna a l'inici
    setVista(v);
  };
  const juga = () => { aplica(M.obre(ref.current, BANC, Date.now())); setEv([]); ves('joc'); };
  const respon = (i: number) => {
    const ms = talla();
    const r = M.respon(ref.current, BANC, i, ms, Date.now());
    if (r.s === ref.current) return;
    contestat.current = performance.now();
    aplica(r.s); setEv(r.ev); setBloc(b => b + 1);
  };
  const confirma = (surt: boolean) => {
    if (performance.now() - contestat.current < 250) return; // doble toc involuntari
    const r = M.segueix(ref.current, BANC, Date.now());
    aplica(r.s); setEv(r.ev);
    if (surt || r.s.dia!.tancat) { setVista('inici'); setBloc(0); }
  };
  const surt = () => (ref.current.dia?.correccio !== null ? confirma(true) : (setVista('inici'), setBloc(0)));

  const d = s.dia!;
  return (
    <div className="joc" data-tema={fosc ? 'fosc' : 'clar'} lang="ca">
      {!desat && <p className="avis" role="alert">El mòbil no deixa desar el progrés. Allibera espai o surt del mode privat abans de continuar.</p>}
      {vista === 'inici' && <Inici s={s} onJuga={juga} onProgres={() => ves('progres')} onAltres={onAltres} />}
      {vista === 'joc' && M.actual(s) !== null && <Pregunta s={s} bloc={bloc} ev={ev} onRespon={respon} onSegueix={() => confirma(false)} onSurt={surt} />}
      {vista === 'joc' && M.actual(s) === null && <Inici s={s} onJuga={juga} onProgres={() => ves('progres')} onAltres={onAltres} />}
      {vista === 'progres' && <Progres s={s} aplica={aplica} onTorna={() => setVista('inici')} onTema={t => { aplica(M.obreTema(ref.current, t, auditoriaActiva(), Date.now())); setVista({ tema: t }); }} />}
      {typeof vista === 'object' && <Tema s={s} tema={vista.tema} onTorna={() => setVista('progres')} onDesmarca={() => aplica(M.desmarcaTema(ref.current, vista.tema))} />}
      <span hidden data-prova={`${d.clau}|${d.fetes}|${d.actiuMs}`} />
    </div>
  );
}

/** Tres grups de cinc palets: el primer és el mínim del dia, els tres fan el dia. */
function Palets({ n }: { n: number }) {
  const x = [8, 24, 41, 57];
  return (
    <div className="palets" role="img" aria-label={`${n} de ${MICRO.OBJECTIU_DIA} preguntes fetes avui`}>
      {[0, 1, 2].map(g => (
        <svg key={g} viewBox="0 0 68 60">
          {x.map((px, i) => <path key={i} className={n > g * 5 + i ? 'fet' : ''} d={`M${px} 5 q${i % 2 ? 3 : -2} 25 ${i % 2 ? -1 : 1} 50`} />)}
          <path className={n > g * 5 + 4 ? 'fet' : ''} d="M1 45 Q32 32 66 14" />
        </svg>
      ))}
    </div>
  );
}

function Inici({ s, onJuga, onProgres, onAltres }: { s: M.MicroEstat; onJuga: () => void; onProgres: () => void; onAltres: () => void }) {
  const d = s.dia!, set = M.setmana(s, d.clau), cadena = M.cadenaVisible(s);
  const falten = MICRO.PREMI_SETMANAL - set.fets;
  const data = new Date(d.clau + 'T12:00').toLocaleDateString('ca-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const creditLlest = s.creditDia !== null && s.creditDia < d.clau;
  const avuiDescans = s.opcions.descans !== null && s.opcions.descans === M.diaSetmana(d.clau);
  const minuts = Math.round(d.actiuMs / 60000);
  const titol = d.tancat ? 'Demà, més.' : d.fetes === 0 ? 'Avui, quan puguis.'
    : d.fetes < MICRO.MINIM_DIA ? `${MICRO.MINIM_DIA - d.fetes} més i la cadena queda salvada.`
    : 'La cadena d’avui ja està salvada.';
  return (
    <div className="inici">
      <div className="cos"><div className="col">
        <div className="data" style={{ paddingInline: 0 }}><img src="/meed-logo.png" alt="" width={29} height={36} /><span>{data.charAt(0).toUpperCase() + data.slice(1)}</span></div>
        <Palets n={d.fetes} />
        {d.tancat && <div className="segell" role="status">DIA FET</div>}
        <h1 style={{ marginTop: d.tancat ? 18 : 8 }}>{titol}</h1>
        <div className="dades">
          <span><span className="num">{cadena}</span> <span className="petit">{cadena === 1 ? 'dia de cadena' : 'dies de cadena'}</span></span>
          <span><span className="num">{s.ratxa}</span> <span className="petit">{s.ratxa === 1 ? 'encert seguit' : 'encerts seguits'}</span></span>
          <span><span className="num">{s.record}</span> <span className="petit">rècord</span></span>
          {minuts > 0 && <span><span className="num">{minuts}</span> <span className="petit">min actius avui</span></span>}
        </div>
        <div className="set" aria-label="Dies d'aquesta setmana">
          {set.dies.map((x, i) => (
            <div key={x.clau} className={`${x.avui ? 'avui ' : ''}${x.estat === 'fet' ? 'fet' : ''}`}>
              {DIES[i]}<i aria-label={x.estat ? { fet: 'fet', minim: 'mínim', descans: 'descans', perdut: 'no fet' }[x.estat] : 'pendent'}>{x.estat ? { fet: '✓', minim: '5', descans: 'D', perdut: '–' }[x.estat] : ''}</i>
            </div>
          ))}
        </div>
        <p className="petit">{set.premi ? 'Tarda lliure guanyada aquesta setmana.' : `Tarda lliure: ${falten === 1 ? 'falta 1 dia fet' : `falten ${falten} dies fets`} aquesta setmana.`}</p>
        <div className="notes">
          {avuiDescans && !d.tancat && <p>Avui tens descans programat. Si en fas alguna, també suma.</p>}
          {s.descansos.map((r, i) => <p key={i}>Dia de descans guardat: s'aplica sol fins al {curta(r.caduca)}.</p>)}
          {creditLlest && !d.tancat && <p>Tens un dia de crèdit: avui, amb 5 ja comptaria com a dia fet.</p>}
        </div>
      </div></div>
      <div className="peu"><div className="col">
        {!d.tancat && (
          <button type="button" className="gran" onClick={onJuga}>
            <span>{d.fetes === 0 && !d.cua[0]?.vista ? `Comença — ${MICRO.OBJECTIU_DIA} preguntes a estones` : `Continua — pregunta ${Math.min(d.fetes + 1, d.cua.length)} de ${MICRO.OBJECTIU_DIA}`}</span>
          </button>
        )}
        <div className="enllacos">
          <button type="button" className="txt" onClick={onProgres}>Progrés i opcions</button>
          <button type="button" className="txt" onClick={onAltres}>Altres modes</button>
        </div>
      </div></div>
    </div>
  );
}

function missatge(s: M.MicroEstat, bloc: number, ev: M.Esdeveniment[]): string | null {
  const d = s.dia!, c = d.cua[d.correccio!];
  const fetes = d.fetes + (c.resposta!.ok ? 0 : 1); // la fallada es compta en seguir
  const descans = ev.find(e => e.tipus === 'descans');
  if (descans && descans.tipus === 'descans') return `15 encerts seguits: 1 dia de descans fins al ${curta(descans.caduca)}`;
  if (fetes >= MICRO.OBJECTIU_DIA) return 'Quinze de quinze. Dia fet.';
  if ((MICRO.FITES as readonly number[]).includes(bloc)) {
    const seg = M.seguentFita(bloc), queden = MICRO.OBJECTIU_DIA - fetes;
    return !seg || seg - bloc >= queden ? `${bloc} seguides. ${queden === 1 ? 'En queda 1' : `En queden ${queden}`} per tancar el dia.` : `${bloc} seguides. Una més fins a ${seg}?`;
  }
  const r = ev.find(e => e.tipus === 'ratxa');
  if (r && r.tipus === 'ratxa') return `${r.n} encerts seguits${r.record ? ', rècord nou' : ''}`;
  return null;
}

function Pregunta({ s, bloc, ev, onRespon, onSegueix, onSurt }: {
  s: M.MicroEstat; bloc: number; ev: M.Esdeveniment[]; onRespon: (i: number) => void; onSegueix: () => void; onSurt: () => void;
}) {
  const d = s.dia!, i = M.actual(s)!, c = d.cua[i], r = c.resposta;
  const f = BANC.find(x => x.id === c.fet)!, q = f.variants[c.variant];
  const text = (k: number) => (c.ordre[k] === 0 ? q.ok : q.no[c.ordre[k] - 1]);
  const darrera = i + 1 >= MICRO.OBJECTIU_DIA;
  const msg = r ? missatge(s, bloc, ev) : null;
  const cos = useRef<HTMLDivElement>(null), titol = useRef<HTMLHeadingElement>(null), boto = useRef<HTMLButtonElement>(null);
  useEffect(() => { cos.current?.scrollTo(0, 0); (r ? boto.current : titol.current)?.focus({ preventScroll: true }); }, [i, !!r]);
  return (
    <>
      <header className="cap"><div className="col">
        <div className="fila">
          <button type="button" className="surt" onClick={onSurt}>Surt</button>
          <span className="num">{i + 1} de {MICRO.OBJECTIU_DIA}</span>
          <span className="petit">ratxa {s.ratxa} · rècord {s.record}</span>
        </div>
        <div className="barra"><i style={{ transform: `scaleX(${(i + (r ? 1 : 0)) / MICRO.OBJECTIU_DIA})` }} /></div>
      </div></header>
      <div className="cos" ref={cos}><div className="col">
        <div className="full">
          <p className="on">{c.tipus === 'repas' ? 'Torna d’una fallada · val doble' : c.tipus === 'calent' ? 'Tema calent · val doble' : TEMES[f.tema].nom}</p>
          <h1 ref={titol} tabIndex={-1} style={{ outline: 'none' }}>{q.p}</h1>
        </div>
        <div className="opcions">
          {[0, 1, 2, 3].map(k => {
            const correcta = c.ordre[k] === 0;
            if (!r) return <button key={k} type="button" className="op" onClick={() => onRespon(k)}><b>{LLETRES[k]}</b><span>{text(k)}</span></button>;
            if (!correcta && r.opcio !== k) return null;
            return (
              <div key={k} className={`op ${correcta ? 'be' : 'mal'}`}><b>{LLETRES[k]}</b>
                <span><small>{correcta ? (r.ok ? 'Encert' : 'La correcta') : 'Fallada: has triat'}</small>{text(k)}</span>
              </div>
            );
          })}
        </div>
        {r && (
          <div className="trampa" aria-live="polite">
            <p>{f.trampa}</p>
            {r.rapida && <p className="petit">Massa ràpides seguides: aquesta no compta per al domini del tema.</p>}
            <a href={f.url} target="_blank" rel="noreferrer">{f.norma}, {f.article} · BOE</a>
            {msg && <p className="fita">{msg}</p>}
          </div>
        )}
      </div></div>
      {r && <div className="peu"><div className="col"><button ref={boto} type="button" className="gran" onClick={onSegueix}>{darrera ? 'Tanca el dia' : 'Una més'}</button></div></div>}
    </>
  );
}

function Capcalera({ titol, onTorna }: { titol: string; onTorna: () => void }) {
  return <header className="cap"><div className="col"><div className="fila"><button type="button" className="surt" onClick={onTorna}>Torna</button><span className="num">{titol}</span><span style={{ minWidth: 64 }} /></div><div className="barra" /></div></header>;
}

function Progres({ s, aplica, onTorna, onTema }: { s: M.MicroEstat; aplica: (n: M.MicroEstat) => void; onTorna: () => void; onTema: (t: string) => void }) {
  const [error, setError] = useState(false);
  const temes = M.progresTemes(s, BANC), nota = M.notaEstimada(s), actiu = useMemo(() => M.bancActiu(BANC), []);
  const opcio = (o: Partial<M.MicroEstat['opcions']>) => aplica({ ...s, opcions: { ...s.opcions, ...o } });
  return (
    <>
      <Capcalera titol="Progrés i opcions" onTorna={onTorna} />
      <div className="cos"><div className="col" style={{ display: 'block' }}>
        <section className="bloc">
          <h2>Nota estimada</h2>
          {nota.nota === null
            ? <p>Encara no: falten {MICRO.NOTA_MOSTRES - nota.mostres} respostes pensades.</p>
            : <p><span className="num" style={{ fontSize: 34, fontWeight: 700 }}>{nota.nota.toLocaleString('ca-ES')}</span> punts sobre 10</p>}
          <p className="petit">Surt de les últimes {MICRO.NOTA_FINESTRA} respostes d'aquest mode, sense restar errors. Només cobreix els {Object.keys(temes).length} temes d'aquí, no tot el temari.</p>
        </section>
        <section className="bloc">
          <h2>Per tema</h2>
          {Object.entries(temes).map(([t, x]) => (
            <button key={t} type="button" className="temaf" onClick={() => onTema(t)}>
              <span className="l"><span>{TEMES[t].nom}</span><span className="num">{x.domini}/{x.total}</span></span>
              <span className="petit">{[x.calent && 'Tema calent', s.llegits[t] ? `Llegit el ${curta(s.llegits[t])}` : 'Sense llegir'].filter(Boolean).join(' · ')}</span>
            </button>
          ))}
        </section>
        <section className="bloc">
          <h2>Crèdit</h2>
          <p>{s.creditDia ? 'Tens 1 dia guardat, que és el màxim. S’aplica sol el dia que en facis menys de 15.' : `${s.credit} de ${MICRO.CREDIT_PER_DIA} punts per guanyar un dia.`}</p>
          <p className="petit">Les fallades que tornen i els temes calents valen {MICRO.PUNTS_PRODUCTIVA} punts; la resta, {MICRO.PUNTS_NORMAL}. El que passa de {MICRO.OBJECTIU_DIA} en un dia fet s'acumula.</p>
        </section>
        <section className="bloc">
          <h2>Descans setmanal</h2>
          <select aria-label="Dia de descans setmanal" value={s.opcions.descans ?? ''} onChange={e => opcio({ descans: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">Automàtic: el primer dia que no arribi al mínim</option>
            {DIES_LLARGS.map((n, i) => <option key={n} value={i}>{n}</option>)}
          </select>
        </section>
        <section className="bloc">
          <h2>Aspecte</h2>
          <div className="tria" role="group" aria-label="Aspecte">
            {([['auto', 'Automàtic'], ['clar', 'Clar'], ['fosc', 'Fosc']] as const).map(([k, n]) => (
              <button key={k} type="button" aria-pressed={s.opcions.tema === k} onClick={() => opcio({ tema: k })}>{n}</button>
            ))}
          </div>
        </section>
        <section className="bloc">
          <h2>Auditoria</h2>
          <p style={{ marginBottom: 10 }}>Per revisar l'app sense tocar el progrés d'estudi. En acabar, tot torna a com estava.</p>
          {auditoriaActiva() ? <p className="petit">Activa. L'acabes des de la franja de dalt.</p>
            : <button type="button" className="sec" onClick={() => (entraAuditoria() ? location.reload() : setError(true))}>Entra en mode auditoria</button>}
          {error && <p className="avis" role="alert">No hi ha prou espai per guardar la còpia, i sense còpia no s'hi entra.</p>}
        </section>
        <section className="bloc petit">
          <p>{actiu.length} fets i {actiu.reduce((n, f) => n + f.variants.length, 0)} preguntes, tots amb article comprovat al BOE el 22/12/2026. La correcta és la més llarga en el {Math.round(M.biaixLlarga(actiu) * 100)} % (a l'atzar seria el 25 %).</p>
          <p style={{ marginTop: 8 }}>{MICRO.VERSIO}</p>
        </section>
      </div></div>
    </>
  );
}

function Tema({ s, tema, onTorna, onDesmarca }: { s: M.MicroEstat; tema: string; onTorna: () => void; onDesmarca: () => void }) {
  const fets = M.bancActiu(BANC).filter(f => f.tema === tema);
  return (
    <>
      <Capcalera titol="Tema" onTorna={onTorna} />
      <div className="cos"><div className="col" style={{ display: 'block' }}>
        <section className="bloc">
          <h1 style={{ fontSize: 24, lineHeight: 1.2 }}>{TEMES[tema].nom}</h1>
          <p className="petit" style={{ margin: '6px 0 10px' }}>{TEMES[tema].apartats}</p>
          {s.llegits[tema]
            ? <button type="button" className="sec" onClick={onDesmarca}>Desmarca com a llegit</button>
            : <p className="petit">{auditoriaActiva() ? 'Auditoria: obrir-lo no el marca com a llegit.' : 'Sense marcar com a llegit.'}</p>}
        </section>
        {fets.map(f => (
          <section key={f.id} className="bloc">
            <h2>{f.norma}, {f.article}</h2>
            <p>{f.trampa}</p>
            <p className="petit" lang="es" style={{ margin: '6px 0' }}>«{f.cita}»</p>
            <a className="petit" href={f.url} target="_blank" rel="noreferrer">Text vigent al BOE</a>
          </section>
        ))}
      </div></div>
    </>
  );
}
