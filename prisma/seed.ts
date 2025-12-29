import { PrismaClient, Restaurant, Table } from 'generated/prisma';
import { faker } from '@faker-js/faker';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seeding...');

  // Seed OpenConfig (only 1 config)
  console.log('📅 Seeding OpenConfig...');
  const openConfig = await prisma.openConfig.create({
    data: {
      openTime: new Date('2024-01-01T09:00:00Z'), // 9 AM
      closeTime: new Date('2024-01-01T22:00:00Z'), // 10 PM
      closeDates: ['2024-12-25', '2024-01-01'], // Christmas and New Year
    },
  });
  console.log(`✅ Created OpenConfig with ID: ${openConfig.id}`);

  // Seed Restaurants (multiple)
  console.log('🍽️  Seeding Restaurants...');
  const restaurantCount = 5;
  const restaurants: Restaurant[] = [];
  for (let i = 0; i < restaurantCount; i++) {
    const restaurant = await prisma.restaurant.create({
      data: {
        name: faker.company.name() + ' Restaurant',
        address: faker.location.streetAddress({ useFullAddress: true }),
        phone: faker.phone.number(),
        website: faker.internet.url(),
        openConfigId: openConfig.id,
      },
    });
    restaurants.push(restaurant);
    console.log(`  ✅ Created restaurant: ${restaurant.name} (ID: ${restaurant.id})`);
  }
  console.log(`✅ Created ${restaurants.length} restaurants`);

  // Seed Tables (multiple - 5 tables per restaurant)
  console.log('🪑 Seeding Tables...');
  const tablesPerRestaurant = 5;
  const tables: Table[] = [];
  for (const restaurant of restaurants) {
    for (let i = 1; i <= tablesPerRestaurant; i++) {
      const table = await prisma.table.create({
        data: {
          restaurantId: restaurant.id,
          number: i,
          capacity: faker.number.int({ min: 2, max: 8 }),
        },
      });
      tables.push(table);
    }
    console.log(`  ✅ Created ${tablesPerRestaurant} tables for ${restaurant.name}`);
  }
  console.log(`✅ Created ${tables.length} tables`);


  console.log('\n✨ Seeding completed successfully!');
  console.log(`📊 Summary:`);
  console.log(`   - OpenConfig: 1`);
  console.log(`   - Restaurants: ${restaurants.length}`);
  console.log(`   - Tables: ${tables.length}`);
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

