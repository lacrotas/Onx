const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
    normalizeSku,
    parsePrice,
    parseStock,
    inspectWorkbook,
    extractRowsFromWorkbook,
    parseGoogleSheetsUrl,
} = require('./priceListParser');

const { computeEffectiveSiteState, formatSitePrice } = require('../services/PriceSyncService');

// 1. normalizeSku
assert.strictEqual(normalizeSku('  MT-120  '), 'MT-120');
assert.strictEqual(normalizeSku('b-160   red'), 'B-160 RED');
assert.strictEqual(normalizeSku(''), null);
assert.strictEqual(normalizeSku(null), null);

// 2. parsePrice
assert.strictEqual(parsePrice(199), 199);
assert.strictEqual(parsePrice('359,20 BYN'), 359.2);
assert.strictEqual(parsePrice('1 249,50 руб.'), 1249.5);
assert.strictEqual(parsePrice(0), null);
assert.strictEqual(parsePrice('-'), null);
assert.strictEqual(parsePrice(''), null);

// 3. parseStock
assert.deepStrictEqual(parseStock('>10'), { inStock: true, stockQty: 10, stockRaw: '>10' });
assert.deepStrictEqual(parseStock('+'), { inStock: true, stockQty: null, stockRaw: '+' });
assert.deepStrictEqual(parseStock('-'), { inStock: false, stockQty: 0, stockRaw: '-' });
assert.deepStrictEqual(parseStock(0), { inStock: false, stockQty: 0, stockRaw: '0' });
assert.deepStrictEqual(parseStock(3), { inStock: true, stockQty: 3, stockRaw: '3' });
assert.deepStrictEqual(parseStock(''), { inStock: false, stockQty: 0, stockRaw: '' });
assert.deepStrictEqual(parseStock('нет в наличии'), { inStock: false, stockQty: 0, stockRaw: 'нет в наличии' });
assert.deepStrictEqual(parseStock('есть'), { inStock: true, stockQty: null, stockRaw: 'есть' });

// 4. parseGoogleSheetsUrl
assert.deepStrictEqual(
    parseGoogleSheetsUrl('https://docs.google.com/spreadsheets/d/16yh7AjsnA0LySyOPtITeiWusNK6kUwI71CF2WYSgEaQ/edit#gid=12345'),
    { spreadsheetId: '16yh7AjsnA0LySyOPtITeiWusNK6kUwI71CF2WYSgEaQ', gid: '12345' }
);
assert.strictEqual(parseGoogleSheetsUrl('https://evil.example.com/spreadsheets/d/16yh7AjsnA0LySyOPtITeiWusNK6kUwI71CF2WYSgEaQ/edit'), null);

// 5. formatSitePrice & computeEffectiveSiteState
assert.strictEqual(formatSitePrice(199), '199');
assert.strictEqual(formatSitePrice(43.2), '43.2');

const state1 = computeEffectiveSiteState(
    { price: '100', isExist: false, isShowed: true, autoStock: true, autoRrc: true, wholesalePrice: null },
    [
        {
            isIgnored: false,
            isPresentInLastImport: true,
            inStock: false,
            rrcPrice: 150,
            wholesalePrice: 100,
            autoStockOverride: null,
            autoRrcOverride: null,
            priceList: { autoStockEnabled: true, autoRrcEnabled: true, autoHideWhenOutOfStock: false, priority: 10 },
        },
        {
            isIgnored: false,
            isPresentInLastImport: true,
            inStock: true,
            rrcPrice: 179,
            wholesalePrice: 120,
            autoStockOverride: null,
            autoRrcOverride: null,
            priceList: { autoStockEnabled: true, autoRrcEnabled: true, autoHideWhenOutOfStock: false, priority: 20 },
        },
    ]
);
assert.strictEqual(state1.nextIsExist, true);
assert.strictEqual(state1.nextIsShowed, true);
assert.strictEqual(state1.nextPrice, '179');
assert.strictEqual(state1.nextWholesale, 120);

// 6. Real files check (alpin.xlsx & optus.xlsx)
const scratchDir = 'C:\\Users\\User\\.gemini\\antigravity\\brain\\eb8ca877-f66e-4d25-b980-28968f60344f\\scratch';
const alpinPath = path.join(scratchDir, 'alpin.xlsx');
if (fs.existsSync(alpinPath)) {
    const buf = fs.readFileSync(alpinPath);
    const info = inspectWorkbook(buf);
    assert.ok(info.sheets.length >= 1, 'ALPIN should have at least 1 sheet');
    const sh = info.sheets[0];
    console.log('ALPIN auto-detect:', sh.sheetName, 'headerRow:', sh.suggestedHeaderRow, 'enabled:', sh.suggestedEnabled, 'cols:', sh.suggestedColumns);
    assert.strictEqual(sh.suggestedEnabled, true);
    assert.strictEqual(sh.suggestedHeaderRow, 1);

    const extracted = extractRowsFromWorkbook(buf, [{
        sheetName: sh.sheetName,
        enabled: true,
        headerRow: sh.suggestedHeaderRow,
        columns: sh.suggestedColumns,
    }]);
    console.log('ALPIN extracted rows:', extracted.rows.length, 'skipped:', extracted.skippedRows);
    assert.ok(extracted.rows.length > 50, `Expected >50 ALPIN rows, got ${extracted.rows.length}`);
    const mt120 = extracted.rows.find((r) => r.normalizedSku === 'MT-120');
    assert.ok(mt120, 'Should find MT-120 with trimmed SKU');
    assert.strictEqual(mt120.inStock, true);
    assert.strictEqual(mt120.rrcPrice, 49);
    assert.strictEqual(mt120.wholesalePrice, 43.2);
} else {
    console.log('SKIP ALPIN real file test (not found)');
}

const optusPath = path.join(scratchDir, 'optus.xlsx');
if (fs.existsSync(optusPath)) {
    const buf = fs.readFileSync(optusPath);
    const info = inspectWorkbook(buf);
    const mainPrice = info.sheets.find((s) => s.sheetName === 'Общий прайс');
    assert.ok(mainPrice, 'OPTUS should contain Общий прайс');
    console.log('OPTUS auto-detect:', mainPrice.sheetName, 'headerRow:', mainPrice.suggestedHeaderRow, 'enabled:', mainPrice.suggestedEnabled, 'cols:', mainPrice.suggestedColumns);
    assert.strictEqual(mainPrice.suggestedEnabled, true);
    const aboutSheet = info.sheets.find((s) => s.sheetName === 'О нас');
    assert.strictEqual(aboutSheet.suggestedEnabled, false, 'О нас should be disabled by default');

    const extracted = extractRowsFromWorkbook(buf, [{
        sheetName: mainPrice.sheetName,
        enabled: true,
        headerRow: mainPrice.suggestedHeaderRow,
        columns: mainPrice.suggestedColumns,
    }]);
    console.log('OPTUS extracted rows:', extracted.rows.length, 'skipped:', extracted.skippedRows);
    assert.ok(extracted.rows.length > 100, `Expected >100 OPTUS rows, got ${extracted.rows.length}`);
    const plusItem = extracted.rows.find((r) => r.stockRaw === '+');
    const minusItem = extracted.rows.find((r) => r.stockRaw === '-');
    assert.ok(plusItem && plusItem.inStock === true, 'OPTUS + should parse as inStock=true');
    assert.ok(minusItem && minusItem.inStock === false, 'OPTUS - should parse as inStock=false');
} else {
    console.log('SKIP OPTUS real file test (not found)');
}

console.log('ALL TESTS PASSED');
