/** Regles del mode joc. Tot el que es pot ajustar és aquí i enlloc més. */
export const MICRO = {
  VERSIO: 'Microsessions 1.0 · 22/12/2026',
  /** Preguntes que tanquen el dia. */
  OBJECTIU_DIA: 15,
  /** Dia impossible: mínim que manté la cadena, sense deute. */
  MINIM_DIA: 5,
  /** Fites del bloc «una més» i de la ratxa d'encerts. */
  FITES: [3, 5, 7, 10, 15],
  /** Encerts seguits que donen un dia de descans complet. */
  RATXA_DESCANS: 15,
  /** Dies per gastar aquest descans. */
  CADUCITAT_DESCANS_DIES: 7,
  /** Punts d'una pregunta normal i d'una de productiva (tema calent, fallada que torna, variant). */
  PUNTS_NORMAL: 1,
  PUNTS_PRODUCTIVA: 2,
  /** LLINDAR DE CRÈDIT: punts sobrants (per sobre de 15 en un dia fet) que valen 1 dia lleuger o de descans. */
  CREDIT_PER_DIA: 10,
  /** Dies de crèdit que es poden tenir guardats alhora. */
  CREDIT_MAX_DIES: 1,
  /** Dies fets en una setmana (dl-dg) que donen el premi. */
  PREMI_SETMANAL: 5,
  /** Descansos programats per setmana. */
  DESCANSOS_SETMANA: 1,
  /** Una fallada torna com a variant als dies... comptats des de la fallada. */
  REPAS_DIES: [1, 3, 7],
  /** Resposta «ràpida» i quantes de seguides fan que deixin de comptar per al domini. */
  RAPIDA_MS: 3000,
  RAPIDES_SEGUIDES: 2,
  /** Temps actiu màxim per pregunta: si el mòbil queda obert, no suma més. */
  MAX_ACTIU_PREGUNTA_MS: 120_000,
  /** Tema calent: últimes respostes que es miren, mínim de mostres i encert per sota del qual crema. */
  CALENT_FINESTRA: 10,
  CALENT_MOSTRES: 3,
  CALENT_ENCERT: 0.7,
  MAX_CALENTES_DIA: 6,
  /** Nota estimada: intents que es miren, mínim per mostrar-la i penalització per error. */
  NOTA_FINESTRA: 60,
  NOTA_MOSTRES: 15,
  NOTA_PENALITZACIO: 0,
} as const;
