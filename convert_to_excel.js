const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const outputDir = path.join(__dirname, 'test_data');
const outputExcelPath = path.join(outputDir, 'Wafer_Test_Data.xlsx');

// List of CSV files to process
const files = [
    'Dim_Lot.csv',
    'Dim_Wafer.csv',
    'Dim_Bin.csv',
    'Dim_Test_Items.csv',
    'Fact_Lot_Yield.csv',
    'Fact_Block_Status.csv',
    'Fact_Parametric_Data.csv',
    'Fact_Die_Results.csv' // This one is large, handle carefully
];

const workbook = XLSX.utils.book_new();

console.log('Generating Excel file...');

files.forEach(file => {
    const csvPath = path.join(outputDir, file);
    if (fs.existsSync(csvPath)) {
        console.log(`Processing ${file}...`);
        
        const content = fs.readFileSync(csvPath, 'utf8');
        const rows = content.trim().split('\n').map(line => line.split(','));
        
        // Excel has a row limit of 1,048,576. Our big file is ~200k, so it fits.
        // However, converting huge array to sheet can be slow.
        
        const sheetName = path.basename(file, '.csv');
        const worksheet = XLSX.utils.aoa_to_sheet(rows);
        
        XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    } else {
        console.warn(`Warning: ${file} not found.`);
    }
});

console.log(`Writing to ${outputExcelPath}... (This may take a moment)`);
XLSX.writeFile(workbook, outputExcelPath, { compression: true });
console.log('Done!');
