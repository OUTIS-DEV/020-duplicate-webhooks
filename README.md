# CompileFox — Duplicate Orders from Webhooks

Kettle & Crumb sells coffee online. Payments go through MockPay, which tells the shop that a payment succeeded by calling a webhook; the shop's API then creates the order and books a parcel with the courier. Yesterday support heard from a customer in the Highlands who paid once and received two hand grinders. Find out why one payment became two orders and make sure it cannot happen again, without changing what the webhook returns for a new payment.

This project is intentionally broken. Every webhook works when it arrives once.

## Requirements

- Node.js 20+
- npm
- Docker with Compose, or PostgreSQL 16

The supplied database credentials, webhook secret and local API are for this challenge on your own machine only. Do not reuse them for a shared or production service. MockPay is a local stand-in; nothing here talks to a real payment provider or courier.

## Start locally with Docker

From this project root:

```bash
npm ci
cp .env.example .env
docker compose up -d --wait
npm run db:setup
npm run api
```

`db:setup` creates an isolated `challenge_020` schema with five products and yesterday's orders and parcels. Rerunning it resets that schema only. The API listens on `127.0.0.1:3020`.

For a local PostgreSQL installation, create a dedicated database and user for this challenge, set `DATABASE_URL` in `.env`, then run `npm run db:setup`.

## Incident

Support ticket, 30 November, 16:40:

> Isla Mackay (IV27 4NY) was charged £64.00 once for a hand grinder but two parcels arrived. MockPay shows a single payment, `pi_7Hq2Lm03`.

The orders table has two orders for that payment, four seconds apart, both created from the same event:

```
 id | payment_event_id | payment_intent_id | customer_email          | created_at
----+------------------+-------------------+-------------------------+---------------------
  3 | evt_1Kc8ZqA03    | pi_7Hq2Lm03       | isla.mackay@kettle.test | 2026-11-30 14:15:03
  4 | evt_1Kc8ZqA03    | pi_7Hq2Lm03       | isla.mackay@kettle.test | 2026-11-30 14:15:07
```

MockPay's delivery log for that event:

```
[MockPay] evt_1Kc8ZqA03 attempt 1 timed out after 3000ms; retrying in 1000ms
[MockPay] evt_1Kc8ZqA03 attempt 2 -> 200 in 158ms
```

Reproduce it with the API running in one terminal and, in a second terminal:

```bash
npm run db:setup           # reset the shop
npm run mockpay            # five customers pay; one ships to a remote postcode
npm run mockpay -- burst   # one event delivered five times at once
```

Then compare MockPay's output and the API log with the database (`psql "$DATABASE_URL"`, then `SELECT * FROM challenge_020.orders;` and `SELECT * FROM challenge_020.shipments;`).

The courier stand-in books a parcel in `COURIER_LATENCY_MS` (150 ms). The first parcel to a remote outward code such as `IV27` or `HS2` also needs a route lookup, `COURIER_ROUTE_LOOKUP_MS` (3.5 s), after which the route is cached. MockPay waits `MOCKPAY_TIMEOUT_MS` (3 s) for an answer. Like real payment providers, MockPay promises to deliver every event **at least once**: it resends the same event, with the same `id`, when it gets no 2xx in time or a 5xx, and it may deliver an event more than once even when nothing went wrong. Making the courier faster or MockPay more patient is not a fix.

## API

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/webhooks/mockpay` | a signed MockPay event (header `mockpay-signature`) → `200 { received: true, orderId }` for a paid order, `200 { received: true, ignored: true }` for other event types, `401` bad signature, `400` malformed event, `422` unknown product |
| GET | `/api/orders` | every order with its parcels, oldest first; `?customer=` filters by email |

Keep these responses as they are for new events. A delivery of an event the shop has already handled should also be answered with a 2xx, so MockPay stops resending it.

## Tests

```bash
npm test
```

The suite needs PostgreSQL and `DATABASE_URL` (it loads the schema and seed itself, and uses its own fast courier timings and webhook secret). The webhook contract tests should pass on the starter. The retry tests are expected to fail until the bug is fixed: they deliver the same event repeatedly, five times at once, and with MockPay's retry policy against a slow courier booking, and check that each payment produces exactly one order and one parcel.

## Project map

- `src/webhooks/` — webhook endpoint, signature check, event parsing and handling
- `src/orders/` — order creation and the orders endpoint
- `src/fulfilment/` — local stand-in for the courier's booking API
- `src/database/` — schema, deterministic seed and connection pool
- `mockpay/` — local stand-in for MockPay's webhook sender and its retry policy
- `scripts/mockpay.ts` — replays payments against the running API
- `tests/` — public webhook and retry contracts

## Hints

1. Line up MockPay's delivery log with the order timestamps. What was the shop still doing when MockPay gave up on the first attempt?
2. What does the handler know about an event it has seen before? Look for anything that ties an order to the event that created it, and what the database promises about it.
3. Record each event id under a unique constraint, in the same transaction as the order, and answer repeats with 200. Two deliveries arriving at the same moment must not both get through.
