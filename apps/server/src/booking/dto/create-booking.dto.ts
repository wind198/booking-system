import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsInt, IsDateString } from 'class-validator';

export class CreateBookingDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsDateString()
  startDateTime: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsDateString()
  endDateTime: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsInt()
  tableId: number;
}

