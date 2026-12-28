-- Replace the 14 category-level system groups with individual groups per sub-item.

DELETE FROM "Group" WHERE "isSystem" = true AND "shopId" IS NULL;

INSERT INTO "Group" (id, "shopId", name, description, domain, "isSystem", "createdAt", "updatedAt") VALUES
-- ── ITEM: Oral Solids ──
(gen_random_uuid()::text, NULL, 'Tablets',              'Oral Solids', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Capsules',             'Oral Solids', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Lozenges',             'Oral Solids', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Chewables',            'Oral Solids', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Dispersible Tablets',  'Oral Solids', 'ITEM', true, now(), now()),
-- ── ITEM: Oral Liquids ──
(gen_random_uuid()::text, NULL, 'Syrups',               'Oral Liquids', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Suspensions',          'Oral Liquids', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Oral Drops',           'Oral Liquids', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Solutions',            'Oral Liquids', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Tonics',               'Oral Liquids', 'ITEM', true, now(), now()),
-- ── ITEM: Injectables & IV ──
(gen_random_uuid()::text, NULL, 'Injections',           'Injectables & IV', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'IV Fluids',            'Injectables & IV', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Infusions',            'Injectables & IV', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Vaccines',             'Injectables & IV', 'ITEM', true, now(), now()),
-- ── ITEM: Topicals ──
(gen_random_uuid()::text, NULL, 'Ointments',            'Topicals', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Creams',               'Topicals', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Gels',                 'Topicals', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Lotions',              'Topicals', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Powders',              'Topicals', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Sprays',               'Topicals', 'ITEM', true, now(), now()),
-- ── ITEM: Eye, Ear & Nasal ──
(gen_random_uuid()::text, NULL, 'Eye Drops',            'Eye, Ear & Nasal', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Ear Drops',            'Eye, Ear & Nasal', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Nasal Drops',          'Eye, Ear & Nasal', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Nasal Sprays',         'Eye, Ear & Nasal', 'ITEM', true, now(), now()),
-- ── ITEM: Respiratory ──
(gen_random_uuid()::text, NULL, 'Inhalers',             'Respiratory', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Rotacaps',             'Respiratory', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Nebulizer Respules',   'Respiratory', 'ITEM', true, now(), now()),
-- ── ITEM: Surgical & Consumables ──
(gen_random_uuid()::text, NULL, 'Syringes & Needles',   'Surgical & Consumables', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Bandages & Gauze',     'Surgical & Consumables', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Cotton',               'Surgical & Consumables', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Gloves',               'Surgical & Consumables', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Catheters',            'Surgical & Consumables', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'IV Sets',              'Surgical & Consumables', 'ITEM', true, now(), now()),
-- ── ITEM: Nutraceuticals & OTC ──
(gen_random_uuid()::text, NULL, 'Vitamins & Supplements','Nutraceuticals & OTC', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Protein Powders',      'Nutraceuticals & OTC', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Baby Care',            'Nutraceuticals & OTC', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'First Aid',            'Nutraceuticals & OTC', 'ITEM', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Personal Care',        'Nutraceuticals & OTC', 'ITEM', true, now(), now()),

-- ── CUSTOMER: Customers (Credit / Udhaar) ──
(gen_random_uuid()::text, NULL, 'Regular Customers',                'Customers (Credit / Udhaar)', 'CUSTOMER', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Walk-in Cash Customers',           'Customers (Credit / Udhaar)', 'CUSTOMER', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Chronic/Monthly Medicine Customers','Customers (Credit / Udhaar)', 'CUSTOMER', true, now(), now()),
-- ── CUSTOMER: Personal & Family ──
(gen_random_uuid()::text, NULL, 'Family / Relatives',   'Personal & Family', 'CUSTOMER', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Friends',              'Personal & Family', 'CUSTOMER', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Self / Owner Drawings','Personal & Family', 'CUSTOMER', true, now(), now()),
-- ── CUSTOMER: Medical & Staff ──
(gen_random_uuid()::text, NULL, 'Doctors / Prescribers',    'Medical & Staff', 'CUSTOMER', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Clinic / Hospital Accounts','Medical & Staff', 'CUSTOMER', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Staff / Employees',        'Medical & Staff', 'CUSTOMER', true, now(), now()),
-- ── CUSTOMER: Institutional / Third-Party ──
(gen_random_uuid()::text, NULL, 'Insurance / TPA',          'Institutional / Third-Party', 'CUSTOMER', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Government Health Schemes','Institutional / Third-Party', 'CUSTOMER', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Corporate / Panel Accounts','Institutional / Third-Party', 'CUSTOMER', true, now(), now()),

-- ── DISTRIBUTOR: Suppliers & Vendors ──
(gen_random_uuid()::text, NULL, 'Wholesale Distributors',       'Suppliers & Vendors', 'DISTRIBUTOR', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Stockists',                    'Suppliers & Vendors', 'DISTRIBUTOR', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Company Direct / C&F Agents',  'Suppliers & Vendors', 'DISTRIBUTOR', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Surgical Suppliers',           'Suppliers & Vendors', 'DISTRIBUTOR', true, now(), now()),
-- ── DISTRIBUTOR: Expenses & Operations ──
(gen_random_uuid()::text, NULL, 'Rent & Landlord',          'Expenses & Operations', 'DISTRIBUTOR', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Electricity & Utilities',  'Expenses & Operations', 'DISTRIBUTOR', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Transport & Courier',      'Expenses & Operations', 'DISTRIBUTOR', true, now(), now()),
(gen_random_uuid()::text, NULL, 'Bank & Cash Accounts',     'Expenses & Operations', 'DISTRIBUTOR', true, now(), now());
