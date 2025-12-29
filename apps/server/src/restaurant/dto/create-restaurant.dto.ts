import { SHORT_STRING_MAX_LENGTH, LONG_STRING_MAX_LENGTH } from '@app/server/common/constants/rules';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsInt, MaxLength, IsOptional } from 'class-validator';

export class CreateRestaurantDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  @MaxLength(SHORT_STRING_MAX_LENGTH)
  name: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  @MaxLength(LONG_STRING_MAX_LENGTH)
  address: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(SHORT_STRING_MAX_LENGTH)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LONG_STRING_MAX_LENGTH)
  website?: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsInt()
  openConfigId: number;
}

