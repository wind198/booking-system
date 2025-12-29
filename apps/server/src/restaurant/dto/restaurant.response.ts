import { Restaurant, Table, OpenConfig } from 'generated/prisma';
import { Prisma } from 'generated/prisma';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class RestaurantIncludeResponse implements Record<keyof Prisma.RestaurantInclude, unknown> {
  tables: Table[] = [];

  openConfig: OpenConfig | null = null;

  _count: Prisma.RestaurantCountOutputType = {
    tables: 0,
  };
}

export class RestaurantResponse implements Restaurant, Partial<RestaurantIncludeResponse> {
  @ApiPropertyOptional({ type: [Object], isArray: true })
  tables?: Table[] = [];

  @ApiPropertyOptional({ type: Object })
  openConfig?: OpenConfig | null = null;

  @ApiPropertyOptional({
    type: Object,
    example: { tables: 0 },
  })
  _count?: Prisma.RestaurantCountOutputType = {
    tables: 0,
  };

  @ApiProperty()
  id: number;

  @ApiProperty()
  name: string;

  @ApiProperty()
  address: string;

  @ApiPropertyOptional()
  phone: string | null;

  @ApiPropertyOptional()
  website: string | null;

  @ApiProperty()
  openConfigId: number;
}

