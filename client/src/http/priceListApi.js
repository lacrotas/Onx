import { $authHost } from './index';

function extractErrorMessage(err, fallback) {
    if (err?.response?.status === 401 || err?.response?.status === 403) {
        return 'Сессия администратора истекла или нет прав доступа';
    }
    return err?.response?.data?.message || err?.response?.data?.error || err?.message || fallback;
}

function buildImportFormData({ file, googleUrl, useSavedUrl, sheetConfigs, autoMatchBySku, extra = {} }) {
    const fd = new FormData();
    if (file) fd.append('file', file);
    if (googleUrl) fd.append('googleUrl', googleUrl);
    if (useSavedUrl !== undefined) fd.append('useSavedUrl', String(Boolean(useSavedUrl)));
    if (sheetConfigs !== undefined) fd.append('sheetConfigs', JSON.stringify(sheetConfigs));
    if (autoMatchBySku !== undefined) fd.append('autoMatchBySku', String(Boolean(autoMatchBySku)));
    Object.entries(extra || {}).forEach(([key, val]) => {
        if (val !== undefined && val !== null) fd.append(key, String(val));
    });
    return fd;
}

export async function fetchPriceLists() {
    try {
        const { data } = await $authHost.get('api/priceListRouter/getAll');
        return Array.isArray(data) ? data : [];
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось загрузить список прайс-листов'));
    }
}

export async function createPriceList(payload) {
    try {
        const { data } = await $authHost.post('api/priceListRouter/create', payload);
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось создать прайс-лист'));
    }
}

export async function updatePriceList(id, payload) {
    try {
        const { data } = await $authHost.put(`api/priceListRouter/update/${id}`, payload);
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось обновить настройки прайс-листа'));
    }
}

export async function deletePriceList(id) {
    try {
        const { data } = await $authHost.delete(`api/priceListRouter/delete/${id}`);
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось удалить прайс-лист'));
    }
}

export async function inspectPriceSource({ file, googleUrl, useSavedUrl, priceListId }) {
    try {
        const fd = buildImportFormData({
            file,
            googleUrl,
            useSavedUrl,
            extra: priceListId ? { priceListId } : {},
        });
        const { data } = await $authHost.post('api/priceListRouter/inspect', fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 60000,
        });
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось прочитать структуру прайс-листа'));
    }
}

export async function previewPriceImport(id, options) {
    try {
        const fd = buildImportFormData(options);
        const { data } = await $authHost.post(`api/priceListRouter/${id}/preview`, fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 90000,
        });
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось построить предпросмотр изменений'));
    }
}

export async function applyPriceImport(id, options) {
    try {
        const fd = buildImportFormData(options);
        const { data } = await $authHost.post(`api/priceListRouter/${id}/apply`, fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 120000,
        });
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось применить прайс-лист к сайту'));
    }
}

export async function fetchPriceListItems(id, params = {}) {
    try {
        const { data } = await $authHost.get(`api/priceListRouter/${id}/items`, { params });
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось загрузить позиции прайс-листа'));
    }
}

export async function autoMatchPriceList(id, { recalculate = true } = {}) {
    try {
        const { data } = await $authHost.post(`api/priceListRouter/${id}/auto-match`, { recalculate });
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось выполнить авто-сопоставление'));
    }
}

export async function linkPriceListItem(rowId, { itemId, recalculate = true }) {
    try {
        const { data } = await $authHost.put(`api/priceListRouter/items/${rowId}/link`, { itemId, recalculate });
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось привязать товар'));
    }
}

export async function toggleIgnorePriceListItem(rowId, isIgnored) {
    try {
        const { data } = await $authHost.put(`api/priceListRouter/items/${rowId}/ignore`, { isIgnored });
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось изменить статус игнорирования'));
    }
}

export async function updatePriceListItemOverrides(rowId, payload) {
    try {
        const { data } = await $authHost.put(`api/priceListRouter/items/${rowId}/overrides`, payload);
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось обновить правила для позиции'));
    }
}

export async function searchSiteItemsForMatch(q = '', priceListItemId = null) {
    try {
        const params = {};
        if (q) params.q = q;
        if (priceListItemId) params.priceListItemId = priceListItemId;
        const { data } = await $authHost.get('api/priceListRouter/site-items/search', { params });
        return Array.isArray(data) ? data : [];
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось найти товары сайта'));
    }
}

export async function updateSiteItemAutoSettings(itemId, payload) {
    try {
        const { data } = await $authHost.put(`api/priceListRouter/site-items/${itemId}/auto-settings`, payload);
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось обновить автонастройки товара'));
    }
}

export async function fetchPriceHistoryBatches(params = {}) {
    try {
        const { data } = await $authHost.get('api/priceListRouter/history/batches', { params });
        return Array.isArray(data) ? data : [];
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось загрузить историю загрузок'));
    }
}

export async function fetchPriceHistoryLogs(params = {}) {
    try {
        const { data } = await $authHost.get('api/priceListRouter/history/logs', { params });
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось загрузить журнал изменений'));
    }
}

export async function revertPriceBatch(batchId) {
    try {
        const { data } = await $authHost.post(`api/priceListRouter/history/batches/${batchId}/revert`);
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось откатить загрузку'));
    }
}
