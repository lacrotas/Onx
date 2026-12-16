import { resolveColorSwatch } from '../../../../utils/colorSwatch';

const DEMO_SELECT_VALUES = ['Вариант 1', 'Вариант 2'];
const DEMO_COLOR_VALUES = ['Чёрный', 'Бежевый', 'Пыльно-розовый'];
const DEMO_NUMBER_RANGE = { min: 0, max: 100 };

const uniqueNonEmpty = (values) => {
    const seen = new Set();
    const result = [];
    (Array.isArray(values) ? values : []).forEach((val) => {
        const str = String(val ?? '').trim();
        if (str && !seen.has(str)) {
            seen.add(str);
            result.push(str);
        }
    });
    return result;
};

/**
 * Builds minimal synthetic catalog items for rendering the real FilterSidebar in admin preview.
 */
export function buildPreviewData(filters, { mode = 'live', draftValuesById = {} } = {}) {
    if (!Array.isArray(filters) || filters.length === 0) {
        return { items: [], hiddenFilters: [] };
    }

    const sorted = [...filters].sort((a, b) => (a.filterIndex || 0) - (b.filterIndex || 0));
    const hiddenFilters = [];
    const perFilterEntries = [];

    sorted.forEach((filter) => {
        if (!filter?.name) return;
        const stats = filter.stats || { itemsCount: 0, valueCounts: {}, numberRange: null };

        if (filter.buttonType === 'select' || filter.buttonType === 'color') {
            const statValues = uniqueNonEmpty(Object.keys(stats.valueCounts || {}));

            if (mode === 'live') {
                if (statValues.length === 0) {
                    hiddenFilters.push({
                        id: filter.id,
                        name: filter.name,
                        reason: 'Нет товаров со значениями'
                    });
                    return;
                }
                perFilterEntries.push({ name: filter.name, values: statValues });
                return;
            }

            const configured = uniqueNonEmpty(
                draftValuesById[filter.id] !== undefined
                    ? draftValuesById[filter.id]
                    : filter.attributeValues
            );
            const merged = uniqueNonEmpty([...configured, ...statValues]);
            const fallback = filter.buttonType === 'color' ? DEMO_COLOR_VALUES : DEMO_SELECT_VALUES;
            perFilterEntries.push({
                name: filter.name,
                values: merged.length > 0 ? merged : fallback
            });
            return;
        }

        if (filter.buttonType === 'number') {
            const range = stats.numberRange;
            if (mode === 'live') {
                if (!range || range.min === undefined || range.max === undefined) {
                    hiddenFilters.push({
                        id: filter.id,
                        name: filter.name,
                        reason: 'Нет числовых значений у товаров'
                    });
                    return;
                }
                const values = range.min === range.max
                    ? [String(range.min)]
                    : [String(range.min), String(range.max)];
                perFilterEntries.push({ name: filter.name, values });
                return;
            }

            const effectiveRange = range && range.max > range.min ? range : DEMO_NUMBER_RANGE;
            perFilterEntries.push({
                name: filter.name,
                values: [String(effectiveRange.min), String(effectiveRange.max)]
            });
            return;
        }

        if (filter.buttonType === 'check') {
            if (mode === 'live' && (stats.itemsCount || 0) > 0) {
                perFilterEntries.push({ name: filter.name, values: ['true'] });
            } else if (mode === 'draft') {
                perFilterEntries.push({ name: filter.name, values: ['true'] });
            }
        }
    });

    const maxLen = perFilterEntries.reduce((max, entry) => Math.max(max, entry.values.length), 0);
    const hasCheckFilters = sorted.some((f) => f.buttonType === 'check');
    const itemCount = maxLen > 0 ? maxLen : (hasCheckFilters ? 1 : 0);

    const items = Array.from({ length: itemCount }, (_, index) => ({
        id: `preview-${index + 1}`,
        specificationsJSONB: {}
    }));

    perFilterEntries.forEach((entry) => {
        entry.values.forEach((val, idx) => {
            items[idx].specificationsJSONB[entry.name] = val;
        });
    });

    return { items, hiddenFilters };
}

/**
 * Inspects a filter's stats and values for storefront visibility/UX issues.
 */
export function getFilterHealthIssues(filter, localValues = [], localColorMap = null) {
    const issues = [];
    const stats = filter?.stats || { itemsCount: 0, valueCounts: {}, numberRange: null };
    const valueCounts = stats.valueCounts || {};
    const itemsCount = Number(stats.itemsCount) || 0;
    const normalizedLocal = uniqueNonEmpty(localValues);
    const localSet = new Set(normalizedLocal);
    const effectiveColorMap = localColorMap ?? filter?.colorMap ?? null;

    const missingProductValues = [];

    if (filter?.buttonType === 'select' || filter?.buttonType === 'color') {
        if (itemsCount === 0) {
            issues.push({
                code: 'empty',
                severity: 'warning',
                text: 'Скрыт на сайте — нет товаров'
            });
        }

        Object.keys(valueCounts).forEach((rawKey) => {
            const trimmed = String(rawKey || '').trim();
            if (trimmed && !localSet.has(trimmed)) {
                missingProductValues.push(trimmed);
            }
        });

        if (missingProductValues.length > 0) {
            issues.push({
                code: 'missing_values',
                severity: 'info',
                text: 'В товарах есть значения вне списка'
            });
        }

        if (filter.buttonType === 'color') {
            const unknownColors = normalizedLocal.filter(
                (val) => resolveColorSwatch(val, effectiveColorMap) === null
            );
            if (unknownColors.length > 0) {
                const previewNames = unknownColors.slice(0, 2).join(', ');
                const extra = unknownColors.length > 2 ? ` (+${unknownColors.length - 2})` : '';
                issues.push({
                    code: 'unknown_color',
                    severity: 'warning',
                    text: `Не распознан цвет: ${previewNames}${extra}`
                });
            }
        }
    } else if (filter?.buttonType === 'number') {
        if (!stats.numberRange || itemsCount === 0) {
            issues.push({
                code: 'empty',
                severity: 'warning',
                text: 'Скрыт на сайте — нет значений'
            });
        } else if (stats.numberRange.min === stats.numberRange.max) {
            issues.push({
                code: 'flat_range',
                severity: 'warning',
                text: `Все значения равны ${stats.numberRange.min} — ползунок скрыт`
            });
        }
    } else if (filter?.buttonType === 'check') {
        if (itemsCount === 0) {
            issues.push({
                code: 'unused_check',
                severity: 'info',
                text: 'Не включён ни у одного товара'
            });
        }
    }

    return { issues, missingProductValues };
}
