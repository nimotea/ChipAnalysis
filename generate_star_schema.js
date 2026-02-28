const fs = require("fs");
const path = require("path");

const outputDir = path.join(__dirname, "test_data");

// Configuration
// Adjusted for Excel compatibility while providing more Lots
const LOT_COUNT = 12; // Generate 12 Lots (e.g., monthly or weekly trend)
const WAFER_PER_LOT = 2; // 2 Wafers per Lot
const GRID_SIZE = 120; // Reduced from 300 to 120 to keep total rows manageable (~11k dies per wafer)
// Total Dies approx: 12 * 2 * 11,300 = ~270,000 rows (Safe for Excel)

const WAFER_RADIUS = GRID_SIZE / 2;

// Helper: Write CSV
function writeCSV(filename, headers, rows) {
  const filePath = path.join(outputDir, filename);
  const stream = fs.createWriteStream(filePath);
  stream.write(headers.join(",") + "\n");
  rows.forEach((row) => stream.write(row.join(",") + "\n"));
  stream.end();
  console.log(`Generated ${filename} (${rows.length} rows)`);
}

// Helper: Random Date Generator
function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

const startDate = new Date("2024-01-01");

// 1. Dim_Lot
const dimLot = [
  [
    "LotKey",
    "Lot_ID",
    "Foundry",
    "Product_Type",
    "Tape_out_ID",
    "Operator_ID",
    "Start_Date",
  ],
];
const products = ["SoC_AI_v1", "SoC_AI_v2", "MCU_Pro_X"];
const foundries = ["TSMC", "Samsung", "Intel"];
const operators = ["OP_5592", "OP_3321", "OP_8874"];

for (let i = 1; i <= LOT_COUNT; i++) {
  const date = addDays(startDate, i * 7); // Weekly lots
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, "");
  const lotID = `LOT-${dateStr}-A${i.toString().padStart(2, "0")}`;
  const product = products[Math.floor(Math.random() * products.length)];
  const foundry = foundries[Math.floor(Math.random() * foundries.length)];
  const operator = operators[Math.floor(Math.random() * operators.length)];

  dimLot.push([
    i.toString(),
    lotID,
    foundry,
    product,
    `TO-${8800 + Math.floor(i / 5)}`, // Tape-out ID changes occasionally
    operator,
    date.toISOString().slice(0, 10),
  ]);
}
writeCSV("Dim_Lot.csv", dimLot[0], dimLot.slice(1));

// 2. Dim_Wafer
const dimWafer = [["WaferKey", "Wafer_ID", "Slot_Number", "LotKey"]];
let waferKeyCounter = 1;
for (let l = 1; l <= LOT_COUNT; l++) {
  for (let w = 1; w <= WAFER_PER_LOT; w++) {
    dimWafer.push([
      waferKeyCounter.toString(),
      `L${l}_W${w.toString().padStart(2, "0")}`,
      w.toString(),
      l.toString(),
    ]);
    waferKeyCounter++;
  }
}
writeCSV("Dim_Wafer.csv", dimWafer[0], dimWafer.slice(1));

// 3. Dim_Bin
const dimBin = [
  ["Bin_ID", "Bin_Name", "Bin_Type", "Category"],
  ["1", "Good", "Pass", "Pass"],
  ["2", "Open Short", "Hard", "Fail"],
  ["3", "Leakage", "Soft", "Fail"],
  ["4", "Vdd Min", "Soft", "Fail"],
  ["5", "Func Logic", "Hard", "Fail"],
  ["6", "Func Mem", "Hard", "Fail"],
  ["7", "Visual Defect", "Hard", "Fail"],
  ["8", "Edge Fail", "Hard", "Fail"],
  ["9", "Recoverable", "Soft", "Fail"],
  ["10", "Overkill", "Soft", "Overkill"],
];
writeCSV("Dim_Bin.csv", dimBin[0], dimBin.slice(1));

// 4. Dim_Test_Items
const dimTestItems = [
  ["Test_Item_ID", "Test_Name", "Unit", "LSL", "USL"],
  ["T1", "V_Threshold", "V", "0.5", "0.9"],
  ["T2", "I_Leakage", "uA", "0", "10"],
  ["T3", "Max_Freq", "GHz", "2.5", "4.0"],
];
writeCSV("Dim_Test_Items.csv", dimTestItems[0], dimTestItems.slice(1));

// 5. Fact_Die_Results & Fact_Lot_Yield logic
const factDieResultsHeaders = [
  "DieKey",
  "LotKey",
  "WaferKey",
  "Bin_ID",
  "Site_ID",
  "X_Coord",
  "Y_Coord",
  "Test_Time",
];
const factDieResultsRows = [];
const factLotYieldRows = [];

let dieGlobalCounter = 1;
waferKeyCounter = 1;

console.log("Generating Dies for all Lots...");

for (let l = 1; l <= LOT_COUNT; l++) {
  let lotPass = 0;
  let lotFail = 0;
  let lotTotal = 0;

  // Simulate Yield Trend: Yield improves over time (Lot 1 -> Lot 12)
  // Base failure rate drops from 0.15 to 0.02
  const baseFailureRate = 0.15 - (l / LOT_COUNT) * 0.13;

  for (let w = 1; w <= WAFER_PER_LOT; w++) {
    const waferKey = waferKeyCounter.toString();
    const centerX = GRID_SIZE / 2;
    const centerY = GRID_SIZE / 2;

    // Random defect pattern per Wafer
    // 0: Random Noise (Good Wafer)
    // 1: Edge Ring
    // 2: Center Spot
    // 3: Scratch
    const patternType = Math.random() > 0.7 ? Math.floor(Math.random() * 4) : 0;

    for (let x = 0; x < GRID_SIZE; x++) {
      for (let y = 0; y < GRID_SIZE; y++) {
        const dx = x - centerX;
        const dy = y - centerY;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance > WAFER_RADIUS) continue;

        let binID = "1"; // Default Pass
        const rand = Math.random();

        // Base Failure
        if (rand < baseFailureRate) {
          binID = Math.floor(Math.random() * 9 + 2).toString();
        }

        // Apply Patterns
        if (patternType === 1) {
          // Edge Ring
          if (distance > WAFER_RADIUS * 0.9) {
            if (Math.random() > 0.4) binID = "8";
          }
        } else if (patternType === 2) {
          // Center Spot
          if (distance < WAFER_RADIUS * 0.2) {
            if (Math.random() > 0.5) binID = "3";
          }
        } else if (patternType === 3) {
          // Scratch
          if (
            Math.abs(dx - dy) < 2 &&
            dx > -GRID_SIZE / 4 &&
            dx < GRID_SIZE / 4
          ) {
            binID = "7";
          }
        }

        // Stats
        if (binID === "1") lotPass++;
        else lotFail++;
        lotTotal++;

        factDieResultsRows.push([
          dieGlobalCounter.toString(),
          l.toString(),
          waferKey,
          binID,
          ((x % 4) + 1).toString(),
          x.toString(),
          y.toString(),
          addDays(startDate, l * 7).toISOString(), // Same date for whole lot
        ]);

        dieGlobalCounter++;
      }
    }
    waferKeyCounter++;
  }

  // Lot Yield Record
  factLotYieldRows.push([
    l.toString(),
    (lotPass / lotTotal).toFixed(4),
    lotPass.toString(),
    lotFail.toString(),
    lotTotal.toString(),
  ]);
}

writeCSV("Fact_Die_Results.csv", factDieResultsHeaders, factDieResultsRows);

// 6. Fact_Lot_Yield
const factLotYieldHeaders = [
  "LotKey",
  "Gross_Yield",
  "Pass_Count",
  "Fail_Count",
  "Total_Die_Count",
];
writeCSV("Fact_Lot_Yield.csv", factLotYieldHeaders, factLotYieldRows);

// 7. Fact_Block_Status (Sample - reduced)
const factBlockStatus = [["DieKey", "Block_Name", "Is_Pass", "Error_Code"]];
for (let i = 0; i < 50; i++) {
  const dieKey = factDieResultsRows[i][0];
  factBlockStatus.push([dieKey, "CPU_Core_0", "1", ""]);
}
writeCSV("Fact_Block_Status.csv", factBlockStatus[0], factBlockStatus.slice(1));

// 8. Fact_Parametric_Data (Sample - reduced)
const factParametric = [["DieKey", "Test_Item_ID", "Value"]];
for (let i = 0; i < 50; i++) {
  const dieKey = factDieResultsRows[i][0];
  factParametric.push([dieKey, "T1", "0.8"]);
}
writeCSV(
  "Fact_Parametric_Data.csv",
  factParametric[0],
  factParametric.slice(1)
);

console.log("All test data generated in ./test_data/");
