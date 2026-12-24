const XLSX = require('xlsx');

const OUT_OF_STOCK_TOKENS = new Set([
    '-', '–', '—', 'нет', 'нет в наличии', 'отсутствует', 'под заказ',
    'ожидается', 'no', 'false', '0', 'н/д', 'n/a'
]);

const IN_STOCK_TOKENS = new Set([
    '+', 'есть', 'в наличии', 'да', 'yes', 'true', 'много', 'мало',
    'достаточно', 'в наличии на складе'
]);

const HEADER_PATTERNS = {
    sku: /(артикул|арт\.?|sku|штрих\s*-?\s*код|штрихкод|barcode|код\s*товара|^код$)/i,
    name: /(наименование|название|товар|модель|описание\s*товара)/i,
    wholesale: /(опт|закуп|себестоим|входн|дилер|отпускн)/i,
    rrc: /(ррц|мрц|розн|рекоменд|минимальн\w*\s*розн)/i,
    stock: /(остат|склад|колич|кол-?во|налич|qty|stock)/i,
};

const INFO_SHEET_PATTERN = /(о\s*нас|условия|контакты|доставка|инфо|инструкц|правила|реквизит|faq|справк|оглавлен)/i;

function normalizeSku(raw) {
    if (raw === undefined || raw === null) return null;
    const cleaned = String(raw).trim().replace(/\s+/g, ' ').toUpperCase();
    return cleaned.length > 0 ? cleaned : null;
}

function parsePrice(raw) {
    if (raw === undefined || raw === null || raw === '') return null;
    if (typeof raw === 'number') {
        if (!Number.isFinite(raw) || raw <= 0) return null;
        return Number(raw.toFixed(2));
    }
    let str = String(raw)
        .replace(/[\u00A0\u202F\s]+/g, '')
        .replace(/(byn|бел\.?\s*руб\.?|руб\.?|br|р\.|₽|\$|€|usd|eur|rub)/gi, '')
        .trim();
    if (!str || str === '-' || str === '–' || str === '—') return null;

    // Handle decimal comma vs thousands separator
    if (str.includes(',') && str.includes('.')) {
        if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
            str = str.replace(/\./g, '').replace(',', '.');
        } else {
            str = str.replace(/,/g, '');
        }
    } else if (str.includes(',')) {
        str = str.replace(',', '.');
    }

    const match = str.match(/-?\d+(\.\d+)?/);
    if (!match) return null;
    const parsed = parseFloat(match[0]);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return Number(parsed.toFixed(2));
}

function parseStock(raw) {
    if (raw === undefined || raw === null) {
        return { inStock: false, stockQty: 0, stockRaw: '' };
    }
    if (typeof raw === 'boolean') {
        return { inStock: raw, stockQty: raw ? null : 0, stockRaw: raw ? '+' : '-' };
    }
    if (typeof raw === 'number') {
        if (!Number.isFinite(raw) || raw <= 0) {
            return { inStock: false, stockQty: 0, stockRaw: String(raw) };
        }
        return { inStock: true, stockQty: Math.floor(raw), stockRaw: String(raw) };
    }

    const stockRaw = String(raw).trim();
    if (!stockRaw) {
        return { inStock: false, stockQty: 0, stockRaw: '' };
    }

    const lower = stockRaw.toLowerCase().replace(/\s+/g, ' ');
    if (OUT_OF_STOCK_TOKENS.has(lower)) {
        return { inStock: false, stockQty: 0, stockRaw };
    }
    if (IN_STOCK_TOKENS.has(lower)) {
        return { inStock: true, stockQty: null, stockRaw };
    }

    // Handle values like ">10", "10+", ">=5", "более 10", "5 шт", "~3"
    const numMatch = lower.replace(',', '.').match(/-?\d+(\.\d+)?/);
    if (numMatch) {
        const num = parseFloat(numMatch[0]);
        if (Number.isFinite(num) && num > 0) {
            return { inStock: true, stockQty: Math.floor(num), stockRaw };
        }
        return { inStock: false, stockQty: 0, stockRaw };
    }

    // Negative phrase fallback
    if (/(нет|отсутств|ожида|заказ|снят)/.test(lower)) {
        return { inStock: false, stockQty: 0, stockRaw };
    }
    if (/(есть|налич|готов|много|мало)/.test(lower)) {
        return { inStock: true, stockQty: null, stockRaw };
    }

    return { inStock: false, stockQty: 0, stockRaw };
}

function getColumnLabel(colIndex) {
    let n = colIndex;
    let label = '';
    while (n >= 0) {
        label = String.fromCharCode((n % 26) + 65) + label;
        n = Math.floor(n / 26) - 1;
    }
    return label;
}

function cellToPreviewValue(cell) {
    if (cell === undefined || cell === null) return '';
    if (typeof cell === 'number') {
        if (Number.isInteger(cell)) return String(cell);
        return String(Number(cell.toFixed(2)));
    }
    const str = String(cell).trim();
    return str.length > 140 ? str.slice(0, 140) + '…' : str;
}

function detectHeaderAndColumns(rows) {
    let bestRowIdx = 0;
    let bestScore = -1;
    let bestCols = { sku: null, name: null, wholesale: null, rrc: null, stock: null };

    const maxScan = Math.min(rows.length, 10);
    for (let r = 0; r < maxScan; r++) {
        const row = Array.isArray(rows[r]) ? rows[r] : [];
        const cols = { sku: null, name: null, wholesale: null, rrc: null, stock: null };
        let score = 0;

        for (let c = 0; c < Math.min(row.length, 30); c++) {
            const text = String(row[c] ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
            if (!text) continue;

            if (cols.sku === null && HEADER_PATTERNS.sku.test(text)) {
                cols.sku = c;
                score += 2;
            } else if (cols.name === null && HEADER_PATTERNS.name.test(text)) {
                cols.name = c;
                score += 2;
            } else if (cols.rrc === null && HEADER_PATTERNS.rrc.test(text)) {
                cols.rrc = c;
                score += 2.5;
            } else if (cols.wholesale === null && HEADER_PATTERNS.wholesale.test(text)) {
                // Prefer "с НДС" or "BYN" if wholesale already matched? Handled below
                cols.wholesale = c;
                score += 2;
            } else if (cols.stock === null && HEADER_PATTERNS.stock.test(text)) {
                cols.stock = c;
                score += 2;
            } else if (cols.wholesale !== null && HEADER_PATTERNS.wholesale.test(text)) {
                if (/(byn|с\s*ндс)/i.test(text)) {
                    cols.wholesale = c;
                }
            } else if (cols.rrc !== null && HEADER_PATTERNS.rrc.test(text)) {
                if (/(byn|ррц|мрц)/i.test(text)) {
                    cols.rrc = c;
                }
            }
        }

        // Special heuristic for files like ALPIN where name column header is blank right after SKU
        if (cols.sku !== null && cols.name === null && cols.sku + 1 < row.length) {
            const nextHeader = String(row[cols.sku + 1] ?? '').trim();
            if (!nextHeader) {
                const sampleValues = rows.slice(r + 1, r + 6)
                    .map((sr) => String((sr && sr[cols.sku + 1]) ?? '').trim())
                    .filter(Boolean);
                const looksLikeNames = sampleValues.some((v) => v.length >= 6 && /[а-яa-z]/i.test(v));
                if (looksLikeNames) {
                    cols.name = cols.sku + 1;
                    score += 1;
                }
            }
        }

        if (score > bestScore) {
            bestScore = score;
            bestRowIdx = r;
            bestCols = cols;
        }
    }

    return {
        suggestedHeaderRow: bestRowIdx + 1,
        suggestedColumns: bestCols,
        matchScore: Math.max(0, bestScore),
    };
}

function inspectWorkbook(buffer) {
    const wb = XLSX.read(buffer, { type: 'buffer', cellDates: false });
    const sheets = [];

    for (const sheetName of wb.SheetNames) {
        const ws = wb.Sheets[sheetName];
        if (!ws) continue;
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', blankrows: false });
        const totalRows = rows.length;
        const previewSource = rows.slice(0, 20);
        let colCount = 0;
        for (const r of previewSource) {
            if (Array.isArray(r) && r.length > colCount) {
                colCount = r.length;
            }
        }
        colCount = Math.min(Math.max(colCount, 1), 20);

        const previewRows = previewSource.map((r) => {
            const out = [];
            for (let c = 0; c < colCount; c++) {
                out.push(cellToPreviewValue(Array.isArray(r) ? r[c] : ''));
            }
            return out;
        });

        const { suggestedHeaderRow, suggestedColumns, matchScore } = detectHeaderAndColumns(rows);
        const hasPricing = suggestedColumns.rrc !== null || suggestedColumns.wholesale !== null;
        const isInfoSheet = INFO_SHEET_PATTERN.test(sheetName);
        const suggestedEnabled = totalRows >= 2 && !isInfoSheet && hasPricing && matchScore >= 4;

        const columnsMeta = Array.from({ length: colCount }, (_, idx) => ({
            index: idx,
            label: getColumnLabel(idx),
        }));

        sheets.push({
            sheetName,
            totalRows,
            colCount,
            columnsMeta,
            previewRows,
            suggestedHeaderRow,
            suggestedColumns,
            suggestedEnabled,
        });
    }

    return {
        sheetNames: wb.SheetNames,
        sheets,
    };
}

function parseColumnIndex(value) {
    if (value === undefined || value === null || value === '' || value === -1) return null;
    const num = Number(value);
    if (!Number.isInteger(num) || num < 0) return null;
    return num;
}

function extractRowsFromWorkbook(buffer, sheetConfigs = []) {
    const wb = XLSX.read(buffer, { type: 'buffer', cellDates: false });
    const rowMap = new Map();
    let skippedRows = 0;
    let processedSheets = 0;

    for (const cfg of sheetConfigs) {
        if (!cfg || !cfg.enabled || !cfg.sheetName) continue;
        const ws = wb.Sheets[cfg.sheetName];
        if (!ws) continue;

        processedSheets += 1;
        const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', blankrows: false });
        const headerRow = Math.max(1, parseInt(cfg.headerRow, 10) || 1);
        const cols = cfg.columns || {};
        const skuIdx = parseColumnIndex(cols.sku);
        const nameIdx = parseColumnIndex(cols.name);
        const wholesaleIdx = parseColumnIndex(cols.wholesale);
        const rrcIdx = parseColumnIndex(cols.rrc);
        const stockIdx = parseColumnIndex(cols.stock);

        for (let r = headerRow; r < rawRows.length; r++) {
            const row = rawRows[r];
            if (!Array.isArray(row) || row.every((c) => c === '' || c === null || c === undefined)) {
                skippedRows += 1;
                continue;
            }

            const rawSkuVal = skuIdx !== null ? row[skuIdx] : '';
            const rawSku = rawSkuVal !== undefined && rawSkuVal !== null ? String(rawSkuVal).trim() : '';
            const normalizedSku = normalizeSku(rawSku);

            const nameVal = nameIdx !== null ? row[nameIdx] : '';
            const name = nameVal !== undefined && nameVal !== null ? String(nameVal).trim() : '';

            const wholesalePrice = wholesaleIdx !== null ? parsePrice(row[wholesaleIdx]) : null;
            const rrcPrice = rrcIdx !== null ? parsePrice(row[rrcIdx]) : null;

            const stockRawVal = stockIdx !== null ? row[stockIdx] : undefined;
            const stock = stockIdx !== null
                ? parseStock(stockRawVal)
                : { inStock: false, stockQty: null, stockRaw: '' };

            // Skip category divider rows and empty entries
            if (!normalizedSku && rrcPrice === null && wholesalePrice === null) {
                skippedRows += 1;
                continue;
            }
            if (!name && !normalizedSku) {
                skippedRows += 1;
                continue;
            }

            const rowKey = normalizedSku || `${cfg.sheetName}::${name.toLowerCase().replace(/\s+/g, ' ')}`;
            const entry = {
                sheetName: cfg.sheetName,
                rawSku: rawSku || null,
                normalizedSku,
                rowKey,
                name: name || rawSku || 'Без названия',
                wholesalePrice,
                rrcPrice,
                stockRaw: stock.stockRaw,
                inStock: stock.inStock,
                stockQty: stock.stockQty,
            };

            rowMap.set(rowKey, entry);
        }
    }

    return {
        rows: Array.from(rowMap.values()),
        skippedRows,
        processedSheets,
    };
}

function parseGoogleSheetsUrl(url) {
    if (!url || typeof url !== 'string') return null;
    let parsed;
    try {
        parsed = new URL(url.trim());
    } catch (e) {
        return null;
    }

    const host = parsed.hostname.toLowerCase();
    const isAllowedHost =
        host === 'docs.google.com' ||
        host === 'drive.google.com';
    if (!isAllowedHost || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) {
        return null;
    }

    let spreadsheetId = null;
    const dMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
    if (dMatch) {
        spreadsheetId = dMatch[1];
    } else if (parsed.searchParams.get('id')) {
        const candidate = parsed.searchParams.get('id').trim();
        if (/^[a-zA-Z0-9_-]{15,}$/.test(candidate)) {
            spreadsheetId = candidate;
        }
    }

    if (!spreadsheetId) return null;

    let gid = parsed.searchParams.get('gid') || null;
    if (!gid && parsed.hash) {
        const gidMatch = parsed.hash.match(/gid=(\d+)/);
        if (gidMatch) gid = gidMatch[1];
    }

    return { spreadsheetId, gid };
}

function isZipOrXlsxBuffer(buf) {
    if (!Buffer.isBuffer(buf) || buf.length < 4) return false;
    // ZIP/XLSX magic: PK\x03\x04
    if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)) return true;
    // Legacy XLS magic: D0 CF 11 E0
    if (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) return true;
    return false;
}

async function fetchWithTimeout(url, timeoutMs = 25000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, {
            method: 'GET',
            redirect: 'follow',
            signal: controller.signal,
        });
    } finally {
        clearTimeout(timer);
    }
}

async function fetchViaGoogleSheetsApi(spreadsheetId, apiKey) {
    const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties.title&key=${encodeURIComponent(apiKey)}`;
    const metaRes = await fetchWithTimeout(metaUrl, 25000);
    if (!metaRes.ok) {
        const errText = await metaRes.text().catch(() => '');
        throw new Error(`Google Sheets API (${metaRes.status}): ${errText.slice(0, 200)}`);
    }
    const meta = await metaRes.json();
    const titles = (meta.sheets || []).map((s) => s.properties && s.properties.title).filter(Boolean);
    if (titles.length === 0) {
        throw new Error('В таблице Google Sheets не найдено листов.');
    }

    const wb = XLSX.utils.book_new();
    for (const title of titles) {
        const range = encodeURIComponent(`'${title.replace(/'/g, "''")}'`);
        const valUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}?valueRenderOption=UNFORMATTED_VALUE&key=${encodeURIComponent(apiKey)}`;
        const valRes = await fetchWithTimeout(valUrl, 30000);
        if (!valRes.ok) continue;
        const valJson = await valRes.json();
        const values = Array.isArray(valJson.values) ? valJson.values : [];
        const ws = XLSX.utils.aoa_to_sheet(values);
        XLSX.utils.book_append_sheet(wb, ws, title.slice(0, 31));
    }

    return {
        buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }),
        fileName: `${(meta.properties && meta.properties.title) || spreadsheetId}.xlsx`,
    };
}

async function fetchGoogleSheetsBuffer(url) {
    const parsed = parseGoogleSheetsUrl(url);
    if (!parsed) {
        throw new Error('Некорректная ссылка Google Sheets / Google Drive. Разрешены только ссылки docs.google.com и drive.google.com.');
    }

    const { spreadsheetId } = parsed;
    const exportUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=xlsx`;
    const downloadUrl = `https://drive.google.com/uc?export=download&id=${spreadsheetId}`;

    let sizeLimitHit = false;
    let lastStatus = null;

    // 1. Try native Google Sheets XLSX export
    try {
        const res = await fetchWithTimeout(exportUrl, 25000);
        lastStatus = res.status;
        if (res.ok) {
            const buf = Buffer.from(await res.arrayBuffer());
            if (isZipOrXlsxBuffer(buf)) {
                return { buffer: buf, spreadsheetId, fileName: `google_${spreadsheetId}.xlsx` };
            }
            const textPreview = buf.toString('utf8', 0, 500).toLowerCase();
            if (textPreview.includes('exportsizelimit') || textPreview.includes('too large')) {
                sizeLimitHit = true;
            }
        } else if (res.status === 403 || res.status === 413) {
            const bodyText = await res.text().catch(() => '');
            if (/too large|exportsizelimit/i.test(bodyText)) {
                sizeLimitHit = true;
            }
        }
    } catch (err) {
        if (err.name === 'AbortError') {
            throw new Error('Превышено время ожидания при загрузке таблицы из Google Sheets (25 сек).');
        }
    }

    // 2. Try direct Drive download (for uploaded .xlsx files like "Прайс ALPIN.xlsx")
    try {
        const res = await fetchWithTimeout(downloadUrl, 25000);
        lastStatus = res.status;
        if (res.ok) {
            const buf = Buffer.from(await res.arrayBuffer());
            if (isZipOrXlsxBuffer(buf)) {
                return { buffer: buf, spreadsheetId, fileName: `drive_${spreadsheetId}.xlsx` };
            }
        }
    } catch (err) {
        if (err.name === 'AbortError') {
            throw new Error('Превышено время ожидания при скачивании файла с Google Drive (25 сек).');
        }
    }

    // 3. Fallback to Google Sheets API v4 if API key is configured (handles >10 MB spreadsheets)
    if (process.env.GOOGLE_SHEETS_API_KEY) {
        try {
            const apiResult = await fetchViaGoogleSheetsApi(spreadsheetId, process.env.GOOGLE_SHEETS_API_KEY);
            return { ...apiResult, spreadsheetId };
        } catch (apiErr) {
            throw new Error(
                `Не удалось загрузить таблицу через Google Sheets API: ${apiErr.message}. Проверьте доступ «По ссылке» и ключ GOOGLE_SHEETS_API_KEY, либо загрузите файл .xlsx вручную.`
            );
        }
    }

    if (sizeLimitHit) {
        throw new Error(
            'Таблица слишком большая для прямого экспорта из Google Sheets (лимит Google — 10 МБ). Загрузите прайс-лист файлом .xlsx с компьютера или попросите программиста задать GOOGLE_SHEETS_API_KEY на сервере.'
        );
    }

    throw new Error(
        `Не удалось скачать прайс-лист по ссылке Google Sheets (HTTP ${lastStatus || 'ERR'}). Убедитесь, что у таблицы включён доступ «Все, у кого есть ссылка» (или загрузите файл .xlsx вручную). Для таблиц больше 10 МБ требуется переменная GOOGLE_SHEETS_API_KEY на сервере.`
    );
}

module.exports = {
    normalizeSku,
    parsePrice,
    parseStock,
    inspectWorkbook,
    extractRowsFromWorkbook,
    parseGoogleSheetsUrl,
    fetchGoogleSheetsBuffer,
};
