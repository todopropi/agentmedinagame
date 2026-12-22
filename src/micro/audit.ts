/**
 * Mode auditoria: només lectura del progrés d'estudi.
 * En entrar es fa una còpia de les claus locals; mentre dura, les escriptures de progrés
 * al núvol no surten; en acabar es restaura la còpia i es recarrega l'app.
 */
const ACTIU = 'medina_auditoria_activa';
const COPIA = 'medina_auditoria_copia';
const PREFIX = 'agent_medina';
const FORA = /(pl_questions_cache|pl_municipis_cache|pl_temes_cache|leaderboard_cache)$/; // memòries cau que es tornen a baixar soles

export function auditoriaActiva(): boolean {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(ACTIU) === '1'; } catch { return false; }
}
const claus = () => Object.keys(localStorage).filter(k => k.startsWith(PREFIX) && !FORA.test(k));

export function entraAuditoria(): boolean {
  if (auditoriaActiva()) return true;
  try {
    localStorage.setItem(COPIA, JSON.stringify(Object.fromEntries(claus().map(k => [k, localStorage.getItem(k)]))));
    localStorage.setItem(ACTIU, '1');
    return true;
  } catch { // sense espai per a la còpia no s'hi entra: val més això que tocar el progrés
    try { localStorage.removeItem(COPIA); localStorage.removeItem(ACTIU); } catch { /* res */ }
    return false;
  }
}
export function surtAuditoria() {
  const copia: Record<string, string> = JSON.parse(localStorage.getItem(COPIA) || '{}');
  if (Object.keys(copia).length) {
    claus().filter(k => !(k in copia)).forEach(k => localStorage.removeItem(k));
    Object.entries(copia).forEach(([k, v]) => localStorage.setItem(k, v));
  }
  localStorage.removeItem(COPIA);
  localStorage.removeItem(ACTIU);
}
