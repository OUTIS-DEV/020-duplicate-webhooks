/**
 * A local stand-in for the MockPay payment provider's webhook sender. It
 * behaves like real providers do: it signs each event, waits a limited time for
 * a 2xx answer, and delivers the SAME event again (same id) when the shop does
 * not answer in time or answers with a 5xx. No external network is used.
 */
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { signPayload } from '../src/webhooks/webhook-signature';

export type PaymentInput = {
  customerEmail: string;
  name: string;
  postcode: string;
  sku: string;
  quantity: number;
  amountPence: number;
};

export type MockPayEvent = {
  id: string;
  type: string;
  created: number;
  data: Record<string, unknown>;
};

export type DeliveryPolicy = {
  url: string;
  secret: string;
  timeoutMs: number;
  retryDelayMs: number;
  maxAttempts: number;
  log?: (line: string) => void;
};

export type DeliveryAttempt = {
  attempt: number;
  outcome: number | 'timeout' | 'network-error';
  ms: number;
};

export type DeliveryReport = {
  eventId: string;
  delivered: boolean;
  attempts: DeliveryAttempt[];
};

function randomId(prefix: string): string {
  return `${prefix}_${randomBytes(6).toString('base64url')}`;
}

export function paymentSucceeded(input: PaymentInput): MockPayEvent {
  return {
    id: randomId('evt'),
    type: 'payment_intent.succeeded',
    created: Math.floor(Date.now() / 1000),
    data: {
      paymentIntentId: randomId('pi'),
      amountPence: input.amountPence,
      customerEmail: input.customerEmail,
      shipping: { name: input.name, postcode: input.postcode },
      item: { sku: input.sku, quantity: input.quantity },
    },
  };
}

/** Sends one signed delivery of `event` and returns the HTTP status. */
export async function sendOnce(
  url: string,
  secret: string,
  event: MockPayEvent,
  timeoutMs?: number,
): Promise<{ status: number; body: unknown }> {
  const payload = JSON.stringify(event);
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'mockpay-signature': signPayload(payload, secret) },
    body: payload,
    signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

/** Delivers `event` with MockPay's retry policy until it gets a 2xx or a 4xx. */
export async function deliver(event: MockPayEvent, policy: DeliveryPolicy): Promise<DeliveryReport> {
  const log = policy.log ?? (() => undefined);
  const attempts: DeliveryAttempt[] = [];

  for (let attempt = 1; attempt <= policy.maxAttempts; attempt += 1) {
    const started = Date.now();
    let outcome: DeliveryAttempt['outcome'];
    try {
      outcome = (await sendOnce(policy.url, policy.secret, event, policy.timeoutMs)).status;
    } catch (error) {
      outcome = error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network-error';
    }
    const ms = Date.now() - started;
    attempts.push({ attempt, outcome, ms });

    if (typeof outcome === 'number' && outcome < 500) {
      log(`[MockPay] ${event.id} attempt ${attempt} -> ${outcome} in ${ms}ms`);
      return { eventId: event.id, delivered: outcome < 300, attempts };
    }
    const reason = outcome === 'timeout' ? `timed out after ${policy.timeoutMs}ms` : `failed (${outcome})`;
    if (attempt < policy.maxAttempts) {
      log(`[MockPay] ${event.id} attempt ${attempt} ${reason}; retrying in ${policy.retryDelayMs}ms`);
      await sleep(policy.retryDelayMs);
    } else {
      log(`[MockPay] ${event.id} attempt ${attempt} ${reason}; giving up`);
    }
  }
  return { eventId: event.id, delivered: false, attempts };
}
