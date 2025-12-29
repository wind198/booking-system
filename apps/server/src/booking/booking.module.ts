import { Module } from '@nestjs/common';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { PrismaModule } from '@app/prisma';
import { I18nModule } from '@app/server/i18n/i18n.module';
import { RedisModule } from '@app/server/common/redis/redis.module';

@Module({
  controllers: [BookingController],
  providers: [BookingService],
  imports: [PrismaModule, I18nModule, RedisModule],
  exports: [BookingService],
})
export class BookingModule {}
