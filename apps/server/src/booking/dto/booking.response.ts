import { $Enums, Booking, Table } from 'generated/prisma';
import { Prisma } from 'generated/prisma';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class BookingIncludeResponse implements Record<keyof Prisma.BookingInclude, unknown> {
  table: Table | null = null;
}

export class BookingResponse implements Booking, Partial<BookingIncludeResponse> {
  @ApiProperty({ enum: $Enums.BookingStatus })
  status: $Enums.BookingStatus;

  @ApiPropertyOptional({ type: Object })
  table?: Table | null = null;

  @ApiProperty()
  id: number;

  @ApiProperty()
  startDateTime: Date;

  @ApiProperty()
  endDateTime: Date;

  @ApiProperty()
  tableId: number;
}

