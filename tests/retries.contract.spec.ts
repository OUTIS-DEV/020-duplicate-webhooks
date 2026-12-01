import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  deliverWithRetries,
  ordersFor,
  paidEvent,
  parcelsFor,
  resetShop,
  sendConcurrently,
  sendWebhook,
  settle,
  startApi,
  type RunningApi,
} from './helpers';

let api: RunningApi;

beforeAll(async () => {
  api = await startApi();
});

afterAll(async () => {
  await api?.close();
});

beforeEach(async () => {
  await resetShop(api);
});

describe('MockPay retries: one payment, one order', () => {
  it('acknowledges a repeated delivery with 200 and does not create a second order', async () => {
    const event = paidEvent();
    const first = await sendWebhook(api, event);
    const again = await sendWebhook(api, event);

    expect(first.status).toBe(200);
    expect(again.status).toBe(200);
    expect(await ordersFor(api, event.id)).toBe(1);
    expect(await parcelsFor(api, event.id)).toBe(1);
  });

  it('creates exactly one order when the same event arrives five times at once', async () => {
    const event = paidEvent();
    const results = await sendConcurrently(api, event, 5);

    expect(results.map((result) => result.status)).toEqual([200, 200, 200, 200, 200]);
    expect(await ordersFor(api, event.id)).toBe(1);
    expect(await parcelsFor(api, event.id)).toBe(1);
  });

  it('creates exactly one order when MockPay retries after a slow courier booking', async () => {
    // The first parcel to a remote area is slower than MockPay's timeout.
    const event = paidEvent({ postcode: 'IV27 4NY' });
    const report = await deliverWithRetries(api, event);
    await settle();

    expect(report.attempts[0].outcome).toBe('timeout');
    expect(report.delivered).toBe(true);
    expect(await ordersFor(api, event.id)).toBe(1);
    expect(await parcelsFor(api, event.id)).toBe(1);
  });
});
