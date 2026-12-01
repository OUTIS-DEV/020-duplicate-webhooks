import { Injectable, Logger } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { loadConfig } from '../config';

export type CourierBooking = {
  courierRef: string;
  tookMs: number;
};

/** Areas the courier serves from a separate depot, needing a route lookup. */
const REMOTE_AREAS = ['IV', 'HS', 'KW', 'ZE'];

/**
 * Stand-in for the courier's booking API. Booking a parcel takes
 * COURIER_LATENCY_MS; the first parcel for a remote outward code (IV27, HS2, ...)
 * also needs a route lookup, COURIER_ROUTE_LOOKUP_MS, after which the route is
 * cached. No network calls are made.
 */
@Injectable()
export class FulfilmentService {
  private readonly logger = new Logger('Fulfilment');
  private readonly config = loadConfig();
  private readonly knownRoutes = new Set<string>();

  async bookCourier(recipient: string, postcode: string): Promise<CourierBooking> {
    const started = Date.now();
    const outward = postcode.trim().toUpperCase().split(/\s+/)[0];
    const area = outward.replace(/\d.*$/, '');

    if (REMOTE_AREAS.includes(area) && !this.knownRoutes.has(outward)) {
      this.logger.log(`route lookup for ${outward} (remote depot)`);
      await sleep(this.config.courierRouteLookupMs);
      this.knownRoutes.add(outward);
    }
    await sleep(this.config.courierLatencyMs);

    const day = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    const courierRef = `PCL-${day}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const tookMs = Date.now() - started;
    this.logger.log(`courier booked ${courierRef} for ${recipient}, ${postcode} (${tookMs}ms)`);
    return { courierRef, tookMs };
  }
}
