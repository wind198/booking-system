import { Module } from '@nestjs/common';
import { RestaurantController } from './restaurant.controller';
import { RestaurantService } from './restaurant.service';
import { PrismaModule } from '@app/prisma';
import { I18nModule } from '@app/server/i18n/i18n.module';

@Module({
  controllers: [RestaurantController],
  providers: [RestaurantService],
  imports: [PrismaModule, I18nModule],
  exports: [RestaurantService],
})
export class RestaurantModule {}
