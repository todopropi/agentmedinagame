import React from 'react';
import { auditoriaActiva, surtAuditoria } from './audit';

/** Franja fixa a tots els modes mentre dura l'auditoria. */
export function FranjaAuditoria() {
  const activa = auditoriaActiva();
  React.useEffect(() => { document.documentElement.style.setProperty('--franja', activa ? '48px' : '0px'); }, [activa]);
  if (!activa) return null;
  return (
    <div role="status" style={{ height: 48, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '0 16px', background: '#34469b', color: '#fff', font: "600 15px 'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <span>Auditoria: res no es desa</span>
      <button type="button" onClick={() => { surtAuditoria(); location.reload(); }} style={{ minHeight: 48, background: 'none', border: 0, color: '#fff', font: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}>Acaba</button>
    </div>
  );
}
