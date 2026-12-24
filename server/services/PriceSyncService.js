const sequelize = require('../db');
const { Op } = require('sequelize');
const {
    Item,
    PriceList,
    PriceListItem,
    PriceImportBatch,
    PriceChangeLog,
} = require('../models/models');
const { normalizeSku } = require('../utils/priceListParser');

function toNumberOrNull(val) {
    if (val === undefined || val === null || val === '') return null;
    const num = Number(val);
    return Number.isFinite(num) ? Number(num.toFixed(2)) : null;
}

function formatSitePrice(num) {
    if (num === undefined || num === null || !Number.isFinite(Number(num))) return null;
    const n = Number(num);
    if (Math.abs(n - Math.round(n)) < 0.001) {
        return String(Math.round(n));
    }
    return String(Number(n.toFixed(2)));
}

function pricesDiffer(a, b) {
    const na = toNumberOrNull(a);
    const nb = toNumberOrNull(b);
    if (na === null && nb === null) return false;
    if (na === null || nb === null) return true;
    return Math.abs(na - nb) >= 0.01;
}

function computeEffectiveSiteState(item, allLinksForItem) {
    const activeLinks = (allLinksForItem || []).filter((l) => l && !l.isIgnored && l.priceList);
    const currentPrice = item.price !== undefined && item.price !== null ? String(item.price) : '';
    const currentIsExist = Boolean(item.isExist);
    const currentIsShowed = Boolean(item.isShowed);
    const currentWholesale = toNumberOrNull(item.wholesalePrice);

    let nextPrice = currentPrice;
    let nextIsExist = currentIsExist;
    let nextIsShowed = currentIsShowed;
    let nextWholesale = currentWholesale;

    let priceWinner = null;
    let stockUpdated = false;
    let priceUpdated = false;
    let visibilityUpdated = false;
    let wholesaleUpdated = false;

    if (activeLinks.length === 0) {
        return {
            nextPrice,
            nextIsExist,
            nextIsShowed,
            nextWholesale,
            changed: false,
            stockUpdated,
            priceUpdated,
            visibilityUpdated,
            wholesaleUpdated,
            priceWinner: null,
        };
    }

    // 1. Stock calculation
    const stockLinks = activeLinks.filter((l) => {
        if (l.autoStockOverride === false) return false;
        if (l.autoStockOverride === true) return true;
        return Boolean(l.priceList.autoStockEnabled);
    });

    if (item.autoStock !== false && stockLinks.length > 0) {
        const computedExist = stockLinks.some((l) => Boolean(l.isPresentInLastImport) && Boolean(l.inStock));
        if (computedExist !== currentIsExist) {
            nextIsExist = computedExist;
            stockUpdated = true;
        }

        const hideLinks = stockLinks.filter((l) => Boolean(l.priceList.autoHideWhenOutOfStock));
        if (!computedExist && hideLinks.length === stockLinks.length && currentIsShowed !== false) {
            nextIsShowed = false;
            visibilityUpdated = true;
        } else if (computedExist && stockLinks.some((l) => Boolean(l.isPresentInLastImport) && Boolean(l.inStock) && Boolean(l.priceList.autoHideWhenOutOfStock))) {
            if (currentIsShowed !== true) {
                nextIsShowed = true;
                visibilityUpdated = true;
            }
        }
    }

    // 2. RRC price calculation
    const rrcCandidates = activeLinks
        .filter((l) => {
            if (l.autoRrcOverride === false) return false;
            if (l.autoRrcOverride !== true && !l.priceList.autoRrcEnabled) return false;
            const rrc = toNumberOrNull(l.rrcPrice);
            return Boolean(l.isPresentInLastImport) && rrc !== null && rrc > 0;
        })
        .sort((a, b) => {
            const stockA = a.inStock ? 0 : 1;
            const stockB = b.inStock ? 0 : 1;
            if (stockA !== stockB) return stockA - stockB;
            const prioA = Number(a.priceList.priority ?? 100);
            const prioB = Number(b.priceList.priority ?? 100);
            if (prioA !== prioB) return prioA - prioB;
            return (toNumberOrNull(a.rrcPrice) || 0) - (toNumberOrNull(b.rrcPrice) || 0);
        });

    if (item.autoRrc !== false && rrcCandidates.length > 0) {
        priceWinner = rrcCandidates[0];
        const candidateStr = formatSitePrice(toNumberOrNull(priceWinner.rrcPrice));
        if (candidateStr !== null && pricesDiffer(currentPrice, candidateStr)) {
            nextPrice = candidateStr;
            priceUpdated = true;
        }
    }

    // 3. Wholesale (reference cost) calculation
    const winnerWholesale = priceWinner ? toNumberOrNull(priceWinner.wholesalePrice) : null;
    if (winnerWholesale !== null) {
        nextWholesale = winnerWholesale;
    } else {
        const wholesalePool = activeLinks
            .filter((l) => Boolean(l.isPresentInLastImport) && toNumberOrNull(l.wholesalePrice) !== null)
            .sort((a, b) => {
                const stockA = a.inStock ? 0 : 1;
                const stockB = b.inStock ? 0 : 1;
                if (stockA !== stockB) return stockA - stockB;
                return (toNumberOrNull(a.wholesalePrice) || 0) - (toNumberOrNull(b.wholesalePrice) || 0);
            });
        if (wholesalePool.length > 0) {
            nextWholesale = toNumberOrNull(wholesalePool[0].wholesalePrice);
        }
    }

    if (pricesDiffer(currentWholesale, nextWholesale)) {
        wholesaleUpdated = true;
    }

    return {
        nextPrice,
        nextIsExist,
        nextIsShowed,
        nextWholesale,
        changed: stockUpdated || priceUpdated || visibilityUpdated || wholesaleUpdated,
        stockUpdated,
        priceUpdated,
        visibilityUpdated,
        wholesaleUpdated,
        priceWinner,
    };
}

function buildItemBarcodeIndex(allSiteItems) {
    const map = new Map();
    for (const item of allSiteItems) {
        const norm = normalizeSku(item.barcode);
        if (norm && !map.has(norm)) {
            map.set(norm, item);
        }
    }
    return map;
}

function createEmptySummary(totalRows) {
    return {
        totalRows,
        added: 0,
        removed: 0,
        rrcUp: 0,
        rrcDown: 0,
        wholesaleUp: 0,
        wholesaleDown: 0,
        stockIn: 0,
        stockOut: 0,
        autoMatched: 0,
        sitePriceUpdated: 0,
        siteStockUpdated: 0,
        siteVisibilityUpdated: 0,
        siteItemsTouched: 0,
    };
}

function diffSupplierRows({ existingItems, parsedRows, autoMatchBySku, siteItemsById, barcodeIndex }) {
    const existingByKey = new Map();
    for (const row of existingItems) {
        existingByKey.set(row.rowKey, row);
    }

    const parsedKeys = new Set();
    const changes = [];
    const autoMatches = [];
    const virtualLinksByKey = new Map();
    const summary = createEmptySummary(parsedRows.length);

    for (const parsed of parsedRows) {
        parsedKeys.add(parsed.rowKey);
        const existing = existingByKey.get(parsed.rowKey);

        if (!existing) {
            let matchedItemId = null;
            let matchedItemName = null;
            if (autoMatchBySku && parsed.normalizedSku && barcodeIndex.has(parsed.normalizedSku)) {
                const matched = barcodeIndex.get(parsed.normalizedSku);
                matchedItemId = matched.id;
                matchedItemName = matched.name;
                summary.autoMatched += 1;
                autoMatches.push({
                    rowKey: parsed.rowKey,
                    sku: parsed.rawSku,
                    supplierName: parsed.name,
                    itemId: matched.id,
                    itemName: matched.name,
                });
            }

            summary.added += 1;
            changes.push({
                rowKey: parsed.rowKey,
                priceListItemId: null,
                itemId: matchedItemId,
                itemName: matchedItemName,
                sku: parsed.rawSku,
                productName: parsed.name,
                changeType: 'item_added',
                field: 'presence',
                oldValue: null,
                newValue: parsed.inStock ? 'В наличии' : 'Нет в наличии',
                isIgnored: false,
            });

            virtualLinksByKey.set(parsed.rowKey, {
                rowKey: parsed.rowKey,
                ...parsed,
                isPresentInLastImport: true,
                isIgnored: false,
                itemId: matchedItemId,
                autoStockOverride: null,
                autoRrcOverride: null,
            });
            continue;
        }

        let resolvedItemId = existing.itemId || null;
        if (!resolvedItemId && !existing.isIgnored && autoMatchBySku && parsed.normalizedSku && barcodeIndex.has(parsed.normalizedSku)) {
            const matched = barcodeIndex.get(parsed.normalizedSku);
            resolvedItemId = matched.id;
            summary.autoMatched += 1;
            autoMatches.push({
                rowKey: parsed.rowKey,
                sku: parsed.rawSku,
                supplierName: parsed.name,
                itemId: matched.id,
                itemName: matched.name,
            });
        }

        const merged = {
            id: existing.id,
            rowKey: existing.rowKey,
            ...parsed,
            isPresentInLastImport: true,
            isIgnored: Boolean(existing.isIgnored),
            itemId: resolvedItemId,
            autoStockOverride: existing.autoStockOverride,
            autoRrcOverride: existing.autoRrcOverride,
        };
        virtualLinksByKey.set(existing.rowKey, merged);

        if (existing.isIgnored) {
            continue;
        }

        const siteItem = resolvedItemId ? siteItemsById.get(resolvedItemId) : null;

        // RRC diff
        if (pricesDiffer(existing.rrcPrice, parsed.rrcPrice)) {
            const oldN = toNumberOrNull(existing.rrcPrice);
            const newN = toNumberOrNull(parsed.rrcPrice);
            const isUp = newN !== null && (oldN === null || newN > oldN);
            const changeType = isUp ? 'rrc_up' : 'rrc_down';
            if (isUp) summary.rrcUp += 1;
            else summary.rrcDown += 1;
            changes.push({
                rowKey: existing.rowKey,
                priceListItemId: existing.id,
                itemId: resolvedItemId,
                itemName: siteItem ? siteItem.name : null,
                sku: parsed.rawSku,
                productName: parsed.name,
                changeType,
                field: 'rrcPrice',
                oldValue: oldN !== null ? String(oldN) : null,
                newValue: newN !== null ? String(newN) : null,
                isIgnored: false,
            });
        }

        // Wholesale diff
        if (pricesDiffer(existing.wholesalePrice, parsed.wholesalePrice)) {
            const oldN = toNumberOrNull(existing.wholesalePrice);
            const newN = toNumberOrNull(parsed.wholesalePrice);
            const isUp = newN !== null && (oldN === null || newN > oldN);
            const changeType = isUp ? 'wholesale_up' : 'wholesale_down';
            if (isUp) summary.wholesaleUp += 1;
            else summary.wholesaleDown += 1;
            changes.push({
                rowKey: existing.rowKey,
                priceListItemId: existing.id,
                itemId: resolvedItemId,
                itemName: siteItem ? siteItem.name : null,
                sku: parsed.rawSku,
                productName: parsed.name,
                changeType,
                field: 'wholesalePrice',
                oldValue: oldN !== null ? String(oldN) : null,
                newValue: newN !== null ? String(newN) : null,
                isIgnored: false,
            });
        }

        // Stock diff (also handles reappearing item)
        const prevEffectiveStock = Boolean(existing.isPresentInLastImport) && Boolean(existing.inStock);
        const nextEffectiveStock = Boolean(parsed.inStock);
        if (prevEffectiveStock !== nextEffectiveStock) {
            const changeType = nextEffectiveStock ? 'stock_in' : 'stock_out';
            if (nextEffectiveStock) summary.stockIn += 1;
            else summary.stockOut += 1;
            changes.push({
                rowKey: existing.rowKey,
                priceListItemId: existing.id,
                itemId: resolvedItemId,
                itemName: siteItem ? siteItem.name : null,
                sku: parsed.rawSku,
                productName: parsed.name,
                changeType,
                field: 'inStock',
                oldValue: prevEffectiveStock ? 'В наличии' : 'Нет в наличии',
                newValue: nextEffectiveStock ? 'В наличии' : 'Нет в наличии',
                isIgnored: false,
            });
        }
    }

    // Removed items (previously present, missing in new import)
    for (const existing of existingItems) {
        if (parsedKeys.has(existing.rowKey)) continue;
        const nextVirtual = {
            id: existing.id,
            rowKey: existing.rowKey,
            sheetName: existing.sheetName,
            rawSku: existing.rawSku,
            normalizedSku: existing.normalizedSku,
            name: existing.name,
            wholesalePrice: existing.wholesalePrice,
            rrcPrice: existing.rrcPrice,
            stockRaw: existing.stockRaw,
            inStock: false,
            stockQty: 0,
            isPresentInLastImport: false,
            isIgnored: Boolean(existing.isIgnored),
            itemId: existing.itemId || null,
            autoStockOverride: existing.autoStockOverride,
            autoRrcOverride: existing.autoRrcOverride,
        };
        virtualLinksByKey.set(existing.rowKey, nextVirtual);

        if (existing.isPresentInLastImport && !existing.isIgnored) {
            summary.removed += 1;
            const siteItem = existing.itemId ? siteItemsById.get(existing.itemId) : null;
            changes.push({
                rowKey: existing.rowKey,
                priceListItemId: existing.id,
                itemId: existing.itemId || null,
                itemName: siteItem ? siteItem.name : null,
                sku: existing.rawSku,
                productName: existing.name,
                changeType: 'item_removed',
                field: 'presence',
                oldValue: existing.inStock ? 'В наличии' : 'В прайсе',
                newValue: 'Исчез из прайса',
                isIgnored: false,
            });
        }
    }

    return {
        summary,
        changes,
        autoMatches,
        virtualLinksByKey,
    };
}

async function loadContextForImport(priceList) {
    const [existingItems, allSiteItems, otherLinks] = await Promise.all([
        PriceListItem.findAll({ where: { priceListId: priceList.id } }),
        Item.findAll({
            attributes: ['id', 'name', 'barcode', 'price', 'isExist', 'isShowed', 'autoStock', 'autoRrc', 'wholesalePrice'],
        }),
        PriceListItem.findAll({
            where: {
                priceListId: { [Op.ne]: priceList.id },
                itemId: { [Op.ne]: null },
                isIgnored: false,
            },
            include: [{ model: PriceList, as: 'priceList' }],
        }),
    ]);

    const siteItemsById = new Map();
    for (const item of allSiteItems) {
        siteItemsById.set(item.id, item);
    }

    const otherLinksByItemId = new Map();
    for (const link of otherLinks) {
        if (!otherLinksByItemId.has(link.itemId)) {
            otherLinksByItemId.set(link.itemId, []);
        }
        otherLinksByItemId.get(link.itemId).push(link);
    }

    const barcodeIndex = buildItemBarcodeIndex(allSiteItems);

    return {
        existingItems,
        siteItemsById,
        otherLinksByItemId,
        barcodeIndex,
    };
}

function computeSiteUpdatesForImport({ priceList, virtualLinksByKey, siteItemsById, otherLinksByItemId, summary }) {
    const currentLinksByItemId = new Map();
    for (const vl of virtualLinksByKey.values()) {
        if (!vl.itemId || vl.isIgnored) continue;
        if (!currentLinksByItemId.has(vl.itemId)) {
            currentLinksByItemId.set(vl.itemId, []);
        }
        currentLinksByItemId.get(vl.itemId).push({
            ...vl,
            priceList,
        });
    }

    const affectedItemIds = new Set(currentLinksByItemId.keys());
    const siteUpdates = [];

    for (const itemId of affectedItemIds) {
        const siteItem = siteItemsById.get(itemId);
        if (!siteItem) continue;

        const combinedLinks = [
            ...(otherLinksByItemId.get(itemId) || []),
            ...(currentLinksByItemId.get(itemId) || []),
        ];
        const state = computeEffectiveSiteState(siteItem, combinedLinks);
        if (!state.changed) continue;

        const snapshotBefore = {
            price: siteItem.price !== undefined && siteItem.price !== null ? String(siteItem.price) : '',
            isExist: Boolean(siteItem.isExist),
            isShowed: Boolean(siteItem.isShowed),
            wholesalePrice: toNumberOrNull(siteItem.wholesalePrice),
        };

        if (state.priceUpdated) summary.sitePriceUpdated += 1;
        if (state.stockUpdated) summary.siteStockUpdated += 1;
        if (state.visibilityUpdated) summary.siteVisibilityUpdated += 1;
        if (state.priceUpdated || state.stockUpdated || state.visibilityUpdated || state.wholesaleUpdated) {
            summary.siteItemsTouched += 1;
        }

        siteUpdates.push({
            itemId: siteItem.id,
            sku: siteItem.barcode || null,
            productName: siteItem.name,
            snapshotBefore,
            ...state,
        });
    }

    return siteUpdates;
}

async function previewImport({ priceList, parsedRows, autoMatchBySku = true }) {
    const ctx = await loadContextForImport(priceList);
    const { summary, changes, autoMatches, virtualLinksByKey } = diffSupplierRows({
        existingItems: ctx.existingItems,
        parsedRows,
        autoMatchBySku,
        siteItemsById: ctx.siteItemsById,
        barcodeIndex: ctx.barcodeIndex,
    });

    const siteUpdates = computeSiteUpdatesForImport({
        priceList,
        virtualLinksByKey,
        siteItemsById: ctx.siteItemsById,
        otherLinksByItemId: ctx.otherLinksByItemId,
        summary,
    });

    return {
        summary,
        priceChanges: changes.slice(0, 500),
        totalPriceChanges: changes.length,
        siteUpdates: siteUpdates.slice(0, 500).map((u) => ({
            itemId: u.itemId,
            sku: u.sku,
            productName: u.productName,
            oldPrice: u.snapshotBefore.price,
            newPrice: u.nextPrice,
            priceUpdated: u.priceUpdated,
            oldIsExist: u.snapshotBefore.isExist,
            newIsExist: u.nextIsExist,
            stockUpdated: u.stockUpdated,
            oldIsShowed: u.snapshotBefore.isShowed,
            newIsShowed: u.nextIsShowed,
            visibilityUpdated: u.visibilityUpdated,
            oldWholesale: u.snapshotBefore.wholesalePrice,
            newWholesale: u.nextWholesale,
            wholesaleUpdated: u.wholesaleUpdated,
        })),
        totalSiteUpdates: siteUpdates.length,
        autoMatches: autoMatches.slice(0, 200),
        totalAutoMatches: autoMatches.length,
    };
}

async function applyImport({
    priceList,
    parsedRows,
    fileName = null,
    sourceType = 'file',
    appliedBy = null,
    autoMatchBySku = true,
}) {
    const ctx = await loadContextForImport(priceList);
    const { summary, changes, virtualLinksByKey } = diffSupplierRows({
        existingItems: ctx.existingItems,
        parsedRows,
        autoMatchBySku,
        siteItemsById: ctx.siteItemsById,
        barcodeIndex: ctx.barcodeIndex,
    });

    const siteUpdates = computeSiteUpdatesForImport({
        priceList,
        virtualLinksByKey,
        siteItemsById: ctx.siteItemsById,
        otherLinksByItemId: ctx.otherLinksByItemId,
        summary,
    });

    const now = new Date();

    const result = await sequelize.transaction(async (transaction) => {
        const existingByKey = new Map(ctx.existingItems.map((e) => [e.rowKey, e]));
        const savedIdByKey = new Map();

        // 1. Upsert all supplier rows from the import
        for (const vl of virtualLinksByKey.values()) {
            const existing = existingByKey.get(vl.rowKey);
            if (existing) {
                await existing.update({
                    sheetName: vl.sheetName,
                    rawSku: vl.rawSku,
                    normalizedSku: vl.normalizedSku,
                    name: vl.name,
                    wholesalePrice: vl.wholesalePrice,
                    rrcPrice: vl.rrcPrice,
                    stockRaw: vl.stockRaw,
                    inStock: vl.inStock,
                    stockQty: vl.stockQty,
                    isPresentInLastImport: vl.isPresentInLastImport,
                    itemId: vl.itemId,
                    lastUpdatedAt: now,
                }, { transaction });
                savedIdByKey.set(vl.rowKey, existing.id);
            } else {
                const created = await PriceListItem.create({
                    priceListId: priceList.id,
                    sheetName: vl.sheetName,
                    rawSku: vl.rawSku,
                    normalizedSku: vl.normalizedSku,
                    rowKey: vl.rowKey,
                    name: vl.name,
                    wholesalePrice: vl.wholesalePrice,
                    rrcPrice: vl.rrcPrice,
                    stockRaw: vl.stockRaw,
                    inStock: vl.inStock,
                    stockQty: vl.stockQty,
                    isPresentInLastImport: vl.isPresentInLastImport,
                    isIgnored: false,
                    itemId: vl.itemId,
                    autoStockOverride: null,
                    autoRrcOverride: null,
                    lastUpdatedAt: now,
                }, { transaction });
                savedIdByKey.set(vl.rowKey, created.id);
            }
        }

        // 2. Create batch record
        const batch = await PriceImportBatch.create({
            priceListId: priceList.id,
            status: 'applied',
            sourceType,
            fileName,
            summary,
            appliedBy,
        }, { transaction });

        // 3. Apply site Item updates and prepare change log rows
        const logEntries = [];

        for (const ch of changes) {
            logEntries.push({
                batchId: batch.id,
                priceListId: priceList.id,
                priceListItemId: ch.priceListItemId || savedIdByKey.get(ch.rowKey) || null,
                itemId: ch.itemId || null,
                sku: ch.sku || null,
                productName: ch.productName,
                changeType: ch.changeType,
                field: ch.field,
                oldValue: ch.oldValue,
                newValue: ch.newValue,
                appliedToSite: false,
                siteSnapshotBefore: null,
            });
        }

        for (const upd of siteUpdates) {
            const updatePayload = {};
            if (upd.priceUpdated) updatePayload.price = upd.nextPrice;
            if (upd.stockUpdated) updatePayload.isExist = upd.nextIsExist;
            if (upd.visibilityUpdated) updatePayload.isShowed = upd.nextIsShowed;
            if (upd.wholesaleUpdated) updatePayload.wholesalePrice = upd.nextWholesale;

            if (Object.keys(updatePayload).length > 0) {
                await Item.update(updatePayload, {
                    where: { id: upd.itemId },
                    transaction,
                });
            }

            if (upd.priceUpdated) {
                logEntries.push({
                    batchId: batch.id,
                    priceListId: priceList.id,
                    priceListItemId: null,
                    itemId: upd.itemId,
                    sku: upd.sku,
                    productName: upd.productName,
                    changeType: 'site_price_updated',
                    field: 'price',
                    oldValue: upd.snapshotBefore.price,
                    newValue: upd.nextPrice,
                    appliedToSite: true,
                    siteSnapshotBefore: upd.snapshotBefore,
                });
            }
            if (upd.stockUpdated) {
                logEntries.push({
                    batchId: batch.id,
                    priceListId: priceList.id,
                    priceListItemId: null,
                    itemId: upd.itemId,
                    sku: upd.sku,
                    productName: upd.productName,
                    changeType: 'site_stock_updated',
                    field: 'isExist',
                    oldValue: upd.snapshotBefore.isExist ? 'В наличии' : 'Нет в наличии',
                    newValue: upd.nextIsExist ? 'В наличии' : 'Нет в наличии',
                    appliedToSite: true,
                    siteSnapshotBefore: upd.snapshotBefore,
                });
            }
            if (upd.visibilityUpdated) {
                logEntries.push({
                    batchId: batch.id,
                    priceListId: priceList.id,
                    priceListItemId: null,
                    itemId: upd.itemId,
                    sku: upd.sku,
                    productName: upd.productName,
                    changeType: 'site_visibility_updated',
                    field: 'isShowed',
                    oldValue: upd.snapshotBefore.isShowed ? 'Виден' : 'Скрыт',
                    newValue: upd.nextIsShowed ? 'Виден' : 'Скрыт',
                    appliedToSite: true,
                    siteSnapshotBefore: upd.snapshotBefore,
                });
            }
        }

        // Insert logs in chunks to stay fast on large price lists
        const CHUNK_SIZE = 500;
        for (let i = 0; i < logEntries.length; i += CHUNK_SIZE) {
            await PriceChangeLog.bulkCreate(logEntries.slice(i, i + CHUNK_SIZE), { transaction });
        }

        // 4. Update supplier metadata
        await priceList.update({
            lastImportedAt: now,
            lastFileName: fileName || priceList.lastFileName,
            lastSummary: summary,
        }, { transaction });

        return {
            batch,
            summary,
            logsCreated: logEntries.length,
        };
    });

    return result;
}

async function recalculateSiteItem(itemId, transaction = undefined) {
    if (!itemId) return null;
    const item = await Item.findByPk(itemId, { transaction });
    if (!item) return null;

    const links = await PriceListItem.findAll({
        where: { itemId, isIgnored: false },
        include: [{ model: PriceList, as: 'priceList' }],
        transaction,
    });

    const state = computeEffectiveSiteState(item, links);
    if (!state.changed) return item;

    const payload = {};
    if (state.priceUpdated) payload.price = state.nextPrice;
    if (state.stockUpdated) payload.isExist = state.nextIsExist;
    if (state.visibilityUpdated) payload.isShowed = state.nextIsShowed;
    if (state.wholesaleUpdated) payload.wholesalePrice = state.nextWholesale;

    if (Object.keys(payload).length > 0) {
        await item.update(payload, { transaction });
    }
    return item;
}

async function recalculateAllLinkedItemsForPriceList(priceListId) {
    const links = await PriceListItem.findAll({
        where: { priceListId, itemId: { [Op.ne]: null } },
        attributes: ['itemId'],
    });
    const uniqueItemIds = Array.from(new Set(links.map((l) => l.itemId).filter(Boolean)));
    for (const itemId of uniqueItemIds) {
        await recalculateSiteItem(itemId);
    }
    return uniqueItemIds.length;
}

async function revertBatch(batchId) {
    return sequelize.transaction(async (transaction) => {
        const batch = await PriceImportBatch.findByPk(batchId, { transaction });
        if (!batch) {
            throw new Error('Загрузка не найдена.');
        }
        if (batch.status === 'reverted') {
            throw new Error('Эта загрузка уже была откачена.');
        }

        const logs = await PriceChangeLog.findAll({
            where: {
                batchId: batch.id,
                appliedToSite: true,
                itemId: { [Op.ne]: null },
            },
            order: [['id', 'ASC']],
            transaction,
        });

        const snapshotByItemId = new Map();
        for (const log of logs) {
            if (log.siteSnapshotBefore && !snapshotByItemId.has(log.itemId)) {
                snapshotByItemId.set(log.itemId, log.siteSnapshotBefore);
            }
        }

        let revertedItemsCount = 0;
        for (const [itemId, snap] of snapshotByItemId.entries()) {
            const payload = {};
            if (snap.price !== undefined) payload.price = String(snap.price);
            if (snap.isExist !== undefined) payload.isExist = Boolean(snap.isExist);
            if (snap.isShowed !== undefined) payload.isShowed = Boolean(snap.isShowed);
            if (snap.wholesalePrice !== undefined) payload.wholesalePrice = snap.wholesalePrice;

            const [updated] = await Item.update(payload, {
                where: { id: itemId },
                transaction,
            });
            if (updated > 0) revertedItemsCount += 1;
        }

        await batch.update({
            status: 'reverted',
            revertedAt: new Date(),
        }, { transaction });

        return {
            batch,
            revertedItemsCount,
        };
    });
}

module.exports = {
    formatSitePrice,
    computeEffectiveSiteState,
    previewImport,
    applyImport,
    recalculateSiteItem,
    recalculateAllLinkedItemsForPriceList,
    revertBatch,
};
