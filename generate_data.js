const fs = require('fs');
const path = require('path');

const fileName = 'chip_data.csv';
const filePath = path.join(__dirname, fileName);
const gridSize = 100; // 100x100 = 10,000 points
const totalPoints = gridSize * gridSize;

console.log(`Generating dataset with ${totalPoints} points...`);

const stream = fs.createWriteStream(filePath);

// Write Header
stream.write('X Coordinate,Y Coordinate,Defect Rate\n');

// Generate Data
// Simulate a wafer map with some patterns (e.g., higher defects at edges)
const centerX = gridSize / 2;
const centerY = gridSize / 2;
const maxDist = Math.sqrt(centerX * centerX + centerY * centerY);

for (let x = 0; x < gridSize; x++) {
    for (let y = 0; y < gridSize; y++) {
        // Base defect rate
        let defectRate = Math.random() * 0.1; // 0% to 10% random noise

        // Edge effect: higher defects near the edges of the wafer (circular)
        const dist = Math.sqrt(Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2));
        const normalizedDist = dist / (gridSize / 2);
        
        if (normalizedDist > 0.8) {
            defectRate += (normalizedDist - 0.8) * 0.5; // Add up to 10% more at edges
        }

        // Add a "scratch" or "cluster" defect
        if (Math.abs(x - y) < 5 && x > 20 && x < 80) {
             defectRate += 0.4; // Diagonal scratch
        }

        // Clamp to 0-1
        defectRate = Math.min(1.0, Math.max(0.0, defectRate));

        stream.write(`${x},${y},${defectRate.toFixed(4)}\n`);
    }
}

stream.end(() => {
    console.log(`Successfully generated ${fileName} at ${filePath}`);
});
