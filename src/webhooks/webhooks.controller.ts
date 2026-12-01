import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Post,
  Req,
  UnauthorizedException,
  type RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';
import { loadConfig } from '../config';
import { parsePaymentEvent } from './payment-event';
import { isValidSignature } from './webhook-signature';
import { WebhooksService } from './webhooks.service';

@Controller('webhooks')
export class WebhooksController {
  private readonly secret = loadConfig().webhookSecret;

  constructor(@Inject(WebhooksService) private readonly webhooks: WebhooksService) {}

  /** MockPay treats any 2xx as delivered; anything else, or no answer in time, is retried. */
  @Post('mockpay')
  @HttpCode(200)
  receive(
    @Req() request: RawBodyRequest<Request>,
    @Headers('mockpay-signature') signature: string | undefined,
    @Body() body: unknown,
  ) {
    if (!request.rawBody || !isValidSignature(request.rawBody, signature, this.secret)) {
      throw new UnauthorizedException('Invalid MockPay signature');
    }
    return this.webhooks.handle(parsePaymentEvent(body));
  }
}
