import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { FulfilmentService } from './fulfilment/fulfilment.service';
import { OrdersController } from './orders/orders.controller';
import { OrdersService } from './orders/orders.service';
import { WebhooksController } from './webhooks/webhooks.controller';
import { WebhooksService } from './webhooks/webhooks.service';

@Module({
  imports: [DatabaseModule],
  controllers: [WebhooksController, OrdersController],
  providers: [WebhooksService, OrdersService, FulfilmentService],
})
export class AppModule {}
