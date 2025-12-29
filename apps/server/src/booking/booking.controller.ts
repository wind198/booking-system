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
import { BookingService } from './booking.service';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { ResourceController } from '@app/server/common/controllers/resource.controller';
import { BookingResponse } from '@app/server/booking/dto/booking.response';
import { CreateBookingDto } from '@app/server/booking/dto/create-booking.dto';
import { UpdateBookingDto } from '@app/server/booking/dto/update-booking.dto';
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

@ApiTags('Bookings')
@Controller('bookings')
export class BookingController
  extends ResourceController<BookingResponse, CreateBookingDto, UpdateBookingDto>
  implements OnModuleInit
{
  constructor(
    private readonly bookingService: BookingService,
    private readonly i18n: I18nService,
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly winstonLogger: WinstonLogger,
  ) {
    super(winstonLogger);
  }

  onModuleInit() {
    this.logger.log(
      'BookingController initialized',
      { foo: 'bar' },
      { bar: 'baz' },
    );
  }

  canInclude(include: string): boolean {
    return ['Table'].includes(include);
  }

  canCount(_count: string): boolean {
    return false;
  }

  protected searchableFields: string[] = [
    'id',
  ];

  @ApiResponse({ type: createPaginatedResponseDto(BookingResponse) })
  @Get()
  async getList(
    @QsQuery(GetListQuery)
    query: GetListQuery,
  ): Promise<IPaginatedData<BookingResponse>> {
    const filters: Prisma.BookingWhereInput | undefined =
      parseQsQueryToPrismaWhere(query.filters, this.searchableFields);
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    const data = await this.bookingService.bookingPrismaClient.findMany({
      where: filters,
      orderBy: parseSortToPrismaOrderBy(query.sort),
      include,
      ...parseSkipLimitFromPagination(query.pagination),
    });
    const total = await this.bookingService.bookingPrismaClient.count({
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

  @ApiResponse({ type: createMultiItemsResponseDto(BookingResponse) })
  @Get('many')
  async getManyByIds(
    @Body() ids: number[],
    @QsQuery(GetManyIdsQuery) query: GetManyIdsQuery,
  ): Promise<IMultiItemsData<BookingResponse>> {
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    const data = await this.bookingService.bookingPrismaClient.findMany({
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
    const booking = await this.bookingService.checkBookingById(id);
    return { data: getFieldWithFallbacks(booking, this.searchableFields) };
  }

  @ApiResponse({ type: createSingleItemResponseDto(BookingResponse) })
  @Get(':id')
  async getById(
    @Param('id', new ParseIntPipe()) id: number,
    @QsQuery(GetOneIdQuery) query: GetOneIdQuery,
  ): Promise<ISingleItemData<BookingResponse>> {
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    const data = await this.bookingService.checkBookingById(id, {
      include,
    });
    return {
      data: data as BookingResponse,
    };
  }

  @ApiResponse({ type: createSingleItemResponseDto(BookingResponse) })
  @Post()
  async create(
    @Body() data: CreateBookingDto,
    @QsQuery(GetOneIdQuery) query: GetOneIdQuery,
  ): Promise<ISingleItemData<BookingResponse>> {
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    const booking = await this.bookingService.createBooking(data, include);
    return {
      data: booking,
    };
  }

  @ApiResponse({ type: createSingleItemResponseDto(BookingResponse) })
  @Put(':id')
  async update(
    @Param('id', new ParseIntPipe()) id: number,
    @Body() data: UpdateBookingDto,
    @QsQuery(GetOneIdQuery) query: GetOneIdQuery,
  ): Promise<ISingleItemData<BookingResponse>> {
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );
    await this.bookingService.checkBookingById(id);
    const updateData: any = { ...data };
    if (data.startDateTime) {
      updateData.startDateTime = new Date(data.startDateTime);
    }
    if (data.endDateTime) {
      updateData.endDateTime = new Date(data.endDateTime);
    }
    const updatedBooking = await this.bookingService.bookingPrismaClient.update({
      where: { id },
      data: updateData,
      include,
    });
    return {
      data: updatedBooking,
    };
  }

  @ApiResponse({ type: createSingleItemResponseDto(BookingResponse) })
  @Delete(':id')
  async delete(
    @Param('id', new ParseIntPipe()) id: number,
    @QsQuery(GetOneIdQuery) query: GetOneIdQuery,
  ): Promise<ISingleItemData<BookingResponse>> {
    await this.bookingService.checkBookingById(id);
    const include = this.buildPrismaInclude(
      query.populate || [],
      query.count || [],
    );

    const result = await this.bookingService.bookingPrismaClient.delete({
      where: { id },
      include,
    });
    return {
      data: result,
    };
  }
}

