import { MicroEstat, nouEstat } from './engine';
import { auditoriaActiva } from './audit';

/** Clau pròpia: no comparteix res amb XP, mèrits, ratxa ni progrés dels altres modes. */
export const clauMicro = (uid: string) => `agent_medina_micro_v1_${uid}`;

export function carrega(uid: string): MicroEstat {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(clauMicro(uid));
    if (!raw) return nouEstat();
    const s = JSON.parse(raw);
    if (s?.v !== 1 || typeof s.dies !== 'object') throw new Error('format');
    return { ...nouEstat(), ...s };
  } catch {
    if (raw) try { localStorage.setItem(clauMicro(uid) + '_malmes', raw); } catch { /* res */ }
    return nouEstat();
  }
}
/** true si ha quedat desat. En auditoria no escriu mai. */
export function desa(uid: string, s: MicroEstat): boolean {
  if (auditoriaActiva()) return true;
  try { localStorage.setItem(clauMicro(uid), JSON.stringify(s)); return true; } catch { return false; }
}
