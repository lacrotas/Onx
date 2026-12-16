import { buildPreviewData, getFilterHealthIssues } from './filterAdminHelpers';

describe('filterAdminHelpers', () => {
    const sampleFilters = [
        {
            id: 1,
            name: 'Тип',
            buttonType: 'select',
            filterIndex: 0,
            attributeValues: ['Складная', 'Стационарная'],
            stats: { itemsCount: 4, valueCounts: { 'Складная': 2, 'Стационарная': 2 }, numberRange: null }
        },
        {
            id: 2,
            name: 'Материал',
            buttonType: 'select',
            filterIndex: 1,
            attributeValues: ['Велюр'],
            stats: { itemsCount: 0, valueCounts: {}, numberRange: null }
        },
        {
            id: 3,
            name: 'Цвет',
            buttonType: 'color',
            filterIndex: 2,
            attributeValues: ['Пыльно-розовый', 'Неизвестный'],
            stats: { itemsCount: 1, valueCounts: { 'Пыльно-розовый': 1 }, numberRange: null }
        },
        {
            id: 4,
            name: 'Цена',
            buttonType: 'number',
            filterIndex: 3,
            attributeValues: [],
            stats: { itemsCount: 2, valueCounts: {}, numberRange: { min: 20, max: 20 } }
        },
        {
            id: 5,
            name: 'Вес',
            buttonType: 'number',
            filterIndex: 4,
            attributeValues: [],
            stats: { itemsCount: 0, valueCounts: {}, numberRange: null }
        },
        {
            id: 6,
            name: 'Регулировка секций',
            buttonType: 'check',
            filterIndex: 5,
            attributeValues: [],
            stats: { itemsCount: 0, valueCounts: {}, numberRange: null }
        }
    ];

    describe('buildPreviewData', () => {
        test('live mode hides empty select/number filters and exposes real stats', () => {
            const result = buildPreviewData(sampleFilters, { mode: 'live' });

            expect(result.hiddenFilters).toEqual([
                { id: 2, name: 'Материал', reason: 'Нет товаров со значениями' },
                { id: 5, name: 'Вес', reason: 'Нет числовых значений у товаров' }
            ]);
            expect(result.items).toHaveLength(2);
            expect(result.items[0].specificationsJSONB).toEqual({
                'Тип': 'Складная',
                'Цвет': 'Пыльно-розовый',
                'Цена': '20'
            });
            expect(result.items[1].specificationsJSONB).toEqual({
                'Тип': 'Стационарная'
            });
        });

        test('draft mode includes unsaved draftValuesById, empty filters, and demo numeric range', () => {
            const result = buildPreviewData(sampleFilters, {
                mode: 'draft',
                draftValuesById: { 2: ['Велюр', 'Эко-кожа'] }
            });

            expect(result.hiddenFilters).toEqual([]);
            expect(result.items.length).toBeGreaterThanOrEqual(2);
            expect(result.items[0].specificationsJSONB['Материал']).toBe('Велюр');
            expect(result.items[1].specificationsJSONB['Материал']).toBe('Эко-кожа');
            expect(result.items[0].specificationsJSONB['Цена']).toBe('0');
            expect(result.items[1].specificationsJSONB['Цена']).toBe('100');
            expect(result.items[0].specificationsJSONB['Вес']).toBe('0');
            expect(result.items[1].specificationsJSONB['Вес']).toBe('100');
        });
    });

    describe('getFilterHealthIssues', () => {
        test('detects empty, flat_range, unknown_color, missing_values, and unused_check', () => {
            const emptySelect = getFilterHealthIssues(sampleFilters[1], ['Велюр']);
            expect(emptySelect.issues.map((i) => i.code)).toEqual(['empty']);

            const unknownColor = getFilterHealthIssues(sampleFilters[2], ['Пыльно-розовый', 'Неизвестный']);
            expect(unknownColor.issues.map((i) => i.code)).toEqual(['unknown_color']);

            const resolvedByCustomMap = getFilterHealthIssues(
                sampleFilters[2],
                ['Пыльно-розовый', 'Неизвестный'],
                { 'Неизвестный': '#6b4c3b' }
            );
            expect(resolvedByCustomMap.issues).toEqual([]);

            const flatNumber = getFilterHealthIssues(sampleFilters[3], []);
            expect(flatNumber.issues.map((i) => i.code)).toEqual(['flat_range']);

            const unusedCheck = getFilterHealthIssues(sampleFilters[5], []);
            expect(unusedCheck.issues.map((i) => i.code)).toEqual(['unused_check']);

            const missingValuesFilter = {
                id: 10,
                name: 'Размер',
                buttonType: 'select',
                stats: { itemsCount: 3, valueCounts: { S: 1, M: 1, XL: 1 } }
            };
            const missingRes = getFilterHealthIssues(missingValuesFilter, ['S']);
            expect(missingRes.missingProductValues).toEqual(['M', 'XL']);
            expect(missingRes.issues.map((i) => i.code)).toEqual(['missing_values']);
        });
    });
});
