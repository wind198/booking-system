import { CreateBookingDto } from '@app/server/booking/dto/create-booking.dto';
import { PartialType } from '@nestjs/swagger';

export class UpdateBookingDto extends PartialType(CreateBookingDto) {}

