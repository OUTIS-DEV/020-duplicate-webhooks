import { Inject, Injectable, Logger } from '@nestjs/common';
import { Pool } from 'pg';
import { DATABASE_POOL } from '../database/database.constants';
import { OrdersService } from '../orders/orders.service';
import type { PaymentEvent } from './payment-event';

export type WebhookResult = {
  received: true;
  orderId?: number;
  ignored?: true;
  duplicate?: true;
};

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger('Webhooks');

  constructor(
    @Inject(DATABASE_POOL) private readonly pool: Pool,
    @Inject(OrdersService) private readonly orders: OrdersService,
  ) {}

  async handle(event: PaymentEvent): Promise<WebhookResult> {
    if (event.type !== 'payment_intent.succeeded') {
      this.logger.log(`${event.type} ${event.id} ignored`);
      return { received: true, ignored: true };
    }

    const payment = event.data;
    this.logger.log(`${event.type} ${event.id} ${payment.paymentIntentId} customer=${payment.customerEmail}`);
    const order = await this.orders.createFromPayment(this.pool, event.id, payment);
    return { received: true, orderId: order.orderId };
  }
}
