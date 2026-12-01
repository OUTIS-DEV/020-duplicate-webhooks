import { Controller, Get, Inject, Query } from '@nestjs/common';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(@Inject(OrdersService) private readonly orders: OrdersService) {}

  @Get()
  list(@Query('customer') customer?: string) {
    return this.orders.list(customer || undefined);
  }
}
