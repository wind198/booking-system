import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AppModule } from '@app/server/app.module';
import { BookingService } from '@app/server/booking/booking.service';
import { BookingStatus } from 'generated/prisma';
import { getTestApp } from '@app/server/common/helpers/testing';
import { PrismaService } from '@app/prisma';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { RedisService } from '@app/server/common/redis/redis.service';

describe('BookingService (integration)', () => {
  jest.setTimeout(60000); // Increased timeout for performance tests
  let app: INestApplication;
  let bookingService: BookingService;
  let prismaService: PrismaService;
  let redisService: RedisService;

  beforeAll(async () => {
    const testingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = await getTestApp(testingModule);

    bookingService = app.get<BookingService>(BookingService);
    prismaService = app.get<PrismaService>(PrismaService);
    redisService = app.get<RedisService>(RedisService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    // Clean up before each test
    await prismaService.booking.deleteMany();
    await prismaService.table.deleteMany();
    await prismaService.restaurant.deleteMany();
    await prismaService.openConfig.deleteMany();
    
    // Clear Redis cache
    const redisClient = redisService.getClient();
    const keys = await redisClient.keys('booking-status:*');
    const lockKeys = await redisClient.keys('lock:*');
    if (keys.length > 0) {
      await redisClient.del(...keys);
    }
    if (lockKeys.length > 0) {
      await redisClient.del(...lockKeys);
    }
  });

  // Helper function to create OpenConfig
  const mockOpenConfig = async () => {
    return await prismaService.openConfig.create({
      data: {
        openTime: new Date('2024-01-01T09:00:00Z'),
        closeTime: new Date('2024-01-01T22:00:00Z'),
        closeDates: [],
      },
    });
  };

  // Helper function to create Restaurant
  const mockRestaurant = async (openConfigId: number) => {
    return await prismaService.restaurant.create({
      data: {
        name: 'Test Restaurant',
        address: '123 Test Street',
        phone: '123-456-7890',
        website: 'https://test.com',
        openConfigId,
      },
    });
  };

  // Helper function to create Table
  const mockTable = async (restaurantId: number, number: number = 1) => {
    return await prismaService.table.create({
      data: {
        restaurantId,
        number,
        capacity: 4,
      },
    });
  };

  // Helper function to create Booking
  const mockBooking = async (
    tableId: number,
    status: BookingStatus = BookingStatus.PENDING,
  ) => {
    return await prismaService.booking.create({
      data: {
        tableId,
        startDateTime: new Date(),
        status,
      },
    });
  };

  describe('addPendingBooking', () => {
    it('should successfully create a pending booking when table is available', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);

      // Act
      const booking = await bookingService.addPendingBooking(table.id);

      // Assert
      expect(booking).toMatchObject({
        id: expect.any(Number),
        tableId: table.id,
        status: BookingStatus.PENDING,
        startDateTime: expect.any(Date),
      });

      // Verify booking was created in database
      const createdBooking = await prismaService.booking.findUnique({
        where: { id: booking.id },
      });
      expect(createdBooking).toBeDefined();
      expect(createdBooking?.status).toBe(BookingStatus.PENDING);
    });

    it('should throw NotFoundException when table does not exist', async () => {
      // Arrange
      const nonExistentTableId = 99999;

      // Act & Assert
      await expect(
        bookingService.addPendingBooking(nonExistentTableId),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ConflictException when table has a PENDING booking', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);
      await mockBooking(table.id, BookingStatus.PENDING);

      // Act & Assert
      await expect(
        bookingService.addPendingBooking(table.id),
      ).rejects.toThrow(ConflictException);
      await expect(
        bookingService.addPendingBooking(table.id),
      ).rejects.toThrow('Table is already booked');
    });

    it('should throw ConflictException when table has a CONFIRMED booking', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);
      await mockBooking(table.id, BookingStatus.CONFIRMED);

      // Act & Assert
      await expect(
        bookingService.addPendingBooking(table.id),
      ).rejects.toThrow(ConflictException);
      await expect(
        bookingService.addPendingBooking(table.id),
      ).rejects.toThrow('Table is already booked');
    });


    it('should allow booking when table has EXPIRED booking', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);
      await mockBooking(table.id, BookingStatus.EXPIRED);

      // Act
      const booking = await bookingService.addPendingBooking(table.id);

      // Assert
      expect(booking).toMatchObject({
        id: expect.any(Number),
        tableId: table.id,
        status: BookingStatus.PENDING,
      });
    });

    it('should allow booking when table has CANCELLED booking', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);
      await mockBooking(table.id, BookingStatus.CANCELLED);

      // Act
      const booking = await bookingService.addPendingBooking(table.id);

      // Assert
      expect(booking).toMatchObject({
        id: expect.any(Number),
        tableId: table.id,
        status: BookingStatus.PENDING,
      });
    });

    it('should handle concurrent booking requests with SELECT FOR UPDATE', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);

      // Act: Try to create multiple bookings concurrently
      const promises = [
        bookingService.addPendingBooking(table.id),
        bookingService.addPendingBooking(table.id),
        bookingService.addPendingBooking(table.id),
      ];

      const results = await Promise.allSettled(promises);

      // Assert: Only one should succeed, others should fail with ConflictException
      const successful = results.filter(
        (r) => r.status === 'fulfilled',
      ).length;
      const failed = results.filter(
        (r) =>
          r.status === 'rejected' &&
          r.reason instanceof ConflictException,
      ).length;

      expect(successful).toBe(1);
      expect(failed).toBe(2);

      // Verify only one booking was created
      const bookings = await prismaService.booking.findMany({
        where: { tableId: table.id },
      });
      expect(bookings).toHaveLength(1);
      expect(bookings[0].status).toBe(BookingStatus.PENDING);
    });

    it('should check for multiple conflicting bookings', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);
      
      // Create multiple conflicting bookings
      await mockBooking(table.id, BookingStatus.PENDING);
      await mockBooking(table.id, BookingStatus.CONFIRMED);
      await mockBooking(table.id, BookingStatus.COMPLETED);

      // Act & Assert
      await expect(
        bookingService.addPendingBooking(table.id),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('addPendingBookingWithRedisLock', () => {
    it('should successfully create a pending booking when table is available', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);

      // Act
      const booking = await bookingService.addPendingBookingWithRedisLock(
        table.id,
      );

      // Assert
      expect(booking).toMatchObject({
        id: expect.any(Number),
        tableId: table.id,
        status: BookingStatus.PENDING,
        startDateTime: expect.any(Date),
      });

      // Verify booking was created in database
      const createdBooking = await prismaService.booking.findUnique({
        where: { id: booking.id },
      });
      expect(createdBooking).toBeDefined();
      expect(createdBooking?.status).toBe(BookingStatus.PENDING);
    });

    it('should throw NotFoundException when table does not exist', async () => {
      // Arrange
      const nonExistentTableId = 99999;

      // Act & Assert
      await expect(
        bookingService.addPendingBookingWithRedisLock(nonExistentTableId),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ConflictException when table has a PENDING booking', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);
      await mockBooking(table.id, BookingStatus.PENDING);

      // Act & Assert
      await expect(
        bookingService.addPendingBookingWithRedisLock(table.id),
      ).rejects.toThrow(ConflictException);
      await expect(
        bookingService.addPendingBookingWithRedisLock(table.id),
      ).rejects.toThrow('Table is already booked');
    });

    it('should throw ConflictException when table has a CONFIRMED booking', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);
      await mockBooking(table.id, BookingStatus.CONFIRMED);

      // Act & Assert
      await expect(
        bookingService.addPendingBookingWithRedisLock(table.id),
      ).rejects.toThrow(ConflictException);
      await expect(
        bookingService.addPendingBookingWithRedisLock(table.id),
      ).rejects.toThrow('Table is already booked');
    });

    it('should allow booking when table has EXPIRED booking', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);
      await mockBooking(table.id, BookingStatus.EXPIRED);

      // Act
      const booking = await bookingService.addPendingBookingWithRedisLock(
        table.id,
      );

      // Assert
      expect(booking).toMatchObject({
        id: expect.any(Number),
        tableId: table.id,
        status: BookingStatus.PENDING,
      });
    });

    it('should allow booking when table has CANCELLED booking', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);
      await mockBooking(table.id, BookingStatus.CANCELLED);

      // Act
      const booking = await bookingService.addPendingBookingWithRedisLock(
        table.id,
      );

      // Assert
      expect(booking).toMatchObject({
        id: expect.any(Number),
        tableId: table.id,
        status: BookingStatus.PENDING,
      });
    });

    it('should handle concurrent booking requests with Redis lock', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);

      // Act: Try to create multiple bookings concurrently
      const promises = [
        bookingService.addPendingBookingWithRedisLock(table.id),
        bookingService.addPendingBookingWithRedisLock(table.id),
        bookingService.addPendingBookingWithRedisLock(table.id),
        bookingService.addPendingBookingWithRedisLock(table.id),
        bookingService.addPendingBookingWithRedisLock(table.id),
      ];

      const results = await Promise.allSettled(promises);

      // Assert: Only one should succeed, others should fail with ConflictException
      const successful = results.filter(
        (r) => r.status === 'fulfilled',
      ).length;
      const failed = results.filter(
        (r) =>
          r.status === 'rejected' &&
          (r.reason instanceof ConflictException ||
            r.reason?.message?.includes('already booked')),
      ).length;

      expect(successful).toBe(1);
      expect(failed).toBe(4);

      // Verify only one booking was created
      const bookings = await prismaService.booking.findMany({
        where: { tableId: table.id },
      });
      expect(bookings).toHaveLength(1);
      expect(bookings[0].status).toBe(BookingStatus.PENDING);
    });

    it('should update Redis cache after creating booking', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table = await mockTable(restaurant.id);

      // Act
      await bookingService.addPendingBookingWithRedisLock(table.id);

      // Assert: Check Redis cache was updated
      const redisKey = `booking-status:table:${table.id}`;
      const cachedValue = await redisService.get<boolean>(redisKey);
      expect(cachedValue).toBe(true);
    });
  });

  describe('Performance Comparison', () => {
    it('should compare lock acquisition time for single request', async () => {
      // Arrange
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);
      const table1 = await mockTable(restaurant.id, 1);
      const table2 = await mockTable(restaurant.id, 2);

      // Measure PostgreSQL lock acquisition time (SELECT FOR UPDATE)
      const pgLockStart = Date.now();
      await prismaService.$transaction(async (tx) => {
        await tx.$queryRaw<Array<{ id: number }>>`
          SELECT id FROM "Table" WHERE id = ${table1.id} FOR UPDATE
        `;
      });
      const pgLockTime = Date.now() - pgLockStart;

      // Measure Redis lock acquisition time
      const lockKey = `lock:booking-lock:table:${table2.id}`;
      const lockValue = `${Date.now()}-${Math.random()}`;
      const redisLockStart = Date.now();
      await redisService.acquireLock(lockKey, lockValue, 5);
      const redisLockTime = Date.now() - redisLockStart;

      // Clean up
      await redisService.releaseLock(lockKey, lockValue);

      console.log('\n📊 Lock Acquisition Time Comparison (Single Request):');
      console.log(`PostgreSQL Lock Time: ${pgLockTime}ms`);
      console.log(`Redis Lock Time: ${redisLockTime}ms`);
      console.log(
        `Difference: ${Math.abs(pgLockTime - redisLockTime)}ms (${
          pgLockTime > redisLockTime ? 'Redis faster' : 'PostgreSQL faster'
        })`,
      );

      expect(pgLockTime).toBeGreaterThan(0);
      expect(redisLockTime).toBeGreaterThan(0);
    });

    it('should compare total time for 100 concurrent requests', async () => {
      // Arrange
      const concurrency = 1000;
      const openConfig = await mockOpenConfig();
      const restaurant = await mockRestaurant(openConfig.id);

      // Test PostgreSQL version with 100 concurrent requests on same table
      const pgTable = await mockTable(restaurant.id, 1000);

      const pgStart = Date.now();
      const pgPromises = Array(concurrency)
        .fill(null)
        .map(() =>
          bookingService.addPendingBooking(pgTable.id).catch(() => {
            // Expected to fail for most requests due to concurrency
          }),
        );
      await Promise.allSettled(pgPromises);
      const pgTotalTime = Date.now() - pgStart;

      // Count successful bookings
      const pgBookings = await prismaService.booking.findMany({
        where: { tableId: pgTable.id },
      });

      // Clean up
      await prismaService.booking.deleteMany();
      await prismaService.table.deleteMany();

      // Test Redis version with 100 concurrent requests on same table
      const redisTable = await mockTable(restaurant.id, 2000);

      const redisStart = Date.now();
      const redisPromises = Array(concurrency)
        .fill(null)
        .map(() =>
          bookingService.addPendingBookingWithRedisLock(redisTable.id).catch(() => {
            // Expected to fail for most requests due to concurrency
          }),
        );
      await Promise.allSettled(redisPromises);
      const redisTotalTime = Date.now() - redisStart;

      // Count successful bookings
      const redisBookings = await prismaService.booking.findMany({
        where: { tableId: redisTable.id },
      });

      console.log('\n📊 Total Time Comparison (100 Concurrent Requests):');
      console.log(`PostgreSQL Lock:`);
      console.log(`  Total Time: ${pgTotalTime}ms`);
      console.log(`  Successful Bookings: ${pgBookings.length}`);
      console.log(`  Failed Bookings: ${concurrency - pgBookings.length}`);
      console.log(
        `  Avg Time per Request: ${(pgTotalTime / concurrency).toFixed(2)}ms`,
      );
      console.log(`Redis Lock:`);
      console.log(`  Total Time: ${redisTotalTime}ms`);
      console.log(`  Successful Bookings: ${redisBookings.length}`);
      console.log(`  Failed Bookings: ${concurrency - redisBookings.length}`);
      console.log(
        `  Avg Time per Request: ${(redisTotalTime / concurrency).toFixed(2)}ms`,
      );
      console.log(
        `\nPerformance Difference: ${Math.abs(pgTotalTime - redisTotalTime)}ms (${
          pgTotalTime > redisTotalTime ? 'Redis faster' : 'PostgreSQL faster'
        })`,
      );
      console.log(
        `Speed Ratio: ${(Math.max(pgTotalTime, redisTotalTime) / Math.min(pgTotalTime, redisTotalTime)).toFixed(2)}x`,
      );

      // Both should handle concurrency correctly (only 1 should succeed)
      expect(pgBookings.length).toBe(1);
      expect(redisBookings.length).toBe(1);
      expect(pgTotalTime).toBeGreaterThan(0);
      expect(redisTotalTime).toBeGreaterThan(0);
    });
  });
});

