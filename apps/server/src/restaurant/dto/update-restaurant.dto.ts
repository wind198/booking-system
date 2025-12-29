import { CreateRestaurantDto } from '@app/server/restaurant/dto/create-restaurant.dto';
import { PartialType } from '@nestjs/swagger';

export class UpdateRestaurantDto extends PartialType(CreateRestaurantDto) {}

