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
import { TableService } from './table.service';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { ResourceController } from '@app/server/common/controllers/resource.controller';
import { TableResponse } from '@app/server/table/dto/table.response';
import { CreateTableDto } from '@app/server/table/dto/create-table.dto';
import { UpdateTableDto } from '@app/server/table/dto/update-table.dto';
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

@ApiTags('Tables')
@Controller('tables')
export class TableController
  extends ResourceController<TableResponse, CreateTableDto, UpdateTableDto>
  implements OnModuleInit
{
  constructor(
    private readonly tableService: TableService,
    private readonly i18n: I18nService,
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly winstonLogger: WinstonLogger,
  ) {
    super(winstonLogger);
  }

  onModuleInit() {
    this.logger.log(
      'TableController initialized',
      { foo: 'bar' },
      { bar: 'baz' },
    );
  }

  canInclude(include: string): boolean {
    return ['Restaurant', 'Booking'].includes(include);
  }

  canCount(count: string): boolean {
    return ['Booking'].includes(count);
  }

  protected searchableFields: string[] = [
    'number',
    'id',
  ];

  @ApiResponse({ type: createPaginatedResponseDto(TableResponse) })
  @Get()
  async getList(
    @QsQuery(GetListQuery)
    query: GetListQuery,
  ): Promise<IPaginatedData<TableResponse>> {
    const filters: Prisma.TableWhereInput | undefined =
      parseQsQueryToPrismaWhere(query.filters, this.searchableFields);
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    const data = await this.tableService.tablePrismaClient.findMany({
      where: filters,
      orderBy: parseSortToPrismaOrderBy(query.sort),
      include,
      ...parseSkipLimitFromPagination(query.pagination),
    });
    const total = await this.tableService.tablePrismaClient.count({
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

  @ApiResponse({ type: createMultiItemsResponseDto(TableResponse) })
  @Get('many')
  async getManyByIds(
    @Body() ids: number[],
    @QsQuery(GetManyIdsQuery) query: GetManyIdsQuery,
  ): Promise<IMultiItemsData<TableResponse>> {
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    const data = await this.tableService.tablePrismaClient.findMany({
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
    const table = await this.tableService.checkTableById(id);
    return { data: getFieldWithFallbacks(table, this.searchableFields) };
  }

  @ApiResponse({ type: createSingleItemResponseDto(TableResponse) })
  @Get(':id')
  async getById(
    @Param('id', new ParseIntPipe()) id: number,
    @QsQuery(GetOneIdQuery) query: GetOneIdQuery,
  ): Promise<ISingleItemData<TableResponse>> {
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    const data = await this.tableService.checkTableById(id, {
      include,
    });
    return {
      data: data as TableResponse,
    };
  }

  @ApiResponse({ type: createSingleItemResponseDto(TableResponse) })
  @Post()
  async create(
    @Body() data: CreateTableDto,
    @QsQuery(GetOneIdQuery) query: GetOneIdQuery,
  ): Promise<ISingleItemData<TableResponse>> {
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    const table = await this.tableService.createTable(data, include);
    return {
      data: table,
    };
  }

  @ApiResponse({ type: createSingleItemResponseDto(TableResponse) })
  @Put(':id')
  async update(
    @Param('id', new ParseIntPipe()) id: number,
    @Body() data: UpdateTableDto,
    @QsQuery(GetOneIdQuery) query: GetOneIdQuery,
  ): Promise<ISingleItemData<TableResponse>> {
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    await this.tableService.checkTableById(id);
    const updatedTable = await this.tableService.tablePrismaClient.update({
      where: { id },
      data,
      include,
    });
    return {
      data: updatedTable,
    };
  }

  @ApiResponse({ type: createSingleItemResponseDto(TableResponse) })
  @Delete(':id')
  async delete(
    @Param('id', new ParseIntPipe()) id: number,
    @QsQuery(GetOneIdQuery) query: GetOneIdQuery,
  ): Promise<ISingleItemData<TableResponse>> {
    await this.tableService.checkTableById(id);
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );

    const result = await this.tableService.tablePrismaClient.delete({
      where: { id },
      include,
    });
    return {
      data: result,
    };
  }
}

