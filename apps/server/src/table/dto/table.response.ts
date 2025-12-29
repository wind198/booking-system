import { Table, Restaurant, Booking } from 'generated/prisma';
import { Prisma } from 'generated/prisma';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class TableIncludeResponse implements Record<keyof Prisma.TableInclude, unknown> {
  restaurant: Restaurant | null = null;

  bookings: Booking[] = [];

  _count: Prisma.TableCountOutputType = {
    bookings: 0,
  };
}

export class TableResponse implements Table, Partial<TableIncludeResponse> {
  @ApiPropertyOptional({ type: Object })
  restaurant?: Restaurant | null = null;

  @ApiPropertyOptional({ type: [Object], isArray: true })
  bookings?: Booking[] = [];

  @ApiPropertyOptional({
    type: Object,
    example: { bookings: 0 },
  })
  _count?: Prisma.TableCountOutputType = {
    bookings: 0,
  };

  @ApiProperty()
  id: number;

  @ApiProperty()
  restaurantId: number;

  @ApiProperty()
  number: number;

  @ApiProperty()
  capacity: number;
}

