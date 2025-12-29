import {
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DefaultArgs } from 'generated/prisma/runtime/library';
import { PrismaService } from '@app/prisma';
import { Prisma } from 'generated/prisma';
import { I18nService } from 'nestjs-i18n';
import { WithLogger } from '@app/server/common/providers/WithLogger';
import { WINSTON_MODULE_PROVIDER, WinstonLogger } from 'nest-winston';
import { CreateTableDto } from '@app/server/table/dto/create-table.dto';
import { merge } from 'lodash';
import { faker } from '@faker-js/faker';

@Injectable()
export class TableService extends WithLogger {
  tablePrismaClient: Prisma.TableDelegate<DefaultArgs>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly i18n: I18nService,
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly winstonLogger: WinstonLogger,
  ) {
    super(winstonLogger);
    this.tablePrismaClient = this.prisma.table as Prisma.TableDelegate<DefaultArgs>;
  }

  async createTable(payload: CreateTableDto, include?: Prisma.TableInclude) {
    const table = await this.tablePrismaClient.create({
      data: {
        restaurantId: payload.restaurantId,
        number: payload.number,
        capacity: payload.capacity,
      },
      include,
    });
    return table;
  }

  async checkTableById(
    id: number,
    additionalArgs?: Partial<Prisma.TableFindFirstArgs<DefaultArgs>>,
  ) {
    const { where: additionalWhere, ...rest } = additionalArgs || {};
    const table = await this.tablePrismaClient.findFirst(
      merge(
        {
          where: {
            AND: [{ id }, additionalWhere].filter(
              Boolean,
            ) as Prisma.TableWhereInput,
          },
        },
        rest,
      ),
    );
    if (!table) {
      throw new NotFoundException(
        this.i18n.t('common.errors.notFound', {
          args: { element: this.i18n.t('resource.table') },
        }),
      );
    }
    return table;
  }

  async seedTables(restaurantIds: number[], tablesPerRestaurant: number = 5) {
    const tables: Awaited<ReturnType<typeof this.tablePrismaClient.create>>[] = [];
    for (const restaurantId of restaurantIds) {
      for (let i = 1; i <= tablesPerRestaurant; i++) {
        const table = await this.tablePrismaClient.create({
          data: {
            restaurantId,
            number: i,
            capacity: faker.number.int({ min: 2, max: 8 }),
          },
        });
        tables.push(table);
      }
    }
    this.logger.log(`Seeded ${tables.length} tables`);
    return tables;
  }
}

