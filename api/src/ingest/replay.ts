import type { EventDTO } from '@sassol/shared';
import { db } from '../db/memory.js';

export function ingestReplay(events: EventDTO[]): {
  total: number;
  ingested: number;
  duplicates: number;
} {
  let ingested = 0;
  let duplicates = 0;

  for (const ev of events) {
    const res = db.ingestEvent(ev);
    if (res.ingested) ingested++;
    if (res.duplicate) duplicates++;
  }

  return {
    total: events.length,
    ingested,
    duplicates,
  };
}
