import { CreateTableDto } from '@app/server/table/dto/create-table.dto';
import { PartialType } from '@nestjs/swagger';

export class UpdateTableDto extends PartialType(CreateTableDto) {}

