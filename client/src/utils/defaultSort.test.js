import {
    toSortNumber,
    compareItemsDefault,
    compareItemsStorefrontDefault,
    compareItemsAdminDefault,
} from './defaultSort';

describe('defaultSort utilities', () => {
    test('toSortNumber parses integers and treats empty/invalid as 0', () => {
        expect(toSortNumber(undefined)).toBe(0);
        expect(toSortNumber(null)).toBe(0);
        expect(toSortNumber('')).toBe(0);
        expect(toSortNumber('abc')).toBe(0);
        expect(toSortNumber(0)).toBe(0);
        expect(toSortNumber(-5)).toBe(-5);
        expect(toSortNumber('12')).toBe(12);
    });

    test('compareItemsDefault sorts by sortOrder ASC (including negative), then numeric Russian name', () => {
        const items = [
            { id: 1, name: 'Гантель 10 кг', sortOrder: 2 },
            { id: 2, name: 'Гантель 2 кг', sortOrder: 2 },
            { id: 3, name: 'Штанга', sortOrder: null },
            { id: 4, name: 'Блин', sortOrder: 0 },
            { id: 5, name: 'Хит продаж', sortOrder: -3 },
        ];

        const sorted = [...items].sort(compareItemsDefault);
        expect(sorted.map((i) => i.id)).toEqual([5, 4, 3, 2, 1]);
    });

    test('compareItemsStorefrontDefault puts in-stock before out-of-stock, then sortOrder ASC and name', () => {
        const items = [
            { id: 1, name: 'Нет в наличии топ', sortOrder: -10, isExist: false },
            { id: 2, name: 'В наличии второй', sortOrder: 5, isExist: true },
            { id: 3, name: 'В наличии первый', sortOrder: 1, isExist: true },
            { id: 4, name: 'Нет в наличии второй', sortOrder: 0, isExist: false },
        ];

        const sorted = [...items].sort(compareItemsStorefrontDefault);
        expect(sorted.map((i) => i.id)).toEqual([3, 2, 1, 4]);
    });

    test('compareItemsAdminDefault sorts by category name A-Z, then categoryId, then sortOrder ASC, then name', () => {
        const catNames = {
            10: 'Беговые дорожки',
            20: 'Гантели',
            30: 'Аксессуары',
            40: 'Аксессуары',
        };
        const getCategoryName = (id) => catNames[id] || '';

        const items = [
            { id: 1, categoryId: 20, sortOrder: 1, name: 'Гантель Б' },
            { id: 2, categoryId: 20, sortOrder: 1, name: 'Гантель А' },
            { id: 3, categoryId: 20, sortOrder: 0, name: 'Гантель Я' },
            { id: 4, categoryId: 10, sortOrder: 5, name: 'Дорожка' },
            { id: 5, categoryId: 40, sortOrder: 0, name: 'Коврик 2' },
            { id: 6, categoryId: 30, sortOrder: 10, name: 'Коврик 1' },
        ];

        const sorted = [...items].sort((a, b) => compareItemsAdminDefault(a, b, getCategoryName));
        expect(sorted.map((i) => i.id)).toEqual([6, 5, 4, 3, 2, 1]);
    });
});
