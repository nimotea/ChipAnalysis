const fs = require('fs');
const path = require('path');

const fileName = 'wafer_map_data.csv';
const filePath = path.join(__dirname, fileName);

// Wafer Configuration
const WAFER_DIAMETER_MM = 300; // 300mm Wafer
const DIE_SIZE_MM = 0.5; // 0.5mm x 0.5mm die size
const GRID_SIZE = Math.ceil(WAFER_DIAMETER_MM / DIE_SIZE_MM);
const RADIUS_INDICES = GRID_SIZE / 2;

console.log(`Generating Wafer Map Data...`);
console.log(`- Wafer Diameter: ${WAFER_DIAMETER_MM}mm`);
console.log(`- Die Size: ${DIE_SIZE_MM}mm`);
console.log(`- Grid: ${GRID_SIZE} x ${GRID_SIZE}`);

const stream = fs.createWriteStream(filePath);
stream.write('Die X,Die Y,Defect Rate\n');

let dieCount = 0;

// Patterns
const centerX = GRID_SIZE / 2;
const centerY = GRID_SIZE / 2;

// Helper for randomness
const rand = (min, max) => Math.random() * (max - min) + min;

// Generate Dies
for (let x = 0; x < GRID_SIZE; x++) {
    for (let y = 0; y < GRID_SIZE; y++) {
        // 1. Circular Mask (Physical Wafer Shape)
        // Calculate distance from center
        const dx = x - centerX;
        const dy = y - centerY;
        const distance = Math.sqrt(dx*dx + dy*dy);
        
        // If outside wafer, skip
        if (distance > RADIUS_INDICES) continue;

        dieCount++;

        // 2. Base Defect Rate (Random noise)
        // Most dies are good (low defect rate)
        let rate = rand(0.0, 0.05);

        // 3. Pattern: Edge Ring Failure
        // Outer 5% of the wafer has higher defect rate
        if (distance > RADIUS_INDICES * 0.95) {
            rate += rand(0.3, 0.8);
        }

        // 4. Pattern: Center Spot (Hotspot)
        // A cluster of defects in the center
        if (distance < RADIUS_INDICES * 0.1) {
             rate += rand(0.2, 0.5);
        }

        // 5. Pattern: Scratch (Linear Defect)
        // Line equation: y = x + offset (roughly)
        // Scratch width: 10 indices
        if (Math.abs((y - centerY) - (x - centerX)) < 5 && x > centerX) {
            rate += 0.9; // Very high defect rate (dead dies)
        }

        // 6. Pattern: Reticle/Stepper Block (Periodic bad shots)
        // Simulate a repeated issue every 50 dies
        if (x % 50 < 2 && y % 50 < 2) {
            rate += 0.4;
        }

        // Clamp value 0.0 - 1.0
        rate = Math.min(1.0, Math.max(0.0, rate));

        // Format to 3 decimal places to save space
        stream.write(`${x},${y},${rate.toFixed(3)}\n`);
    }
}

stream.end(() => {
    console.log(`Successfully generated ${fileName}`);
    console.log(`Total Dies: ${dieCount}`);
});
