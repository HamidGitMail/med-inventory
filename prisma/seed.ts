import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEMO_LOGIN = "admin";
const DEMO_PASSWORD = "admin123";
const SUPER_LOGIN = "superadmin";
const SUPER_PASSWORD = "superadmin123";

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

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

  // Create system roles for the shop (idempotent via unique constraint)
  const ownerRoleId = `role_owner_${shop.id}`;
  const managerRoleId = `role_manager_${shop.id}`;
  const staffRoleId = `role_staff_${shop.id}`;

  for (const role of [
    { id: ownerRoleId, name: "Owner", description: "Full access to all modules" },
    { id: managerRoleId, name: "Manager", description: "Full access except user management" },
    { id: staffRoleId, name: "Staff", description: "Sales person: invoices, credit notes and payments" },
  ]) {
    await prisma.role.upsert({
      where: { shopId_name: { shopId: shop.id, name: role.name } },
      update: {},
      create: { id: role.id, shopId: shop.id, name: role.name, description: role.description, isSystem: true },
    });
  }

  // Seed module access for system roles: Owner is full access, Staff is sales-focused.
  const modules = await prisma.module.findMany();
  const staffWrite = ["INVOICES", "CREDIT_NOTES", "PAYMENTS"];
  const staffRead = ["DASHBOARD", "ITEMS", "ACCOUNTS", "STOCK", "REPORTS", "LABELS"];
  for (const mod of modules) {
    const ownerAccess = 7; // READ+WRITE+DELETE
    const managerAccess = mod.name === "USERS" ? 0 : 7;
    const staffAccess = staffWrite.includes(mod.name) ? 3 : staffRead.includes(mod.name) ? 1 : 0;

    for (const [roleId, access] of [[ownerRoleId, ownerAccess], [managerRoleId, managerAccess], [staffRoleId, staffAccess]] as const) {
      await prisma.roleModuleAccess.upsert({
        where: { roleId_moduleId: { roleId, moduleId: mod.id } },
        update: { access },
        create: { roleId, moduleId: mod.id, access },
      });
    }
  }

  // Owner user
  const ownerUser = await prisma.user.upsert({
    where: { loginName: DEMO_LOGIN },
    update: { passwordHash },
    create: {
      loginName: DEMO_LOGIN,
      passwordHash,
      displayName: "Shop Owner",
    },
  });

  await prisma.userShop.upsert({
    where: { userId_shopId: { userId: ownerUser.id, shopId: shop.id } },
    update: { roleId: ownerRoleId },
    create: { userId: ownerUser.id, shopId: shop.id, roleId: ownerRoleId },
  });

  // Super admin
  const superHash = await bcrypt.hash(SUPER_PASSWORD, 10);
  const superUser = await prisma.user.upsert({
    where: { loginName: SUPER_LOGIN },
    update: { passwordHash: superHash, isSuperAdmin: true },
    create: {
      loginName: SUPER_LOGIN,
      passwordHash: superHash,
      displayName: "Super Admin",
      isSuperAdmin: true,
    },
  });

  await prisma.userShop.upsert({
    where: { userId_shopId: { userId: superUser.id, shopId: shop.id } },
    update: { roleId: ownerRoleId },
    create: { userId: superUser.id, shopId: shop.id, roleId: ownerRoleId },
  });

  await prisma.shopSettings.upsert({
    where: { shopId: shop.id },
    update: {},
    create: { shopId: shop.id, settingName: shop.name },
  });

  const defaults = [
    { name: "ALL ITEMS", domain: "ITEM" as const, description: "Every item in the catalogue" },
    { name: "ALL CUSTOMERS", domain: "CUSTOMER" as const, description: "Every customer account" },
    { name: "ALL DISTRIBUTORS", domain: "DISTRIBUTOR" as const, description: "Every distributor account" },
  ];

  for (const group of defaults) {
    await prisma.group.upsert({
      where: { shopId_domain_name: { shopId: shop.id, domain: group.domain, name: group.name } },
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
      where: { shopId_domain_name: { shopId: shop.id, domain: "ITEM", name: group.name } },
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
