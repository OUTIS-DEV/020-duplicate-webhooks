CREATE SCHEMA IF NOT EXISTS challenge_020;

CREATE TABLE IF NOT EXISTS challenge_020.products (
  id SERIAL PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  price_pence INTEGER NOT NULL CHECK (price_pence > 0)
);

CREATE TABLE IF NOT EXISTS challenge_020.orders (
  id SERIAL PRIMARY KEY,
  payment_event_id TEXT NOT NULL,
  payment_intent_id TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  product_id INTEGER NOT NULL REFERENCES challenge_020.products (id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  amount_pence INTEGER NOT NULL CHECK (amount_pence > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS orders_payment_event_id_idx ON challenge_020.orders (payment_event_id);

CREATE TABLE IF NOT EXISTS challenge_020.shipments (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES challenge_020.orders (id),
  courier_ref TEXT NOT NULL UNIQUE,
  recipient TEXT NOT NULL,
  postcode TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS shipments_order_id_idx ON challenge_020.shipments (order_id);
