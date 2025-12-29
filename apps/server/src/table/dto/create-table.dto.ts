import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsInt, Min } from 'class-validator';

export class CreateTableDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsInt()
  restaurantId: number;

  @ApiProperty()
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  number: number;

  @ApiProperty()
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  capacity: number;
}

