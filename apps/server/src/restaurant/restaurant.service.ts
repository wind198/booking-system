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
import { CreateRestaurantDto } from '@app/server/restaurant/dto/create-restaurant.dto';
import { merge } from 'lodash';
import { faker } from '@faker-js/faker';

@Injectable()
export class RestaurantService extends WithLogger {
  restaurantPrismaClient: Prisma.RestaurantDelegate<DefaultArgs>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly i18n: I18nService,
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly winstonLogger: WinstonLogger,
  ) {
    super(winstonLogger);
    this.restaurantPrismaClient = this.prisma.restaurant as Prisma.RestaurantDelegate<DefaultArgs>;
  }

  async createRestaurant(payload: CreateRestaurantDto, include?: Prisma.RestaurantInclude) {
    const restaurant = await this.restaurantPrismaClient.create({
      data: {
        name: payload.name,
        address: payload.address,
        phone: payload.phone,
        website: payload.website,
        openConfigId: payload.openConfigId,
      },
      include,
    });
    return restaurant;
  }

  async checkRestaurantById(
    id: number,
    additionalArgs?: Partial<Prisma.RestaurantFindFirstArgs<DefaultArgs>>,
  ) {
    const { where: additionalWhere, ...rest } = additionalArgs || {};
    const restaurant = await this.restaurantPrismaClient.findFirst(
      merge(
        {
          where: {
            AND: [{ id }, additionalWhere].filter(
              Boolean,
            ) as Prisma.RestaurantWhereInput,
          },
        },
        rest,
      ),
    );
    if (!restaurant) {
      throw new NotFoundException(
        this.i18n.t('common.errors.notFound', {
          args: { element: this.i18n.t('resource.restaurant') },
        }),
      );
    }
    return restaurant;
  }

  async seedRestaurants(openConfigId: number, count: number = 5) {
    const restaurants: Awaited<ReturnType<typeof this.restaurantPrismaClient.create>>[] = [];
    for (let i = 0; i < count; i++) {
      const restaurant = await this.restaurantPrismaClient.create({
        data: {
          name: faker.company.name() + ' Restaurant',
          address: faker.location.streetAddress({ useFullAddress: true }),
          phone: faker.phone.number(),
          website: faker.internet.url(),
          openConfigId,
        },
      });
      restaurants.push(restaurant);
    }
    this.logger.log(`Seeded ${restaurants.length} restaurants`);
    return restaurants;
  }
}

