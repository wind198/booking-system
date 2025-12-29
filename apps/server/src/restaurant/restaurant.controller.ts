import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  OnModuleInit,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { RestaurantService } from './restaurant.service';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { ResourceController } from '@app/server/common/controllers/resource.controller';
import { RestaurantResponse } from '@app/server/restaurant/dto/restaurant.response';
import { CreateRestaurantDto } from '@app/server/restaurant/dto/create-restaurant.dto';
import { UpdateRestaurantDto } from '@app/server/restaurant/dto/update-restaurant.dto';
import { GetListQuery } from '@app/server/common/class-validators/get-list-query.dto';
import { GetOneIdQuery } from '@app/server/common/class-validators/get-one-id-query.dto';
import { IPaginatedData } from '@app/server/common/types/paginated-data';
import { ISingleItemData } from '@app/server/common/types/single-item-data';
import { QsQuery } from '@app/server/common/decorators/qs-query.decorator';
import { createSingleItemResponseDto } from '@app/server/common/types/swagger/single-item-reponse';
import { createPaginatedResponseDto } from '@app/server/common/types/swagger/paginated-response';
import { Prisma } from 'generated/prisma';
import {
  parseQsQueryToPrismaWhere,
  parseSkipLimitFromPagination,
  parseSortToPrismaOrderBy,
} from '@app/server/common/helpers/parsers';
import { I18nService } from 'nestjs-i18n';
import { WINSTON_MODULE_PROVIDER, WinstonLogger } from 'nest-winston';
import { GetManyIdsQuery } from '@app/server/common/class-validators/get-many-ids-query.dto';
import { IMultiItemsData } from '@app/server/common/types/multi-items-data';
import { createMultiItemsResponseDto } from '@app/server/common/types/swagger/multi-items-response';
import { getFieldWithFallbacks } from '@app/server/common/helpers/others';

@ApiTags('Restaurants')
@Controller('restaurants')
export class RestaurantController
  extends ResourceController<RestaurantResponse, CreateRestaurantDto, UpdateRestaurantDto>
  implements OnModuleInit
{
  constructor(
    private readonly restaurantService: RestaurantService,
    private readonly i18n: I18nService,
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly winstonLogger: WinstonLogger,
  ) {
    super(winstonLogger);
  }

  onModuleInit() {
    this.logger.log(
      'RestaurantController initialized',
      { foo: 'bar' },
      { bar: 'baz' },
    );
  }

  canInclude(include: string): boolean {
    return ['Table', 'OpenConfig'].includes(include);
  }

  canCount(count: string): boolean {
    return ['Table'].includes(count);
  }

  protected searchableFields: string[] = [
    'name',
    'address',
    'id',
  ];

  @ApiResponse({ type: createPaginatedResponseDto(RestaurantResponse) })
  @Get()
  async getList(
    @QsQuery(GetListQuery)
    query: GetListQuery,
  ): Promise<IPaginatedData<RestaurantResponse>> {
    const filters: Prisma.RestaurantWhereInput | undefined =
      parseQsQueryToPrismaWhere(query.filters, this.searchableFields);
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    const data = await this.restaurantService.restaurantPrismaClient.findMany({
      where: filters,
      orderBy: parseSortToPrismaOrderBy(query.sort),
      include,
      ...parseSkipLimitFromPagination(query.pagination),
    });
    const total = await this.restaurantService.restaurantPrismaClient.count({
      where: filters,
    });
    return {
      data: data,
      pagination: {
        total,
        page: query.pagination.page,
        pageSize: query.pagination.pageSize,
      },
    };
  }

  @ApiResponse({ type: createMultiItemsResponseDto(RestaurantResponse) })
  @Get('many')
  async getManyByIds(
    @Body() ids: number[],
    @QsQuery(GetManyIdsQuery) query: GetManyIdsQuery,
  ): Promise<IMultiItemsData<RestaurantResponse>> {
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    const data = await this.restaurantService.restaurantPrismaClient.findMany({
      where: { id: { in: ids } },
      include,
    });
    return { data: data };
  }

  @ApiResponse({ type: createSingleItemResponseDto(String) })
  @Get(':id/representation')
  async getRepresentation(
    @Param('id', new ParseIntPipe()) id: number,
  ): Promise<ISingleItemData<string>> {
    const restaurant = await this.restaurantService.checkRestaurantById(id);
    return { data: getFieldWithFallbacks(restaurant, this.searchableFields) };
  }

  @ApiResponse({ type: createSingleItemResponseDto(RestaurantResponse) })
  @Get(':id')
  async getById(
    @Param('id', new ParseIntPipe()) id: number,
    @QsQuery(GetOneIdQuery) query: GetOneIdQuery,
  ): Promise<ISingleItemData<RestaurantResponse>> {
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    const data = await this.restaurantService.checkRestaurantById(id, {
      include,
    });
    return {
      data: data as RestaurantResponse,
    };
  }

  @ApiResponse({ type: createSingleItemResponseDto(RestaurantResponse) })
  @Post()
  async create(
    @Body() data: CreateRestaurantDto,
    @QsQuery(GetOneIdQuery) query: GetOneIdQuery,
  ): Promise<ISingleItemData<RestaurantResponse>> {
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    const restaurant = await this.restaurantService.createRestaurant(data, include);
    return {
      data: restaurant,
    };
  }

  @ApiResponse({ type: createSingleItemResponseDto(RestaurantResponse) })
  @Put(':id')
  async update(
    @Param('id', new ParseIntPipe()) id: number,
    @Body() data: UpdateRestaurantDto,
    @QsQuery(GetOneIdQuery) query: GetOneIdQuery,
  ): Promise<ISingleItemData<RestaurantResponse>> {
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    await this.restaurantService.checkRestaurantById(id);
    const updatedRestaurant = await this.restaurantService.restaurantPrismaClient.update({
      where: { id },
      data,
      include,
    });
    return {
      data: updatedRestaurant,
    };
  }

  @ApiResponse({ type: createSingleItemResponseDto(RestaurantResponse) })
  @Delete(':id')
  async delete(
    @Param('id', new ParseIntPipe()) id: number,
    @QsQuery(GetOneIdQuery) query: GetOneIdQuery,
  ): Promise<ISingleItemData<RestaurantResponse>> {
    await this.restaurantService.checkRestaurantById(id);
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );

    const result = await this.restaurantService.restaurantPrismaClient.delete({
      where: { id },
      include,
    });
    return {
      data: result,
    };
  }
}

