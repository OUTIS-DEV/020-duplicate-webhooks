import { Inject, Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { DATABASE_POOL } from '../database/database.constants';
import { FulfilmentService } from '../fulfilment/fulfilment.service';
import type { PaymentSucceeded } from '../webhooks/payment-event';

/** Anything that can run a query: the pool, or one client inside a transaction. */
export type Queryable = Pool | PoolClient;

export type CreatedOrder = {
  orderId: number;
  courierRef: string;
};

export type OrderSummary = {
  orderId: number;
  paymentEventId: string;
  paymentIntentId: string;
  customerEmail: string;
  sku: string;
  quantity: number;
  amountPence: number;
  parcels: string[];
  createdAt: string;
};

@Injectable()
export class OrdersService {
  private readonly logger = new Logger('Orders');

  constructor(
    @Inject(DATABASE_POOL) private readonly pool: Pool,
    @Inject(FulfilmentService) private readonly fulfilment: FulfilmentService,
  ) {}

  /** Records a paid order and books its parcel with the courier. */
  async createFromPayment(db: Queryable, paymentEventId: string, payment: PaymentSucceeded): Promise<CreatedOrder> {
    const product = await db.query<{ id: number }>(
      'SELECT id FROM challenge_020.products WHERE sku = $1',
      [payment.item.sku],
    );
    if (product.rowCount === 0) {
      throw new UnprocessableEntityException(`Unknown product ${payment.item.sku}`);
    }

    const order = await db.query<{ id: number }>(
      `INSERT INTO challenge_020.orders
         (payment_event_id, payment_intent_id, customer_email, product_id, quantity, amount_pence)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        paymentEventId,
        payment.paymentIntentId,
        payment.customerEmail,
        product.rows[0].id,
        payment.item.quantity,
        payment.amountPence,
      ],
    );
    const orderId = order.rows[0].id;

    const booking = await this.fulfilment.bookCourier(payment.shipping.name, payment.shipping.postcode);
    await db.query(
      `INSERT INTO challenge_020.shipments (order_id, courier_ref, recipient, postcode)
       VALUES ($1, $2, $3, $4)`,
      [orderId, booking.courierRef, payment.shipping.name, payment.shipping.postcode],
    );

    this.logger.log(`order ${orderId} created for ${paymentEventId} (${payment.paymentIntentId}) parcel ${booking.courierRef}`);
    return { orderId, courierRef: booking.courierRef };
  }

  async list(customerEmail?: string): Promise<OrderSummary[]> {
    const result = await this.pool.query<OrderSummary>(
      `SELECT o.id AS "orderId", o.payment_event_id AS "paymentEventId",
              o.payment_intent_id AS "paymentIntentId", o.customer_email AS "customerEmail",
              p.sku, o.quantity, o.amount_pence AS "amountPence",
              COALESCE(array_agg(s.courier_ref ORDER BY s.id) FILTER (WHERE s.id IS NOT NULL), '{}') AS parcels,
              o.created_at AS "createdAt"
       FROM challenge_020.orders AS o
       JOIN challenge_020.products AS p ON p.id = o.product_id
       LEFT JOIN challenge_020.shipments AS s ON s.order_id = o.id
       WHERE $1::text IS NULL OR o.customer_email = lower($1)
       GROUP BY o.id, p.sku
       ORDER BY o.id`,
      [customerEmail ?? null],
    );
    return result.rows;
  }
}
