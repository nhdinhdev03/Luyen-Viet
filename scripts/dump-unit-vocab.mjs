import { ENT503_UNITS } from "../src/data/summit-ent503.js";

const arg = process.argv[2] || "all";
const units = arg === "all" ? ENT503_UNITS : ENT503_UNITS.filter((u) => u.id === arg);

if (!units.length) {
  console.error(`Unit "${arg}" not found. Valid IDs: ${ENT503_UNITS.map((u) => u.id).join(", ")}`);
  process.exit(1);
}

for (const u of units) {
  console.log(`\n========================================================`);
  console.log(`${u.id} | ${u.displayTitle} (${u.titleVi || ""}) | Total: ${u.totalItems} items`);
  console.log(`========================================================`);
  for (const sec of u.sections) {
    console.log(`\n--- [${sec.id}] ${sec.label} (${sec.items.length} items) ---`);
    for (const item of sec.items) {
      console.log(`  ${item.id} | ${item.term} (${item.pos}) => ${item.meaning}`);
    }
  }
}
