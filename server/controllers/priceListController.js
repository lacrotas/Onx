const { Op } = require('sequelize');
const ApiError = require('../error/ApiError');
const {
    Item,
    Category,
    PriceList,
    PriceListItem,
    PriceImportBatch,
    PriceChangeLog,
} = require('../models/models');
const {
    normalizeSku,
    inspectWorkbook,
    extractRowsFromWorkbook,
    parseGoogleSheetsUrl,
    fetchGoogleSheetsBuffer,
} = require('../utils/priceListParser');
const {
    previewImport,
    applyImport,
    recalculateSiteItem,
    recalculateAllLinkedItemsForPriceList,
    revertBatch,
} = require('../services/PriceSyncService');

function parseBool(val, fallback = undefined) {
    if (val === undefined || val === null) return fallback;
    if (typeof val === 'boolean') return val;
    if (val === 'true' || val === '1' || val === 1) return true;
    if (val === 'false' || val === '0' || val === 0) return false;
    return fallback;
}

function parseJsonBody(val, fallback = null) {
    if (val === undefined || val === null || val === '') return fallback;
    if (typeof val === 'object') return val;
    try {
        return JSON.parse(val);
    } catch (e) {
        return fallback;
    }
}

async function resolveWorkbookSource(req, savedPriceList = null) {
    const uploadedFile = req.files && (req.files.file || req.files.priceFile);
    if (uploadedFile && uploadedFile.data) {
        return {
            buffer: uploadedFile.data,
            fileName: uploadedFile.name || 'price.xlsx',
            sourceType: 'file',
            googleUrl: null,
            googleSheetId: null,
        };
    }

    const googleUrlRaw = (req.body && req.body.googleUrl) || '';
    const useSavedUrl = parseBool(req.body && req.body.useSavedUrl, false);
    const targetUrl = String(googleUrlRaw).trim() || (useSavedUrl && savedPriceList ? savedPriceList.googleUrl : '');

    if (targetUrl) {
        const fetched = await fetchGoogleSheetsBuffer(targetUrl);
        return {
            buffer: fetched.buffer,
            fileName: fetched.fileName,
            sourceType: 'google_sheets',
            googleUrl: targetUrl,
            googleSheetId: fetched.spreadsheetId,
        };
    }

    throw ApiError.badRequest('Загрузите файл (.xlsx / .xls / .csv) или укажите ссылку Google Sheets.');
}

async function getPriceListStatsMap(priceListIds) {
    const statsMap = new Map();
    for (const id of priceListIds) {
        statsMap.set(id, { total: 0, matched: 0, unmatched: 0, ignored: 0, inStock: 0, missing: 0 });
    }
    if (priceListIds.length === 0) return statsMap;

    const rows = await PriceListItem.findAll({
        where: { priceListId: { [Op.in]: priceListIds } },
        attributes: ['priceListId', 'itemId', 'isIgnored', 'inStock', 'isPresentInLastImport'],
        raw: true,
    });

    for (const r of rows) {
        const st = statsMap.get(r.priceListId);
        if (!st) continue;
        st.total += 1;
        if (r.isIgnored) {
            st.ignored += 1;
        } else {
            if (r.itemId) st.matched += 1;
            else st.unmatched += 1;
            if (!r.isPresentInLastImport) st.missing += 1;
            else if (r.inStock) st.inStock += 1;
        }
    }
    return statsMap;
}

class PriceListController {
    async getAll(req, res, next) {
        try {
            const lists = await PriceList.findAll({
                order: [['priority', 'ASC'], ['id', 'ASC']],
            });
            const statsMap = await getPriceListStatsMap(lists.map((l) => l.id));
            const payload = lists.map((list) => ({
                ...list.toJSON(),
                stats: statsMap.get(list.id) || { total: 0, matched: 0, unmatched: 0, ignored: 0, inStock: 0, missing: 0 },
            }));
            return res.json(payload);
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async create(req, res, next) {
        try {
            const name = String((req.body && req.body.name) || '').trim();
            if (!name) {
                return next(ApiError.badRequest('Укажите название поставщика / прайс-листа.'));
            }

            const googleUrl = String((req.body && req.body.googleUrl) || '').trim() || null;
            let googleSheetId = null;
            let sourceType = req.body.sourceType === 'google_sheets' || Boolean(googleUrl) ? 'google_sheets' : 'file';

            if (googleUrl) {
                const parsed = parseGoogleSheetsUrl(googleUrl);
                if (!parsed) {
                    return next(ApiError.badRequest('Некорректная ссылка Google Sheets / Google Drive.'));
                }
                googleSheetId = parsed.spreadsheetId;
            }

            const priorityNum = parseInt(req.body.priority, 10);
            const created = await PriceList.create({
                name,
                sourceType,
                googleUrl,
                googleSheetId,
                sheetConfigs: Array.isArray(req.body.sheetConfigs) ? req.body.sheetConfigs : [],
                autoStockEnabled: parseBool(req.body.autoStockEnabled, true),
                autoHideWhenOutOfStock: parseBool(req.body.autoHideWhenOutOfStock, false),
                autoRrcEnabled: parseBool(req.body.autoRrcEnabled, true),
                priority: Number.isFinite(priorityNum) ? priorityNum : 100,
            });

            return res.status(201).json({
                ...created.toJSON(),
                stats: { total: 0, matched: 0, unmatched: 0, ignored: 0, inStock: 0, missing: 0 },
            });
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async update(req, res, next) {
        try {
            const id = parseInt(req.params.id, 10);
            const priceList = await PriceList.findByPk(id);
            if (!priceList) {
                return next(ApiError.notFound('Прайс-лист не найден.'));
            }

            const prevAutoStock = priceList.autoStockEnabled;
            const prevAutoHide = priceList.autoHideWhenOutOfStock;
            const prevAutoRrc = priceList.autoRrcEnabled;
            const prevPriority = priceList.priority;

            const updates = {};
            if (req.body.name !== undefined) {
                const trimmed = String(req.body.name).trim();
                if (!trimmed) return next(ApiError.badRequest('Название не может быть пустым.'));
                updates.name = trimmed;
            }
            if (req.body.sourceType !== undefined) {
                updates.sourceType = req.body.sourceType === 'google_sheets' ? 'google_sheets' : 'file';
            }
            if (req.body.googleUrl !== undefined) {
                const trimmed = String(req.body.googleUrl || '').trim();
                if (trimmed) {
                    const parsed = parseGoogleSheetsUrl(trimmed);
                    if (!parsed) {
                        return next(ApiError.badRequest('Некорректная ссылка Google Sheets / Google Drive.'));
                    }
                    updates.googleUrl = trimmed;
                    updates.googleSheetId = parsed.spreadsheetId;
                } else {
                    updates.googleUrl = null;
                    updates.googleSheetId = null;
                }
            }
            if (req.body.sheetConfigs !== undefined) {
                const parsedConfigs = parseJsonBody(req.body.sheetConfigs, []);
                if (Array.isArray(parsedConfigs)) updates.sheetConfigs = parsedConfigs;
            }
            if (req.body.autoStockEnabled !== undefined) {
                updates.autoStockEnabled = parseBool(req.body.autoStockEnabled, priceList.autoStockEnabled);
            }
            if (req.body.autoHideWhenOutOfStock !== undefined) {
                updates.autoHideWhenOutOfStock = parseBool(req.body.autoHideWhenOutOfStock, priceList.autoHideWhenOutOfStock);
            }
            if (req.body.autoRrcEnabled !== undefined) {
                updates.autoRrcEnabled = parseBool(req.body.autoRrcEnabled, priceList.autoRrcEnabled);
            }
            if (req.body.priority !== undefined) {
                const p = parseInt(req.body.priority, 10);
                if (Number.isFinite(p)) updates.priority = p;
            }

            await priceList.update(updates);

            const rulesChanged =
                priceList.autoStockEnabled !== prevAutoStock ||
                priceList.autoHideWhenOutOfStock !== prevAutoHide ||
                priceList.autoRrcEnabled !== prevAutoRrc ||
                priceList.priority !== prevPriority;

            if (rulesChanged && parseBool(req.body.recalculate, false)) {
                await recalculateAllLinkedItemsForPriceList(priceList.id);
            }

            const statsMap = await getPriceListStatsMap([priceList.id]);
            return res.json({
                ...priceList.toJSON(),
                stats: statsMap.get(priceList.id),
            });
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async remove(req, res, next) {
        try {
            const id = parseInt(req.params.id, 10);
            const priceList = await PriceList.findByPk(id);
            if (!priceList) {
                return next(ApiError.notFound('Прайс-лист не найден.'));
            }
            await priceList.destroy();
            return res.json({ ok: true, id });
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async inspectSource(req, res, next) {
        try {
            let saved = null;
            if (req.body && req.body.priceListId) {
                saved = await PriceList.findByPk(parseInt(req.body.priceListId, 10));
            }
            const source = await resolveWorkbookSource(req, saved);
            const info = inspectWorkbook(source.buffer);

            // Merge saved sheetConfigs if available
            const savedMap = new Map();
            if (saved && Array.isArray(saved.sheetConfigs)) {
                for (const cfg of saved.sheetConfigs) {
                    if (cfg && cfg.sheetName) savedMap.set(cfg.sheetName, cfg);
                }
            }

            const sheets = info.sheets.map((s) => {
                const prev = savedMap.get(s.sheetName);
                return {
                    ...s,
                    savedConfig: prev || null,
                };
            });

            return res.json({
                sourceType: source.sourceType,
                fileName: source.fileName,
                googleUrl: source.googleUrl,
                googleSheetId: source.googleSheetId,
                sheetNames: info.sheetNames,
                sheets,
            });
        } catch (err) {
            if (err instanceof ApiError) return next(err);
            return next(ApiError.badRequest(err.message));
        }
    }

    async previewImportById(req, res, next) {
        try {
            const id = parseInt(req.params.id, 10);
            const priceList = await PriceList.findByPk(id);
            if (!priceList) {
                return next(ApiError.notFound('Прайс-лист не найден.'));
            }

            const source = await resolveWorkbookSource(req, priceList);
            const sheetConfigs = parseJsonBody(req.body.sheetConfigs, priceList.sheetConfigs || []);
            if (!Array.isArray(sheetConfigs) || !sheetConfigs.some((s) => s && s.enabled)) {
                return next(ApiError.badRequest('Выберите хотя бы один активный лист прайс-листа.'));
            }

            const extracted = extractRowsFromWorkbook(source.buffer, sheetConfigs);
            const autoMatchBySku = parseBool(req.body.autoMatchBySku, true);

            const preview = await previewImport({
                priceList,
                parsedRows: extracted.rows,
                autoMatchBySku,
            });

            return res.json({
                fileName: source.fileName,
                sourceType: source.sourceType,
                processedSheets: extracted.processedSheets,
                skippedRows: extracted.skippedRows,
                ...preview,
            });
        } catch (err) {
            if (err instanceof ApiError) return next(err);
            return next(ApiError.badRequest(err.message));
        }
    }

    async applyImportById(req, res, next) {
        try {
            const id = parseInt(req.params.id, 10);
            const priceList = await PriceList.findByPk(id);
            if (!priceList) {
                return next(ApiError.notFound('Прайс-лист не найден.'));
            }

            const source = await resolveWorkbookSource(req, priceList);
            const sheetConfigs = parseJsonBody(req.body.sheetConfigs, priceList.sheetConfigs || []);
            if (!Array.isArray(sheetConfigs) || !sheetConfigs.some((s) => s && s.enabled)) {
                return next(ApiError.badRequest('Выберите хотя бы один активный лист прайс-листа.'));
            }

            // Persist latest sheet mapping and source info
            const metaUpdate = {
                sheetConfigs,
                sourceType: source.sourceType,
            };
            if (source.googleUrl) {
                metaUpdate.googleUrl = source.googleUrl;
                metaUpdate.googleSheetId = source.googleSheetId;
            }
            if (req.body.autoStockEnabled !== undefined) {
                metaUpdate.autoStockEnabled = parseBool(req.body.autoStockEnabled, priceList.autoStockEnabled);
            }
            if (req.body.autoHideWhenOutOfStock !== undefined) {
                metaUpdate.autoHideWhenOutOfStock = parseBool(req.body.autoHideWhenOutOfStock, priceList.autoHideWhenOutOfStock);
            }
            if (req.body.autoRrcEnabled !== undefined) {
                metaUpdate.autoRrcEnabled = parseBool(req.body.autoRrcEnabled, priceList.autoRrcEnabled);
            }
            if (req.body.priority !== undefined) {
                const p = parseInt(req.body.priority, 10);
                if (Number.isFinite(p)) metaUpdate.priority = p;
            }
            await priceList.update(metaUpdate);

            const extracted = extractRowsFromWorkbook(source.buffer, sheetConfigs);
            const autoMatchBySku = parseBool(req.body.autoMatchBySku, true);
            const appliedBy = (req.user && (req.user.mail || req.user.email || req.user.login)) || 'admin';

            const result = await applyImport({
                priceList,
                parsedRows: extracted.rows,
                fileName: source.fileName,
                sourceType: source.sourceType,
                appliedBy,
                autoMatchBySku,
            });

            const statsMap = await getPriceListStatsMap([priceList.id]);
            return res.json({
                batch: result.batch,
                summary: result.summary,
                logsCreated: result.logsCreated,
                skippedRows: extracted.skippedRows,
                priceList: {
                    ...priceList.toJSON(),
                    stats: statsMap.get(priceList.id),
                },
            });
        } catch (err) {
            if (err instanceof ApiError) return next(err);
            return next(ApiError.badRequest(err.message));
        }
    }

    async getItems(req, res, next) {
        try {
            const id = parseInt(req.params.id, 10);
            const {
                status = 'all',
                sheet = '',
                search = '',
                page = '1',
                limit = '50',
            } = req.query;

            const where = { priceListId: id };
            if (sheet) where.sheetName = sheet;

            switch (status) {
                case 'matched':
                    where.itemId = { [Op.ne]: null };
                    where.isIgnored = false;
                    break;
                case 'unmatched':
                    where.itemId = null;
                    where.isIgnored = false;
                    break;
                case 'ignored':
                    where.isIgnored = true;
                    break;
                case 'inStock':
                    where.inStock = true;
                    where.isPresentInLastImport = true;
                    where.isIgnored = false;
                    break;
                case 'outOfStock':
                    where.isIgnored = false;
                    where[Op.or] = [{ inStock: false }, { isPresentInLastImport: false }];
                    break;
                case 'missing':
                    where.isPresentInLastImport = false;
                    where.isIgnored = false;
                    break;
                default:
                    break;
            }

            if (search && String(search).trim()) {
                const q = `%${String(search).trim()}%`;
                const searchCond = {
                    [Op.or]: [
                        { rawSku: { [Op.iLike]: q } },
                        { name: { [Op.iLike]: q } },
                    ],
                };
                if (where[Op.or]) {
                    const prevOr = where[Op.or];
                    delete where[Op.or];
                    where[Op.and] = [{ [Op.or]: prevOr }, searchCond];
                } else {
                    where[Op.or] = searchCond[Op.or];
                }
            }

            const pageNum = Math.max(1, parseInt(page, 10) || 1);
            const limitNum = Math.min(200, Math.max(10, parseInt(limit, 10) || 50));
            const offset = (pageNum - 1) * limitNum;

            const { count, rows } = await PriceListItem.findAndCountAll({
                where,
                include: [
                    {
                        model: Item,
                        as: 'item',
                        attributes: ['id', 'name', 'barcode', 'price', 'isExist', 'isShowed', 'autoStock', 'autoRrc', 'wholesalePrice'],
                        required: false,
                    },
                ],
                order: [['isIgnored', 'ASC'], ['id', 'ASC']],
                limit: limitNum,
                offset,
            });

            const sheetsRows = await PriceListItem.findAll({
                where: { priceListId: id },
                attributes: ['sheetName'],
                group: ['sheetName'],
                raw: true,
            });

            const statsMap = await getPriceListStatsMap([id]);

            return res.json({
                rows,
                total: count,
                page: pageNum,
                limit: limitNum,
                totalPages: Math.max(1, Math.ceil(count / limitNum)),
                sheets: sheetsRows.map((s) => s.sheetName).filter(Boolean),
                stats: statsMap.get(id),
            });
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async autoMatch(req, res, next) {
        try {
            const id = parseInt(req.params.id, 10);
            const priceList = await PriceList.findByPk(id);
            if (!priceList) {
                return next(ApiError.notFound('Прайс-лист не найден.'));
            }

            const [unmatchedRows, allItems] = await Promise.all([
                PriceListItem.findAll({
                    where: {
                        priceListId: id,
                        itemId: null,
                        isIgnored: false,
                        normalizedSku: { [Op.ne]: null },
                    },
                }),
                Item.findAll({ attributes: ['id', 'barcode'] }),
            ]);

            const barcodeMap = new Map();
            for (const item of allItems) {
                const norm = normalizeSku(item.barcode);
                if (norm && !barcodeMap.has(norm)) {
                    barcodeMap.set(norm, item.id);
                }
            }

            let matchedCount = 0;
            const touchedItemIds = new Set();

            for (const row of unmatchedRows) {
                const targetId = barcodeMap.get(row.normalizedSku);
                if (!targetId) continue;
                await row.update({ itemId: targetId });
                touchedItemIds.add(targetId);
                matchedCount += 1;
            }

            if (parseBool(req.body && req.body.recalculate, true)) {
                for (const itemId of touchedItemIds) {
                    await recalculateSiteItem(itemId);
                }
            }

            const statsMap = await getPriceListStatsMap([id]);
            return res.json({
                matchedCount,
                recalculatedItems: touchedItemIds.size,
                stats: statsMap.get(id),
            });
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async linkItem(req, res, next) {
        try {
            const rowId = parseInt(req.params.rowId, 10);
            const row = await PriceListItem.findByPk(rowId);
            if (!row) {
                return next(ApiError.notFound('Позиция прайс-листа не найдена.'));
            }

            const prevItemId = row.itemId;
            const nextItemId = req.body.itemId === null || req.body.itemId === '' || req.body.itemId === undefined
                ? null
                : parseInt(req.body.itemId, 10);

            if (nextItemId !== null) {
                const target = await Item.findByPk(nextItemId);
                if (!target) {
                    return next(ApiError.notFound('Товар на сайте не найден.'));
                }
            }

            await row.update({ itemId: nextItemId });

            if (parseBool(req.body.recalculate, true)) {
                if (prevItemId && prevItemId !== nextItemId) {
                    await recalculateSiteItem(prevItemId);
                }
                if (nextItemId) {
                    await recalculateSiteItem(nextItemId);
                }
            }

            const updated = await PriceListItem.findByPk(rowId, {
                include: [
                    {
                        model: Item,
                        as: 'item',
                        attributes: ['id', 'name', 'barcode', 'price', 'isExist', 'isShowed', 'autoStock', 'autoRrc', 'wholesalePrice'],
                        required: false,
                    },
                ],
            });
            return res.json(updated);
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async toggleIgnore(req, res, next) {
        try {
            const rowId = parseInt(req.params.rowId, 10);
            const row = await PriceListItem.findByPk(rowId);
            if (!row) {
                return next(ApiError.notFound('Позиция прайс-листа не найдена.'));
            }

            const isIgnored = parseBool(req.body.isIgnored, !row.isIgnored);
            await row.update({ isIgnored });

            if (row.itemId) {
                await recalculateSiteItem(row.itemId);
            }

            return res.json(row);
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async updateRowOverrides(req, res, next) {
        try {
            const rowId = parseInt(req.params.rowId, 10);
            const row = await PriceListItem.findByPk(rowId);
            if (!row) {
                return next(ApiError.notFound('Позиция прайс-листа не найдена.'));
            }

            const updates = {};
            if (req.body.autoStockOverride !== undefined) {
                updates.autoStockOverride = req.body.autoStockOverride === null
                    ? null
                    : parseBool(req.body.autoStockOverride, null);
            }
            if (req.body.autoRrcOverride !== undefined) {
                updates.autoRrcOverride = req.body.autoRrcOverride === null
                    ? null
                    : parseBool(req.body.autoRrcOverride, null);
            }
            await row.update(updates);

            if (row.itemId && parseBool(req.body.recalculate, true)) {
                await recalculateSiteItem(row.itemId);
            }

            const updated = await PriceListItem.findByPk(rowId, {
                include: [
                    {
                        model: Item,
                        as: 'item',
                        attributes: ['id', 'name', 'barcode', 'price', 'isExist', 'isShowed', 'autoStock', 'autoRrc', 'wholesalePrice'],
                        required: false,
                    },
                ],
            });
            return res.json(updated);
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async searchSiteItems(req, res, next) {
        try {
            const query = String(req.query.q || '').trim();
            const priceListItemId = req.query.priceListItemId ? parseInt(req.query.priceListItemId, 10) : null;

            let where = {};
            if (query) {
                const pattern = `%${query}%`;
                where = {
                    [Op.or]: [
                        { name: { [Op.iLike]: pattern } },
                        { barcode: { [Op.iLike]: pattern } },
                    ],
                };
            } else if (priceListItemId) {
                const plItem = await PriceListItem.findByPk(priceListItemId);
                if (plItem) {
                    const conds = [];
                    if (plItem.rawSku) {
                        conds.push({ barcode: { [Op.iLike]: `%${plItem.rawSku}%` } });
                        conds.push({ name: { [Op.iLike]: `%${plItem.rawSku}%` } });
                    }
                    const words = String(plItem.name || '')
                        .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
                        .split(/\s+/)
                        .filter((w) => w.length >= 4)
                        .slice(0, 3);
                    for (const w of words) {
                        conds.push({ name: { [Op.iLike]: `%${w}%` } });
                    }
                    if (conds.length > 0) {
                        where = { [Op.or]: conds };
                    }
                }
            }

            const items = await Item.findAll({
                where,
                attributes: ['id', 'name', 'barcode', 'price', 'isExist', 'isShowed', 'autoStock', 'autoRrc', 'wholesalePrice', 'categoryId'],
                include: [{ model: Category, attributes: ['id', 'name'], required: false }],
                order: [['name', 'ASC']],
                limit: 25,
            });

            return res.json(items);
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async updateItemAutoSettings(req, res, next) {
        try {
            const itemId = parseInt(req.params.itemId, 10);
            const item = await Item.findByPk(itemId);
            if (!item) {
                return next(ApiError.notFound('Товар не найден.'));
            }

            const updates = {};
            if (req.body.autoStock !== undefined) {
                updates.autoStock = parseBool(req.body.autoStock, item.autoStock);
            }
            if (req.body.autoRrc !== undefined) {
                updates.autoRrc = parseBool(req.body.autoRrc, item.autoRrc);
            }

            await item.update(updates);

            if (parseBool(req.body.recalculate, true)) {
                await recalculateSiteItem(itemId);
                await item.reload();
            }

            return res.json(item);
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async getBatches(req, res, next) {
        try {
            const where = {};
            if (req.query.priceListId) {
                where.priceListId = parseInt(req.query.priceListId, 10);
            }
            const limit = Math.min(100, Math.max(5, parseInt(req.query.limit, 10) || 30));

            const batches = await PriceImportBatch.findAll({
                where,
                include: [
                    { model: PriceList, as: 'priceList', attributes: ['id', 'name', 'sourceType'] },
                ],
                order: [['createdAt', 'DESC']],
                limit,
            });

            return res.json(batches);
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async getLogs(req, res, next) {
        try {
            const {
                priceListId,
                batchId,
                changeType,
                search,
                onlySite,
                dateFrom,
                dateTo,
                page = '1',
                limit = '50',
            } = req.query;

            const where = {};
            if (priceListId) where.priceListId = parseInt(priceListId, 10);
            if (batchId) where.batchId = parseInt(batchId, 10);
            if (changeType && changeType !== 'all') where.changeType = changeType;
            if (parseBool(onlySite, false)) where.appliedToSite = true;

            if (dateFrom || dateTo) {
                where.createdAt = {};
                if (dateFrom) where.createdAt[Op.gte] = new Date(dateFrom);
                if (dateTo) {
                    const end = new Date(dateTo);
                    end.setHours(23, 59, 59, 999);
                    where.createdAt[Op.lte] = end;
                }
            }

            if (search && String(search).trim()) {
                const q = `%${String(search).trim()}%`;
                where[Op.or] = [
                    { sku: { [Op.iLike]: q } },
                    { productName: { [Op.iLike]: q } },
                ];
            }

            const pageNum = Math.max(1, parseInt(page, 10) || 1);
            const limitNum = Math.min(200, Math.max(10, parseInt(limit, 10) || 50));
            const offset = (pageNum - 1) * limitNum;

            const { count, rows } = await PriceChangeLog.findAndCountAll({
                where,
                include: [
                    { model: PriceList, as: 'priceList', attributes: ['id', 'name'] },
                    { model: PriceImportBatch, as: 'batch', attributes: ['id', 'status', 'fileName', 'createdAt'] },
                ],
                order: [['createdAt', 'DESC'], ['id', 'DESC']],
                limit: limitNum,
                offset,
            });

            return res.json({
                rows,
                total: count,
                page: pageNum,
                limit: limitNum,
                totalPages: Math.max(1, Math.ceil(count / limitNum)),
            });
        } catch (err) {
            return next(ApiError.internal(err.message));
        }
    }

    async revertBatchById(req, res, next) {
        try {
            const batchId = parseInt(req.params.batchId, 10);
            const result = await revertBatch(batchId);
            return res.json(result);
        } catch (err) {
            return next(ApiError.badRequest(err.message));
        }
    }
}

module.exports = new PriceListController();
