-- Deterministic shop for Kettle & Crumb coffee roasters. Rerunning resets the
-- challenge_020 schema only.
TRUNCATE TABLE challenge_020.shipments, challenge_020.orders, challenge_020.products RESTART IDENTITY CASCADE;

INSERT INTO challenge_020.products (sku, name, price_pence) VALUES
  ('BEANS-HOUSE-1KG', 'House espresso beans, 1 kg', 2600),
  ('BEANS-DECAF-250', 'Swiss water decaf, 250 g', 900),
  ('GRINDER-HAND', 'Hand grinder, steel burrs', 6400),
  ('KETTLE-GOOSE', 'Gooseneck kettle', 4800),
  ('FILTER-PAPERS', 'Filter papers (100)', 500);

-- Yesterday's paid orders, as created by the MockPay webhook. Support flagged
-- Isla Mackay's order: one payment, two parcels.
INSERT INTO challenge_020.orders (payment_event_id, payment_intent_id, customer_email, product_id, quantity, amount_pence, created_at) VALUES
  ('evt_1Kc8ZqA01', 'pi_7Hq2Lm01', 'dan.okafor@kettle.test', 1, 1, 2600, TIMESTAMPTZ '2026-11-30 14:02:11+00'),
  ('evt_1Kc8ZqA02', 'pi_7Hq2Lm02', 'ruth.evans@kettle.test', 5, 2, 1000, TIMESTAMPTZ '2026-11-30 14:09:47+00'),
  ('evt_1Kc8ZqA03', 'pi_7Hq2Lm03', 'isla.mackay@kettle.test', 3, 1, 6400, TIMESTAMPTZ '2026-11-30 14:15:03+00'),
  ('evt_1Kc8ZqA03', 'pi_7Hq2Lm03', 'isla.mackay@kettle.test', 3, 1, 6400, TIMESTAMPTZ '2026-11-30 14:15:07+00'),
  ('evt_1Kc8ZqA04', 'pi_7Hq2Lm04', 'sam.patel@kettle.test', 2, 3, 2700, TIMESTAMPTZ '2026-11-30 14:21:30+00');

INSERT INTO challenge_020.shipments (order_id, courier_ref, recipient, postcode, created_at) VALUES
  (1, 'PCL-20261130-0001', 'Dan Okafor', 'M4 1HN', TIMESTAMPTZ '2026-11-30 14:02:11+00'),
  (2, 'PCL-20261130-0002', 'Ruth Evans', 'CF10 1EP', TIMESTAMPTZ '2026-11-30 14:09:47+00'),
  (3, 'PCL-20261130-0003', 'Isla Mackay', 'IV27 4NY', TIMESTAMPTZ '2026-11-30 14:15:06+00'),
  (4, 'PCL-20261130-0004', 'Isla Mackay', 'IV27 4NY', TIMESTAMPTZ '2026-11-30 14:15:07+00'),
  (5, 'PCL-20261130-0005', 'Sam Patel', 'LS1 4DY', TIMESTAMPTZ '2026-11-30 14:21:30+00');
