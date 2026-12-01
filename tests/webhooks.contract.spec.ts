import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { signPayload } from '../src/webhooks/webhook-signature';
import {
  TEST_SECRET,
  getJson,
  ordersFor,
  paidEvent,
  parcelsFor,
  postRaw,
  resetShop,
  sendWebhook,
  startApi,
  totalOrders,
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

describe('MockPay webhook contract', () => {
  it('creates one order and one parcel for a paid event', async () => {
    const event = paidEvent({ sku: 'GRINDER-HAND', amountPence: 6400, customerEmail: 'Ada@Kettle.test' });
    const result = await sendWebhook(api, event);

    expect(result.status).toBe(200);
    expect(result.body).toEqual({ received: true, orderId: expect.any(Number) });
    expect(await ordersFor(api, event.id)).toBe(1);
    expect(await parcelsFor(api, event.id)).toBe(1);

    const orders = await getJson(`${api.baseUrl}/orders?customer=ada@kettle.test`);
    expect(orders.body).toEqual([
      expect.objectContaining({
        orderId: result.body.orderId,
        paymentEventId: event.id,
        sku: 'GRINDER-HAND',
        quantity: 1,
        amountPence: 6400,
        parcels: [expect.stringMatching(/^PCL-\d{8}-[0-9A-F]{6}$/)],
      }),
    ]);
  });

  it('treats different payments from the same customer as separate orders', async () => {
    const first = paidEvent({ customerEmail: 'repeat@kettle.test' });
    const second = paidEvent({ customerEmail: 'repeat@kettle.test', sku: 'FILTER-PAPERS', amountPence: 500 });

    expect((await sendWebhook(api, first)).status).toBe(200);
    expect((await sendWebhook(api, second)).status).toBe(200);
    const orders = await getJson(`${api.baseUrl}/orders?customer=repeat@kettle.test`);
    expect(orders.body).toHaveLength(2);
  });

  it('rejects deliveries with a missing or wrong signature without creating an order', async () => {
    const event = paidEvent();
    const payload = JSON.stringify(event);

    expect((await postRaw(api, payload)).status).toBe(401);
    expect((await postRaw(api, payload, signPayload(payload, 'whsec_wrong'))).status).toBe(401);
    expect((await postRaw(api, payload, signPayload(`${payload} `, TEST_SECRET))).status).toBe(401);
    expect(await ordersFor(api, event.id)).toBe(0);
  });

  it('answers 400 for malformed events and 422 for unknown products', async () => {
    const malformed = JSON.stringify({ id: 'evt_bad', type: 'payment_intent.succeeded', created: 1, data: {} });
    const unknown = paidEvent({ sku: 'TEAPOT-404' });

    expect((await postRaw(api, malformed, signPayload(malformed, TEST_SECRET))).status).toBe(400);
    expect((await sendWebhook(api, unknown)).status).toBe(422);
    expect(await totalOrders(api)).toBe(5);
  });

  it('acknowledges other event types without creating anything', async () => {
    const refund = { ...paidEvent(), type: 'charge.refunded' };
    const result = await sendWebhook(api, refund);

    expect(result.status).toBe(200);
    expect(result.body).toEqual({ received: true, ignored: true });
    expect(await totalOrders(api)).toBe(5);
  });

  it('lists yesterday\'s orders with their parcels, oldest first', async () => {
    const { status, body } = await getJson(`${api.baseUrl}/orders`);

    expect(status).toBe(200);
    expect(body).toHaveLength(5);
    expect(body[0]).toMatchObject({ orderId: 1, customerEmail: 'dan.okafor@kettle.test', parcels: ['PCL-20261130-0001'] });
  });
});
