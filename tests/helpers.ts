import 'reflect-metadata';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Pool } from 'pg';
import { deliver, paymentSucceeded, sendOnce, type DeliveryReport, type MockPayEvent, type PaymentInput } from '../mockpay/provider';
import { AppModule } from '../src/app.module';
import { DATABASE_POOL } from '../src/database/database.constants';
import { setupDatabase } from '../src/database/setup';

export const TEST_SECRET = 'whsec_test_only';

export type RunningApi = {
  baseUrl: string;
  webhookUrl: string;
  pool: Pool;
  close: () => Promise<void>;
};

export type WebhookResponse = {
  status: number;
  body: any;
};

/**
 * Starts the API in-process on a free port. The courier and secret are set to
 * fixed test values so results do not depend on your .env: a booking takes
 * 40 ms, and the first parcel to a remote area takes 800 ms more.
 */
export async function startApi(): Promise<RunningApi> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required. Copy .env.example to .env and start PostgreSQL.');
  }
  process.env.WEBHOOK_SECRET = TEST_SECRET;
  process.env.COURIER_LATENCY_MS = '40';
  process.env.COURIER_ROUTE_LOOKUP_MS = '800';
  const app: INestApplication = await NestFactory.create(AppModule, { logger: ['error'], rawBody: true });
  app.setGlobalPrefix('api');
  await app.listen(0, '127.0.0.1');
  const { port } = app.getHttpServer().address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}/api`;
  return {
    baseUrl,
    webhookUrl: `${baseUrl}/webhooks/mockpay`,
    pool: app.get<Pool>(DATABASE_POOL),
    close: () => app.close(),
  };
}

/** Restores the seeded shop so every test starts from the same orders. */
export async function resetShop(api: RunningApi): Promise<void> {
  await setupDatabase(api.pool);
}

let customerNumber = 0;

/** A fresh, valid payment_intent.succeeded event. */
export function paidEvent(overrides: Partial<PaymentInput> = {}): MockPayEvent {
  customerNumber += 1;
  return paymentSucceeded({
    customerEmail: `buyer${String(customerNumber).padStart(3, '0')}@kettle.test`,
    name: `Buyer ${customerNumber}`,
    postcode: 'M1 1AE',
    sku: 'BEANS-HOUSE-1KG',
    quantity: 1,
    amountPence: 2600,
    ...overrides,
  });
}

/** One signed delivery, with no timeout and no retry. */
export function sendWebhook(api: RunningApi, event: MockPayEvent): Promise<WebhookResponse> {
  return sendOnce(api.webhookUrl, TEST_SECRET, event);
}

/** Delivers the same event `times` times at the same moment. */
export function sendConcurrently(api: RunningApi, event: MockPayEvent, times: number): Promise<WebhookResponse[]> {
  return Promise.all(Array.from({ length: times }, () => sendWebhook(api, event)));
}

/** Delivers with MockPay's retry policy, scaled down for tests. */
export function deliverWithRetries(api: RunningApi, event: MockPayEvent): Promise<DeliveryReport> {
  return deliver(event, { url: api.webhookUrl, secret: TEST_SECRET, timeoutMs: 300, retryDelayMs: 50, maxAttempts: 5 });
}

export async function postRaw(api: RunningApi, body: string, signature?: string): Promise<WebhookResponse> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (signature !== undefined) headers['mockpay-signature'] = signature;
  const response = await fetch(api.webhookUrl, { method: 'POST', headers, body });
  return { status: response.status, body: await response.json() };
}

export async function ordersFor(api: RunningApi, eventId: string): Promise<number> {
  const result = await api.pool.query<{ count: number }>(
    'SELECT COUNT(*)::int AS count FROM challenge_020.orders WHERE payment_event_id = $1',
    [eventId],
  );
  return result.rows[0].count;
}

export async function parcelsFor(api: RunningApi, eventId: string): Promise<number> {
  const result = await api.pool.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
     FROM challenge_020.shipments AS s
     JOIN challenge_020.orders AS o ON o.id = s.order_id
     WHERE o.payment_event_id = $1`,
    [eventId],
  );
  return result.rows[0].count;
}

export async function totalOrders(api: RunningApi): Promise<number> {
  const result = await api.pool.query<{ count: number }>('SELECT COUNT(*)::int AS count FROM challenge_020.orders');
  return result.rows[0].count;
}

export async function getJson(url: string): Promise<{ status: number; body: any }> {
  const response = await fetch(url);
  return { status: response.status, body: await response.json() };
}

/** Waits for in-flight handlers (whose callers gave up) to finish their work. */
export function settle(ms = 1200): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
