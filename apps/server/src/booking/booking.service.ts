import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DefaultArgs } from 'generated/prisma/runtime/library';
import { PrismaService } from '@app/prisma';
import { BookingStatus, Prisma } from 'generated/prisma';
import { I18nService } from 'nestjs-i18n';
import { WithLogger } from '@app/server/common/providers/WithLogger';
import { WINSTON_MODULE_PROVIDER, WinstonLogger } from 'nest-winston';
import { CreateBookingDto } from '@app/server/booking/dto/create-booking.dto';
import { merge } from 'lodash';
import { RedisService } from '@app/server/common/redis/redis.service';

@Injectable()
export class BookingService extends WithLogger {
  bookingPrismaClient: Prisma.BookingDelegate<DefaultArgs>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly i18n: I18nService,
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly winstonLogger: WinstonLogger,
    private readonly redisService: RedisService,
  ) {
    super(winstonLogger);
    this.bookingPrismaClient = this.prisma
      .booking as Prisma.BookingDelegate<DefaultArgs>;
  }

  async createBooking(
    payload: CreateBookingDto,
    include?: Prisma.BookingInclude,
  ) {
    const booking = await this.bookingPrismaClient.create({
      data: {
        startDateTime: new Date(payload.startDateTime),
        status: BookingStatus.PENDING,
        tableId: payload.tableId,
      },
      include,
    });
    return booking;
  }

  async checkBookingById(
    id: number,
    additionalArgs?: Partial<Prisma.BookingFindFirstArgs<DefaultArgs>>,
  ) {
    const { where: additionalWhere, ...rest } = additionalArgs || {};
    const booking = await this.bookingPrismaClient.findFirst(
      merge(
        {
          where: {
            AND: [{ id }, additionalWhere].filter(
              Boolean,
            ) as Prisma.BookingWhereInput,
          },
        },
        rest,
      ),
    );
    if (!booking) {
      throw new NotFoundException(
        this.i18n.t('common.errors.notFound', {
          args: { element: this.i18n.t('resource.booking') },
        }),
      );
    }
    return booking;
  }

  async addPendingBooking(tableId: number) {
    // Use SELECT FOR UPDATE to acquire the table lock and ensure atomicity
    return await this.prisma.$transaction(async (tx) => {
      // Lock the table row using SELECT FOR UPDATE
      const table = await tx.$queryRaw<Array<{ id: number }>>`
        SELECT id FROM "Table" WHERE id = ${tableId} FOR UPDATE
      `;

      if (!table || table.length === 0) {
        throw new NotFoundException(
          this.i18n.t('common.errors.notFound', {
            args: { element: this.i18n.t('resource.table') },
          }),
        );
      }

      // Check for existing bookings with status PENDING, CONFIRMED, or COMPLETED
      const conflictingBookings = await tx.booking.findMany({
        where: {
          tableId,
          status: {
            in: [
              BookingStatus.PENDING,
              BookingStatus.CONFIRMED,
            ],
          },
        },
      });

      if (conflictingBookings.length > 0) {
        throw new ConflictException(
          'Table is already booked',
        );
      }

      // Create the pending booking
      const booking = await tx.booking.create({
        data: {
          tableId,
          startDateTime: new Date(),
          status: BookingStatus.PENDING,
        },
      });

      return booking;
    });
  }

  /**
   * Alternative version using Redis distributed locking instead of PostgreSQL row-level locks
   * This version can improve performance in high-concurrency scenarios by:
   * 1. Reducing database lock contention
   * 2. Allowing faster lock acquisition (Redis is typically faster than PostgreSQL for simple operations)
   * 3. Supporting distributed systems where multiple application instances need to coordinate
   *
   * The lock is explicitly released immediately after the database transaction commits,
   * minimizing lock hold time and improving concurrency.
   *
   * @param tableId - The ID of the table to book
   * @returns The created booking
   */
  async addPendingBookingWithRedisLock(tableId: number) {
    const tableBookingStatus = await this.getTableBookingStatus(tableId);
    if(tableBookingStatus) {
      throw new ConflictException('Table is already booked');
    }

    const lockKey = `booking-lock:table:${tableId}`;
    const lockTtl = 5; // seconds - safety net in case of process crash
    const lockValue = `${Date.now()}-${Math.random()}`;
    const fullLockKey = `lock:${lockKey}`;

    // Try to acquire lock with retries
    const maxRetries = 10;
    const retryDelay = 100; // ms
    let acquired = false;

    for (let i = 0; i < maxRetries; i++) {
      acquired = await this.redisService.acquireLock(
        fullLockKey,
        lockValue,
        lockTtl,
      );
      if (acquired) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, retryDelay));
    }

    if (!acquired) {
      throw new Error(`Failed to acquire lock for table: ${tableId}`);
    }

    try {
      // Execute database operations in a transaction
      const booking = await this.prisma.$transaction(async (tx) => {
        // Check if table exists
        const table = await tx.table.findUnique({
          where: { id: tableId },
        });

        if (!table) {
          throw new NotFoundException(
            this.i18n.t('common.errors.notFound', {
              args: { element: this.i18n.t('resource.table') },
            }),
          );
        }

        // Check for existing bookings with status PENDING, CONFIRMED, or COMPLETED
        const conflictingBookings = await tx.booking.findMany({
          where: {
            tableId,
            status: {
              in: [
                BookingStatus.PENDING,
                BookingStatus.CONFIRMED,
              ],
            },
          },
        });

        if (conflictingBookings.length > 0) {
          throw new ConflictException('Table is already booked');
        }

        // Create the pending booking
        return await tx.booking.create({
          data: {
            tableId,
            startDateTime: new Date(),
            status: BookingStatus.PENDING,
          },
        });
      });

      // Update Redis cache to reflect that the table is now booked
      const redisKey = `booking-status:table:${tableId}`;
      await this.redisService.set(redisKey, true, 60);

      return booking;
    } finally {
      // Always release the lock, regardless of success or error
      // This ensures we don't leave locks hanging if an exception occurs
      // The lock is released immediately after the transaction commits (on success)
      // or immediately when an error occurs
      await this.redisService.releaseLock(fullLockKey, lockValue);
    }
  }

  async getTableBookingStatus(tableId: number) {
    const redisKey = `booking-status:table:${tableId}`;
    const redisValue = await this.redisService.get<boolean>(redisKey);
  
    if(redisValue!==undefined) {
      return redisValue;
    }

    // FALLBACK TO DB query
    const tableBooking = await this.bookingPrismaClient.findMany({
      where: { tableId, status: {
          in: [
            BookingStatus.PENDING,
            BookingStatus.CONFIRMED,
          ],
        },
      },
    });

    if(tableBooking.length > 0) {
      await this.redisService.set(redisKey, true, 60);
      return true;
    }
    await this.redisService.set(redisKey, false, 60);
    return false;
  }
}
