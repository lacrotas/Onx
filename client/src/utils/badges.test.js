import {
    normalizeHexColor,
    hexToBadgeRgba,
    normalizeBadgeIds,
    resolveItemBadges,
    sortBadgesList,
} from './badges';

describe('badges utilities', () => {
    test('normalizeHexColor validates 6-digit, expands 3-digit, and falls back on invalid', () => {
        expect(normalizeHexColor('#E11D48')).toBe('#e11d48');
        expect(normalizeHexColor(' #abc ')).toBe('#aabbcc');
        expect(normalizeHexColor('not-a-color', '#16a34a')).toBe('#16a34a');
        expect(normalizeHexColor(null)).toBe('#e11d48');
    });

    test('hexToBadgeRgba converts hex to translucent rgba string', () => {
        expect(hexToBadgeRgba('#e11d48')).toBe('rgba(225, 29, 72, 0.82)');
        expect(hexToBadgeRgba('#0071e3', 0.5)).toBe('rgba(0, 113, 227, 0.5)');
    });

    test('normalizeBadgeIds parses arrays, PG strings, JSON strings, and deduplicates', () => {
        expect(normalizeBadgeIds([1, '2', 2, -1, 0, 'abc'])).toEqual([1, 2]);
        expect(normalizeBadgeIds('{3, 1, 3}')).toEqual([3, 1]);
        expect(normalizeBadgeIds('[4, 5, 4]')).toEqual([4, 5]);
        expect(normalizeBadgeIds('')).toEqual([]);
        expect(normalizeBadgeIds(null)).toEqual([]);
    });

    test('sortBadgesList sorts by sortOrder ASC then id ASC', () => {
        const list = [
            { id: 3, name: 'C', sortOrder: 2 },
            { id: 2, name: 'B', sortOrder: 0 },
            { id: 1, name: 'A', sortOrder: 0 },
        ];
        expect(sortBadgesList(list).map((b) => b.id)).toEqual([1, 2, 3]);
    });

    test('resolveItemBadges resolves ordered badges, ignores missing IDs, and respects stock flag', () => {
        const badges = [
            { id: 10, name: 'Акция', color: '#e11d48', sortOrder: 1 },
            { id: 20, name: 'Бесплатная доставка', color: '#16a34a', sortOrder: 0 },
        ];

        const inStockItem = { id: 1, isExist: true, badgeIds: [10, 999, 20] };
        const outOfStockItem = { id: 2, isExist: false, badgeIds: [10, 20] };

        expect(resolveItemBadges(inStockItem, badges, { respectStock: true }).map((b) => b.id)).toEqual([20, 10]);
        expect(resolveItemBadges(outOfStockItem, badges, { respectStock: true })).toEqual([]);
        expect(resolveItemBadges(outOfStockItem, badges, { respectStock: false }).map((b) => b.id)).toEqual([20, 10]);
    });
});
