/**
 * Replays a few minutes of MockPay traffic against a running API.
 *
 *   npm run mockpay            # five customers pay; one ships to a remote postcode
 *   npm run mockpay -- burst   # one event delivered five times at once
 *
 * Start the API first (npm run api). `npm run db:setup` resets the orders.
 */
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { deliver, paymentSucceeded, sendOnce, type PaymentInput } from '../mockpay/provider';

dotenv.config({ path: resolve(__dirname, '../.env') });

const baseUrl = `http://127.0.0.1:${process.env.API_PORT ?? 3020}/api`;
const secret = process.env.WEBHOOK_SECRET ?? 'whsec_local_dev_only';
const policy = {
  url: `${baseUrl}/webhooks/mockpay`,
  secret,
  timeoutMs: Number(process.env.MOCKPAY_TIMEOUT_MS ?? 3000),
  retryDelayMs: Number(process.env.MOCKPAY_RETRY_DELAY_MS ?? 1000),
  maxAttempts: Number(process.env.MOCKPAY_MAX_ATTEMPTS ?? 4),
  log: (line: string) => console.log(line),
};

const payments: PaymentInput[] = [
  { customerEmail: 'nia.roberts@kettle.test', name: 'Nia Roberts', postcode: 'SA1 3SN', sku: 'BEANS-HOUSE-1KG', quantity: 1, amountPence: 2600 },
  { customerEmail: 'callum.reid@kettle.test', name: 'Callum Reid', postcode: 'HS2 9AE', sku: 'KETTLE-GOOSE', quantity: 1, amountPence: 4800 },
  { customerEmail: 'grace.lee@kettle.test', name: 'Grace Lee', postcode: 'BS1 5TR', sku: 'FILTER-PAPERS', quantity: 2, amountPence: 1000 },
  { customerEmail: 'omar.haddad@kettle.test', name: 'Omar Haddad', postcode: 'NE1 4ST', sku: 'BEANS-DECAF-250', quantity: 2, amountPence: 1800 },
  { customerEmail: 'emma.walsh@kettle.test', name: 'Emma Walsh', postcode: 'EH1 1YZ', sku: 'GRINDER-HAND', quantity: 1, amountPence: 6400 },
];

async function ordersFor(eventId: string): Promise<number> {
  const orders = (await fetch(`${baseUrl}/orders`).then((response) => response.json())) as { paymentEventId: string }[];
  return orders.filter((order) => order.paymentEventId === eventId).length;
}

async function replay(): Promise<void> {
  console.log(`MockPay: ${payments.length} payments succeeded, delivering webhooks to ${policy.url}\n`);
  const events = payments.map(paymentSucceeded);
  const reports = await Promise.all(events.map((event) => deliver(event, policy)));

  console.log('\nOrders on record per payment event:');
  for (const [index, report] of reports.entries()) {
    const count = await ordersFor(report.eventId);
    const flag = count === 1 ? '' : '   <-- expected exactly 1';
    console.log(`  ${report.eventId}  ${payments[index].customerEmail.padEnd(26)} attempts=${report.attempts.length} orders=${count}${flag}`);
  }
}

async function burst(): Promise<void> {
  const event = paymentSucceeded(payments[0]);
  console.log(`MockPay: delivering ${event.id} five times at once (parallel retry workers)\n`);
  const results = await Promise.all(Array.from({ length: 5 }, () => sendOnce(policy.url, secret, event)));
  for (const result of results) console.log(`  ${result.status} ${JSON.stringify(result.body)}`);
  console.log(`\nOrders on record for ${event.id}: ${await ordersFor(event.id)} (expected 1)`);
}

(process.argv[2] === 'burst' ? burst() : replay()).catch((error: unknown) => {
  console.error('Is the API running? Start it with: npm run api');
  console.error(error);
  process.exitCode = 1;
});
