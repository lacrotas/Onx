/**
 * Formats text into clean sentence case without altering acronyms or brand names.
 */
export function formatSentenceCase(text) {
    const trimmed = String(text ?? '').trim();
    if (!trimmed) return '';
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Counts significant fractional decimal places (capped at 3).
 */
export function countDecimalPlaces(value) {
    const num = typeof value === 'number'
        ? value
        : parseFloat(String(value ?? '').trim().replace(',', '.'));
    if (!Number.isFinite(num)) return 0;

    const str = num.toString();
    if (str.includes('e-')) {
        const exp = parseInt(str.split('e-')[1], 10);
        return Math.min(3, Number.isFinite(exp) ? exp : 0);
    }
    const dotIndex = str.indexOf('.');
    if (dotIndex === -1) return 0;
    const frac = str.slice(dotIndex + 1).replace(/0+$/, '');
    return Math.min(3, frac.length);
}

/**
 * Rounds a number to fixed decimal precision without -0 or floating-point noise.
 */
export function roundToPrecision(value, decimals = 4) {
    if (!Number.isFinite(value)) return 0;
    const rounded = Number(value.toFixed(decimals));
    return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Chooses a clean step aligned to zero-based multiples for the range span and precision.
 */
export function chooseRangeStep(min, max, maxDecimals) {
    const span = max - min;
    if (!Number.isFinite(span) || span <= 0) return 1;

    if (maxDecimals === 0) {
        if (span > 10000) return 100;
        if (span > 1000) return 10;
        return 1;
    }

    if (maxDecimals === 1) {
        return span > 100 ? 1 : 0.1;
    }

    if (span <= 1) return 0.01;
    if (span <= 20) return 0.05;
    if (span <= 100) return 0.1;
    return 1;
}

/**
 * Computes numeric filter bounds and step from catalog items.
 */
export function computeNumberRange(items, filterName) {
    if (!filterName || !Array.isArray(items)) {
        return { min: 0, max: 0, hasValues: false, maxDecimals: 0, step: 1 };
    }

    let min = Infinity;
    let max = -Infinity;
    let hasValues = false;
    let maxDecimals = 0;

    items.forEach((item) => {
        const raw = item?.specificationsJSONB?.[filterName];
        if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
            const value = parseFloat(String(raw).replace(',', '.'));
            if (!isNaN(value) && Number.isFinite(value)) {
                hasValues = true;
                maxDecimals = Math.max(maxDecimals, countDecimalPlaces(raw));
                min = Math.min(min, value);
                max = Math.max(max, value);
            }
        }
    });

    if (!hasValues) {
        return { min: 0, max: 0, hasValues: false, maxDecimals: 0, step: 1 };
    }

    return {
        min,
        max,
        hasValues: true,
        maxDecimals,
        step: chooseRangeStep(min, max, maxDecimals)
    };
}

/**
 * Snaps a slider value to clean multiples of step aligned to 0, preserving exact min/max endpoints.
 */
export function snapRangeValue(rawValue, min, max, step) {
    if (!Number.isFinite(rawValue) || rawValue <= min + step * 0.25) {
        return min;
    }
    if (rawValue >= max - step * 0.25) {
        return max;
    }

    const snapped = Math.round(rawValue / step) * step;
    const clamped = Math.min(max, Math.max(min, snapped));
    const precision = Math.min(
        4,
        Math.max(countDecimalPlaces(step), countDecimalPlaces(min), countDecimalPlaces(max))
    );
    return roundToPrecision(clamped, precision);
}

/**
 * Steps a range value up or down to the next clean multiple of step (or endpoint) on keyboard navigation.
 */
export function stepRangeValueByDirection(currentValue, direction, min, max, step) {
    const precision = Math.min(
        4,
        Math.max(countDecimalPlaces(step), countDecimalPlaces(min), countDecimalPlaces(max))
    );

    if (direction > 0) {
        const next = Math.floor((currentValue + 1e-9) / step + 1) * step;
        const clamped = Math.min(max, next);
        return clamped >= max - 1e-9 ? max : roundToPrecision(clamped, precision);
    }

    const next = Math.ceil((currentValue - 1e-9) / step - 1) * step;
    const clamped = Math.max(min, next);
    return clamped <= min + 1e-9 ? min : roundToPrecision(clamped, precision);
}

/**
 * Sorts filters by filterIndex and groups consecutive 'check' filters into a single section.
 */
export function groupFilterSections(filters) {
    if (!Array.isArray(filters) || filters.length === 0) return [];

    const sorted = [...filters].sort((a, b) => (a.filterIndex || 0) - (b.filterIndex || 0));
    const sections = [];
    let checkGroup = [];

    const flushCheckGroup = () => {
        if (checkGroup.length === 0) return;
        sections.push({
            type: 'check-group',
            key: `check-${checkGroup.map((f) => f.id).join('-')}`,
            filters: checkGroup
        });
        checkGroup = [];
    };

    sorted.forEach((filter) => {
        if (filter.buttonType === 'check') {
            checkGroup.push(filter);
        } else {
            flushCheckGroup();
            sections.push({
                type: 'single',
                key: String(filter.id),
                filter
            });
        }
    });

    flushCheckGroup();
    return sections;
}

/**
 * Counts individual selected filter values across active category filters only.
 */
export function countActiveFilters(selectedFilters, filters) {
    if (!selectedFilters || !Array.isArray(filters)) return 0;

    return filters.reduce((total, filter) => {
        const val = selectedFilters[filter.id];
        if (filter.buttonType === 'select' || filter.buttonType === 'color') {
            return total + (Array.isArray(val) ? val.length : 0);
        }
        if (filter.buttonType === 'check') {
            return total + (val ? 1 : 0);
        }
        if (filter.buttonType === 'number') {
            const hasMin = val && String(val.min ?? '').trim() !== '';
            const hasMax = val && String(val.max ?? '').trim() !== '';
            return total + (hasMin || hasMax ? 1 : 0);
        }
        return total;
    }, 0);
}

/**
 * Formats the mobile apply button label with proper Russian pluralization.
 */
export function formatProductCountLabel(count) {
    if (!count || count <= 0) return 'Ничего не найдено';

    const mod100 = count % 100;
    const mod10 = count % 10;

    let word = 'товаров';
    if (mod100 < 11 || mod100 > 14) {
        if (mod10 === 1) word = 'товар';
        else if (mod10 >= 2 && mod10 <= 4) word = 'товара';
    }

    return `Показать ${count} ${word}`;
}
