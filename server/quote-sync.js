/**
 * Le quotazioni di fondi e titoli si aggiornano da sole.
 *
 * Nessun timer: a ogni richiesta, se l'app e' aperta e l'ultimo giro ha piu'
 * di `OGNI` millisecondi, ne parte uno in sottofondo. Il primo scatta quindi
 * subito dopo lo sblocco, i successivi finche' l'app resta aperta. La
 * richiesta che lo fa partire non lo aspetta.
 *
 * Esce solo un ISIN o un simbolo di borsa per fondo e per strumento, e solo
 * per quelli non archiviati. Senza rete ogni voce fallisce per conto suo e si
 * riprova al giro dopo; quello che c'e' non si tocca (`INSERT OR IGNORE`).
 */

import { currentUserId } from './db.js';
import { stato } from './lock.js';
import { downloadAllInstrumentPrices } from './routes/securities.js';
import { downloadAllFundNavs } from './routes/pac.js';

export const OGNI = 6 * 3600 * 1000;

let ultimo = 0;
let inCorso = null;

/** Fa partire un giro se e' ora. Non lancia mai e non aspetta. */
export function syncIfDue(now = Date.now()) {
  // I test end-to-end non devono dipendere da Yahoo.
  if (process.env.MY_EXPENSE_NO_QUOTE_SYNC === '1') return null;
  if (inCorso || now - ultimo < OGNI) return null;
  try {
    if (stato() !== 'aperto') return null;
  } catch {
    return null;
  }
  ultimo = now;
  inCorso = syncAll().catch((err) => console.warn('[quotazioni]', err.message)).finally(() => { inCorso = null; });
  return inCorso;
}

async function syncAll() {
  const userId = currentUserId();
  const results = [...await downloadAllFundNavs(userId), ...await downloadAllInstrumentPrices(userId)];
  for (const r of results) {
    if (r.error) console.warn(`[quotazioni] ${r.name}: ${r.error}`);
  }
  return results;
}
