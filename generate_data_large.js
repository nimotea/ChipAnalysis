const fs = require('fs');
const path = require('path');

const fileName = 'chip_data_large.csv';
const filePath = path.join(__dirname, fileName);

// Simulation Parameters
const WAFER_SIZE = 10000; // 10,000 x 10,000 coordinate space
const TOTAL_POINTS = 500000; // Generate 500,000 data points (simulating sparse defect data)
const CENTER = WAFER_SIZE / 2;

console.log(`Generating large dataset:`);
console.log(`- Coordinate Space: ${WAFER_SIZE} x ${WAFER_SIZE}`);
console.log(`- Data Points: ${TOTAL_POINTS}`);

const stream = fs.createWriteStream(filePath);

// Write Header
stream.write('X Coordinate,Y Coordinate,Defect Rate\n');

// Helper to generate random number in range
const random = (min, max) => Math.random() * (max - min) + min;

// Generate Data
let pointsWritten = 0;

// 1. Random Background Noise (20% of points)
const noisePoints = Math.floor(TOTAL_POINTS * 0.2);
for (let i = 0; i < noisePoints; i++) {
    const x = Math.floor(random(0, WAFER_SIZE));
    const y = Math.floor(random(0, WAFER_SIZE));
    const rate = random(0.01, 0.05); // Low defect rate for noise
    stream.write(`${x},${y},${rate.toFixed(4)}\n`);
}
pointsWritten += noisePoints;

// 2. Edge Defects (Ring pattern) (30% of points)
const edgePoints = Math.floor(TOTAL_POINTS * 0.3);
for (let i = 0; i < edgePoints; i++) {
    const angle = random(0, Math.PI * 2);
    // Radius between 90% and 100% of wafer size
    const radius = random(WAFER_SIZE * 0.45, WAFER_SIZE * 0.5); 
    const x = Math.floor(CENTER + Math.cos(angle) * radius);
    const y = Math.floor(CENTER + Math.sin(angle) * radius);
    
    if (x >= 0 && x < WAFER_SIZE && y >= 0 && y < WAFER_SIZE) {
        const rate = random(0.1, 0.3); // Higher defect rate at edges
        stream.write(`${x},${y},${rate.toFixed(4)}\n`);
    }
}
pointsWritten += edgePoints;

// 3. Scratch Defect (Diagonal Line) (10% of points)
const scratchPoints = Math.floor(TOTAL_POINTS * 0.1);
for (let i = 0; i < scratchPoints; i++) {
    // Line from (2000, 2000) to (8000, 8000) with some width
    const t = random(0.2, 0.8);
    const baseX = t * WAFER_SIZE;
    const baseY = t * WAFER_SIZE;
    const jitter = random(-100, 100); // Width of scratch
    
    const x = Math.floor(baseX + jitter);
    const y = Math.floor(baseY + jitter);
    
    if (x >= 0 && x < WAFER_SIZE && y >= 0 && y < WAFER_SIZE) {
        const rate = random(0.5, 0.9); // Very high defect rate
        stream.write(`${x},${y},${rate.toFixed(4)}\n`);
    }
}
pointsWritten += scratchPoints;

// 4. Cluster Defects (Hotspots) (Remaining points)
const clusters = 5;
const pointsPerCluster = Math.floor((TOTAL_POINTS - pointsWritten) / clusters);

for (let c = 0; c < clusters; c++) {
    const clusterX = random(0, WAFER_SIZE);
    const clusterY = random(0, WAFER_SIZE);
    const clusterRadius = random(200, 500);
    
    for (let i = 0; i < pointsPerCluster; i++) {
        // Gaussian-ish distribution around cluster center
        const r = random(0, clusterRadius);
        const theta = random(0, Math.PI * 2);
        
        const x = Math.floor(clusterX + r * Math.cos(theta));
        const y = Math.floor(clusterY + r * Math.sin(theta));
        
        if (x >= 0 && x < WAFER_SIZE && y >= 0 && y < WAFER_SIZE) {
            const rate = random(0.3, 0.7);
            stream.write(`${x},${y},${rate.toFixed(4)}\n`);
        }
    }
}

stream.end(() => {
    console.log(`Successfully generated ${fileName} at ${filePath}`);
});
