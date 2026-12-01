import { BadRequestException } from '@nestjs/common';

/** The subset of a MockPay event this shop uses. */
export type PaymentEvent = {
  id: string;
  type: string;
  created: number;
  data: PaymentSucceeded;
};

export type PaymentSucceeded = {
  paymentIntentId: string;
  amountPence: number;
  customerEmail: string;
  shipping: { name: string; postcode: string };
  item: { sku: string; quantity: number };
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new BadRequestException(`${field} is required`);
  }
  return value.trim();
}

function wholeNumber(value: unknown, field: string, min: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min) {
    throw new BadRequestException(`${field} must be a whole number of at least ${min}`);
  }
  return value;
}

/** Validates the JSON body of a webhook delivery. Only the envelope for other event types. */
export function parsePaymentEvent(body: unknown): PaymentEvent {
  if (typeof body !== 'object' || body === null) {
    throw new BadRequestException('Expected a JSON event');
  }
  const event = body as Record<string, unknown>;
  const id = text(event.id, 'id');
  const type = text(event.type, 'type');
  const created = wholeNumber(event.created, 'created', 0);
  if (type !== 'payment_intent.succeeded') {
    return { id, type, created, data: event.data as PaymentSucceeded };
  }

  const data = (event.data ?? {}) as Record<string, unknown>;
  const shipping = (data.shipping ?? {}) as Record<string, unknown>;
  const item = (data.item ?? {}) as Record<string, unknown>;
  const customerEmail = text(data.customerEmail, 'data.customerEmail').toLowerCase();
  if (!emailPattern.test(customerEmail)) {
    throw new BadRequestException('data.customerEmail must be an email address');
  }
  return {
    id,
    type,
    created,
    data: {
      paymentIntentId: text(data.paymentIntentId, 'data.paymentIntentId'),
      amountPence: wholeNumber(data.amountPence, 'data.amountPence', 1),
      customerEmail,
      shipping: {
        name: text(shipping.name, 'data.shipping.name'),
        postcode: text(shipping.postcode, 'data.shipping.postcode').toUpperCase(),
      },
      item: {
        sku: text(item.sku, 'data.item.sku'),
        quantity: wholeNumber(item.quantity, 'data.item.quantity', 1),
      },
    },
  };
}
