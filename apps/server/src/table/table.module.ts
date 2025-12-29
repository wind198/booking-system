import { Module } from '@nestjs/common';
import { TableController } from './table.controller';
import { TableService } from './table.service';
import { PrismaModule } from '@app/prisma';
import { I18nModule } from '@app/server/i18n/i18n.module';

@Module({
  controllers: [TableController],
  providers: [TableService],
  imports: [PrismaModule, I18nModule],
  exports: [TableService],
})
export class TableModule {}
