import {
    formatSentenceCase,
    countDecimalPlaces,
    roundToPrecision,
    chooseRangeStep,
    computeNumberRange,
    snapRangeValue,
    stepRangeValueByDirection,
    groupFilterSections,
    countActiveFilters,
    formatProductCountLabel
} from './filterHelpers';

describe('filterHelpers', () => {
    describe('formatSentenceCase', () => {
        test('capitalizes first character without mangling acronyms or brand names', () => {
            expect(formatSentenceCase('материал обивки')).toBe('Материал обивки');
            expect(formatSentenceCase('пыльно-розовый')).toBe('Пыльно-розовый');
            expect(formatSentenceCase('  LED подсветка  ')).toBe('LED подсветка');
            expect(formatSentenceCase('USB-порт')).toBe('USB-порт');
            expect(formatSentenceCase('')).toBe('');
            expect(formatSentenceCase(null)).toBe('');
        });
    });

    describe('numeric range helpers (1.25 - 4 regression)', () => {
        const items = [
            { specificationsJSONB: { 'Вес': '1,25' } },
            { specificationsJSONB: { 'Вес': '2.5' } },
            { specificationsJSONB: { 'Вес': '4' } }
        ];

        test('countDecimalPlaces handles comma, dot, trailing zeros, and integers', () => {
            expect(countDecimalPlaces('1,25')).toBe(2);
            expect(countDecimalPlaces('4.00')).toBe(0);
            expect(countDecimalPlaces('1.5')).toBe(1);
            expect(countDecimalPlaces(4)).toBe(0);
        });

        test('computeNumberRange computes exact bounds and 0.05 step for 1.25 - 4', () => {
            expect(computeNumberRange(items, 'Вес')).toEqual({
                min: 1.25,
                max: 4,
                hasValues: true,
                maxDecimals: 2,
                step: 0.05
            });
        });

        test('snapRangeValue aligns to 0-multiples and reaches exact min and max', () => {
            const { min, max, step } = computeNumberRange(items, 'Вес');

            expect(snapRangeValue(1.25, min, max, step)).toBe(1.25);
            expect(snapRangeValue(1.255, min, max, step)).toBe(1.25);
            expect(snapRangeValue(1.31, min, max, step)).toBe(1.3);
            expect(snapRangeValue(1.48, min, max, step)).toBe(1.5);
            expect(snapRangeValue(2.01, min, max, step)).toBe(2);
            expect(snapRangeValue(3.94, min, max, step)).toBe(3.95);
            expect(snapRangeValue(3.99, min, max, step)).toBe(4);
            expect(snapRangeValue(4, min, max, step)).toBe(4);
        });

        test('snapRangeValue handles non-step-aligned bounds like 1.23 - 4.03', () => {
            const min = 1.23;
            const max = 4.03;
            const step = chooseRangeStep(min, max, 2);
            expect(step).toBe(0.05);
            expect(snapRangeValue(1.235, min, max, step)).toBe(1.23);
            expect(snapRangeValue(1.31, min, max, step)).toBe(1.3);
            expect(snapRangeValue(4.02, min, max, step)).toBe(4.03);
            expect(snapRangeValue(4.03, min, max, step)).toBe(4.03);
        });

        test('stepRangeValueByDirection steps cleanly from 1.25 up to 4 and back down', () => {
            const min = 1.25;
            const max = 4;
            const step = 0.05;

            let val = min;
            const upValues = [val];
            while (val < max) {
                val = stepRangeValueByDirection(val, 1, min, max, step);
                upValues.push(val);
            }
            expect(upValues[0]).toBe(1.25);
            expect(upValues[1]).toBe(1.3);
            expect(upValues[upValues.length - 2]).toBe(3.95);
            expect(upValues[upValues.length - 1]).toBe(4);

            const downFromMax = stepRangeValueByDirection(4, -1, min, max, step);
            expect(downFromMax).toBe(3.95);
            const downToMin = stepRangeValueByDirection(1.3, -1, min, max, step);
            expect(downToMin).toBe(1.25);
        });

        test('roundToPrecision converts -0 to 0', () => {
            expect(Object.is(roundToPrecision(-0.000001, 2), 0)).toBe(true);
        });
    });

    describe('groupFilterSections', () => {
        test('groups only consecutive check filters sorted by filterIndex', () => {
            const filters = [
                { id: 10, name: 'Цвет', buttonType: 'color', filterIndex: 2 },
                { id: 1, name: 'Тип', buttonType: 'select', filterIndex: 1 },
                { id: 3, name: 'Регулировка секций', buttonType: 'check', filterIndex: 4 },
                { id: 2, name: 'Регулировка ножек', buttonType: 'check', filterIndex: 3 },
                { id: 4, name: 'Крепление для лампы', buttonType: 'check', filterIndex: 5 },
                { id: 5, name: 'Вес', buttonType: 'number', filterIndex: 6 },
                { id: 6, name: 'В наличии', buttonType: 'check', filterIndex: 7 }
            ];

            const sections = groupFilterSections(filters);
            expect(sections.map((s) => s.type)).toEqual([
                'single',
                'single',
                'check-group',
                'single',
                'check-group'
            ]);
            expect(sections[2].filters.map((f) => f.id)).toEqual([2, 3, 4]);
            expect(sections[4].filters.map((f) => f.id)).toEqual([6]);
        });
    });

    describe('countActiveFilters', () => {
        test('counts individual selected values and ignores stale filter ids', () => {
            const filters = [
                { id: 1, buttonType: 'color' },
                { id: 2, buttonType: 'check' },
                { id: 3, buttonType: 'number' },
                { id: 4, buttonType: 'select' }
            ];
            const selectedFilters = {
                1: ['Чёрный', 'Бежевый'],
                2: true,
                3: { min: '1.5', max: '' },
                4: [],
                999: ['Старый фильтр']
            };

            expect(countActiveFilters(selectedFilters, filters)).toBe(4);
        });
    });

    describe('formatProductCountLabel', () => {
        test('formats Russian plurals and zero state', () => {
            expect(formatProductCountLabel(0)).toBe('Ничего не найдено');
            expect(formatProductCountLabel(1)).toBe('Показать 1 товар');
            expect(formatProductCountLabel(2)).toBe('Показать 2 товара');
            expect(formatProductCountLabel(4)).toBe('Показать 4 товара');
            expect(formatProductCountLabel(5)).toBe('Показать 5 товаров');
            expect(formatProductCountLabel(11)).toBe('Показать 11 товаров');
            expect(formatProductCountLabel(12)).toBe('Показать 12 товаров');
            expect(formatProductCountLabel(21)).toBe('Показать 21 товар');
            expect(formatProductCountLabel(22)).toBe('Показать 22 товара');
            expect(formatProductCountLabel(25)).toBe('Показать 25 товаров');
        });
    });
});
