import { Hono } from 'hono';
import { cors } from 'hono/cors';
import {
  ProductDTOSchema,
  AgreementDTOSchema,
  EventDTOSchema,
  MetricsOverviewDTOSchema,
  VoteDTOSchema,
  VoteTallyDTOSchema,
  ProfileDTOSchema,
  type EventDTO,
} from '@sassol/shared';
import { db } from './db/memory.js';
import { ingestReplay } from './ingest/replay.js';

export function createApp() {
  const app = new Hono();

  app.use('*', cors());

  app.get('/health', (c) => {
    return c.json({ status: 'ok', service: 'sassol-api', version: '0.1.0' });
  });

  app.get('/v1/products', (c) => {
    const products = db.getProducts();
    return c.json(products);
  });

  app.get('/v1/products/:id', (c) => {
    const id = c.req.param('id');
    const product = db.getProduct(id);
    if (!product) {
      return c.json({ code: 'NOT_FOUND', message: `Product ${id} not found` }, 404);
    }
    return c.json(product);
  });

  app.get('/v1/agreements', (c) => {
    const subscriber = c.req.query('subscriber');
    const productId = c.req.query('productId');
    const agreements = db.getAgreements(subscriber, productId);
    return c.json(agreements);
  });

  app.get('/v1/events', (c) => {
    const events = db.getEvents();
    return c.json(events);
  });

  app.get('/v1/metrics/overview', (c) => {
    const metrics = db.getMetricsOverview();
    return c.json(metrics);
  });

  app.get('/v1/votes/tally', (c) => {
    const round = c.req.query('round');
    const tally = db.getVoteTally(round);
    return c.json(tally);
  });

  app.post('/v1/votes', async (c) => {
    try {
      const body = await c.req.json();
      const wallet = String(body.wallet ?? '');
      if (!wallet) {
        return c.json({ code: 'INVALID_WALLET', message: 'Wallet address required' }, 400);
      }
      const vote = VoteDTOSchema.parse(body.vote ?? body);
      const res = db.recordVote(wallet, vote);
      if (!res.ok) {
        return c.json({ code: 'VOTE_REJECTED', message: res.error }, 400);
      }
      return c.json({ ok: true, round: vote.round });
    } catch (err) {
      return c.json(
        { code: 'VALIDATION_ERROR', message: err instanceof Error ? err.message : String(err) },
        400
      );
    }
  });

  app.post('/v1/profile', async (c) => {
    try {
      const body = await c.req.json();
      const profile = ProfileDTOSchema.parse(body);
      db.setProfile(profile);
      return c.json({ ok: true, profile });
    } catch (err) {
      return c.json(
        { code: 'VALIDATION_ERROR', message: err instanceof Error ? err.message : String(err) },
        400
      );
    }
  });

  app.post('/v1/ingest/helius', async (c) => {
    try {
      const body = await c.req.json();
      const events: EventDTO[] = Array.isArray(body)
        ? body.map((e) => EventDTOSchema.parse(e))
        : [EventDTOSchema.parse(body)];

      const summary = ingestReplay(events);
      return c.json({ ok: true, ...summary });
    } catch (err) {
      return c.json(
        { code: 'INGEST_ERROR', message: err instanceof Error ? err.message : String(err) },
        400
      );
    }
  });

  return app;
}

export const app = createApp();
