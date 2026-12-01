export type AppConfig = {
  databaseUrl: string;
  port: number;
  webhookSecret: string;
  courierLatencyMs: number;
  courierRouteLookupMs: number;
};

export function loadConfig(): AppConfig {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required. Copy .env.example to .env and start PostgreSQL.');
  }
  return {
    databaseUrl,
    port: Number(process.env.API_PORT ?? 3020),
    // Local development value; MockPay signs with the same one.
    webhookSecret: process.env.WEBHOOK_SECRET ?? 'whsec_local_dev_only',
    courierLatencyMs: Number(process.env.COURIER_LATENCY_MS ?? 150),
    courierRouteLookupMs: Number(process.env.COURIER_ROUTE_LOOKUP_MS ?? 3500),
  };
}
