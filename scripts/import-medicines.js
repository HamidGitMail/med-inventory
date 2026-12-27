// Import medicines from Indian Medicine Dataset CSV into the Medicine table.
// Usage: node scripts/import-medicines.js <path-to-csv>

const fs = require("fs");
const readline = require("readline");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();
const CSV_PATH = process.argv[2];
if (!CSV_PATH) {
  console.error("Usage: node scripts/import-medicines.js <csv-path>");
  process.exit(1);
}

function parseCSVLine(line) {
  const fields = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    if (inQuotes) {
      if (line[i] === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += line[i];
      }
    } else if (line[i] === '"') {
      inQuotes = true;
    } else if (line[i] === ",") {
      fields.push(current);
      current = "";
    } else {
      current += line[i];
    }
  }
  fields.push(current);
  return fields;
}

const FORMS = [
  "Tablet", "Capsule", "Syrup", "Suspension", "Injection", "Cream",
  "Ointment", "Gel", "Drops", "Solution", "Lotion", "Spray", "Inhaler",
  "Powder", "Sachet", "Respules", "Suppository", "Patch", "Paste",
  "Granules", "Soap", "Shampoo", "Mouthwash", "Gargle", "Jelly",
  "Foam", "Serum", "Oil", "Balm", "Lozenge", "Chewable", "Mouth Dissolving",
  "Soft Gelatin", "Rotacaps", "Infusion", "Eye Drop", "Ear Drop", "Nasal",
  "Oral Rehydration", "Dry Syrup", "Oral Suspension",
];

function extractForm(name, packLabel) {
  const lower = (name + " " + packLabel).toLowerCase();
  for (const f of FORMS) {
    if (lower.includes(f.toLowerCase())) return f;
  }
  return null;
}

function extractStrength(composition) {
  if (!composition) return null;
  const match = composition.match(/\(([^)]+)\)/);
  return match ? match[1] : null;
}

function normalizePack(packLabel) {
  if (!packLabel) return "1*1";
  const m = packLabel.match(/strip of (\d+)/i);
  return m ? `1*${m[1]}` : "1*1";
}

const BATCH_SIZE = 500;

async function run() {
  const rl = readline.createInterface({
    input: fs.createReadStream(CSV_PATH, { encoding: "utf8" }),
    crlfDelay: Infinity,
  });

  let header = null;
  let batch = [];
  let total = 0;
  let skipped = 0;

  for await (const line of rl) {
    if (!header) {
      header = parseCSVLine(line);
      continue;
    }

    const fields = parseCSVLine(line);
    const row = {};
    header.forEach((h, i) => (row[h] = fields[i] || ""));

    const name = row.name?.trim();
    if (!name) { skipped++; continue; }

    const price = parseFloat(row.price);
    const isDiscontinued = row.Is_discontinued?.toUpperCase() === "TRUE";

    batch.push({
      name,
      salt: row.salt_composition?.trim() || null,
      strength: extractStrength(row.short_composition1),
      form: extractForm(name, row.pack_size_label || ""),
      manufacturer: row.manufacturer_name?.trim() || null,
      pack: normalizePack(row.pack_size_label),
      price: isNaN(price) ? null : price,
      isDiscontinued,
    });

    if (batch.length >= BATCH_SIZE) {
      await insertBatch(batch);
      total += batch.length;
      batch = [];
      if (total % 10000 === 0) process.stdout.write(`\r${total} rows...`);
    }
  }

  if (batch.length > 0) {
    await insertBatch(batch);
    total += batch.length;
  }

  console.log(`\nDone. Inserted ${total} medicines, skipped ${skipped} empty rows.`);

  const [{ total: dbCount }] = await prisma.$queryRaw`SELECT count(*)::int as total FROM "Medicine"`;
  console.log(`Total in DB: ${dbCount}`);
  await prisma.$disconnect();
}

async function insertBatch(rows) {
  const values = rows
    .map(
      (r) =>
        `(${esc(r.name)}, ${esc(r.salt)}, ${esc(r.strength)}, ${esc(r.form)}, ${esc(r.manufacturer)}, ${esc(r.pack)}, ${r.price === null ? "NULL" : r.price}, ${r.isDiscontinued})`
    )
    .join(",\n");

  await prisma.$executeRawUnsafe(`
    INSERT INTO "Medicine" (name, salt, strength, form, manufacturer, pack, price, "isDiscontinued")
    VALUES ${values}
    ON CONFLICT (name) DO NOTHING
  `);
}

function esc(val) {
  if (val === null || val === undefined || val === "") return "NULL";
  return "'" + val.replace(/'/g, "''") + "'";
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
