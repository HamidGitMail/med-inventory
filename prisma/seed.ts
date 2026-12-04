import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEMO_LOGIN = "admin";
const DEMO_PASSWORD = "admin123";
const SUPER_LOGIN = "superadmin";
const SUPER_PASSWORD = "superadmin123";

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // One shop = one tenant. Re-running the seed keeps working because every
  // write below is an upsert on a natural key.
  const shop = await prisma.shop.upsert({
    where: { id: "seed-shop" },
    update: {},
    create: {
      id: "seed-shop",
      name: "Demo Medical Store",
      address: "12 MG Road",
      city: "Pune",
      state: "Maharashtra",
      pin: "411001",
      phone: "020-1234-5678",
      email: "demo@hissaabbook.local",
      greeting: "Welcome back",
      isDistributor: false,
    },
  });

  await prisma.user.upsert({
    where: { loginName: DEMO_LOGIN },
    update: { shopId: shop.id, passwordHash },
    create: {
      shopId: shop.id,
      loginName: DEMO_LOGIN,
      passwordHash,
      displayName: "Shop Owner",
      role: "OWNER",
    },
  });

  await prisma.user.upsert({
    where: { loginName: SUPER_LOGIN },
    update: { shopId: shop.id, passwordHash: await bcrypt.hash(SUPER_PASSWORD, 10), role: "SUPER_ADMIN" },
    create: {
      shopId: shop.id,
      loginName: SUPER_LOGIN,
      passwordHash: await bcrypt.hash(SUPER_PASSWORD, 10),
      displayName: "Super Admin",
      role: "SUPER_ADMIN",
    },
  });

  await prisma.shopSettings.upsert({
    where: { shopId: shop.id },
    update: {},
    create: { shopId: shop.id, settingName: shop.name },
  });

  // Legacy defaults: the old app always created these three groups.
  const defaults = [
    { name: "ALL ITEMS", domain: "ITEM" as const, description: "Every item in the catalogue" },
    { name: "ALL CUSTOMERS", domain: "CUSTOMER" as const, description: "Every customer account" },
    { name: "ALL DISTRIBUTORS", domain: "DISTRIBUTOR" as const, description: "Every distributor account" },
  ];

  for (const group of defaults) {
    await prisma.group.upsert({
      where: {
        shopId_domain_name: { shopId: shop.id, domain: group.domain, name: group.name },
      },
      update: {},
      create: { shopId: shop.id, ...group },
    });
  }

  const itemGroups = [
    { name: "Antibiotics", description: "Bactericidal / bacteriostatic range" },
    { name: "Analgesics", description: "Pain and fever relief" },
    { name: "OTC", description: "Over-the-counter lines" },
  ];

  const groupIds = new Map<string, string>();
  for (const group of itemGroups) {
    const record = await prisma.group.upsert({
      where: {
        shopId_domain_name: { shopId: shop.id, domain: "ITEM", name: group.name },
      },
      update: {},
      create: { shopId: shop.id, domain: "ITEM", ...group },
    });
    groupIds.set(group.name, record.id);
  }

  const items = [
    { name: "Paracetamol 500mg", pack: "1*10", manufacturer: "Cipla", group: "Analgesics", location: "A1" },
    { name: "Amoxicillin 250mg", pack: "1*10", manufacturer: "Sun Pharma", group: "Antibiotics", location: "B2" },
    { name: "Azithromycin 500mg", pack: "1*3", manufacturer: "Alkem", group: "Antibiotics", location: "B3" },
    { name: "Cetirizine 10mg", pack: "1*10", manufacturer: "Dr. Reddy's", group: "OTC", location: "C1" },
    { name: "ORS Powder", pack: "1 sachet", manufacturer: "FDC", group: "OTC", location: "C4" },
  ];

  for (const item of items) {
    await prisma.item.upsert({
      where: { shopId_name: { shopId: shop.id, name: item.name } },
      update: {},
      create: {
        shopId: shop.id,
        name: item.name,
        pack: item.pack,
        manufacturer: item.manufacturer,
        location: item.location,
        groupId: groupIds.get(item.group) ?? null,
        prices: {
          create: {
            shopId: shop.id,
            billDiscount: 0,
            billVat: 12,
            invoiceDiscount: 0,
            invoiceMarkup: 20,
            defaultMrp: 100,
            defaultRate: 80,
          },
        },
      },
    });
  }

  console.log(
    `Seeded shop "${shop.name}" with ${items.length} items. Login: ${DEMO_LOGIN} / ${DEMO_PASSWORD}. Super admin: ${SUPER_LOGIN} / ${SUPER_PASSWORD}`
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
