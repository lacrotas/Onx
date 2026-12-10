import {
    parseBooleanValue,
    parseSpecsString,
    resolveCategoryFromExcel,
    buildProductCreationPayload,
    buildProductFormData,
    matchDroppedImagesToRows,
    parseCategoryQuickAddExcel
} from './productImportHelpers';

describe('productImportHelpers', () => {
    const mainCategories = [
        { id: 1, name: 'Силовые тренажёры', parentId: 0 },
        { id: 2, name: 'Теннис', parentId: 0 }
    ];
    const allCategories = [
        ...mainCategories,
        { id: 10, name: 'Гантели', parentId: 1 },
        { id: 11, name: 'Аксессуары', parentId: 1 },
        { id: 12, name: 'Аксессуары', parentId: 2 }
    ];

    test('parseBooleanValue handles Russian and English boolean flags', () => {
        expect(parseBooleanValue('Да')).toBe(true);
        expect(parseBooleanValue('Нет')).toBe(false);
        expect(parseBooleanValue('')).toBeNull();
    });

    test('parseSpecsString parses semicolon-separated key-value pairs', () => {
        expect(parseSpecsString('Вес: 10 кг; Покрытие: резина')).toEqual({
            'Вес': '10 кг',
            'Покрытие': 'резина'
        });
    });

    test('resolveCategoryFromExcel resolves by name, mainCategory disambiguation, and numeric ID', () => {
        expect(resolveCategoryFromExcel({ rawCategory: 'гантели', allCategories, mainCategories })?.id).toBe(10);
        expect(
            resolveCategoryFromExcel({
                rawCategory: 'Аксессуары',
                rawMainCategory: 'Теннис',
                allCategories,
                mainCategories
            })?.id
        ).toBe(12);
        expect(resolveCategoryFromExcel({ rawCategory: '10', allCategories, mainCategories })?.id).toBe(10);
    });

    test('buildProductCreationPayload generates unique alias, SEO, and normalized price', () => {
        const payload = buildProductCreationPayload({
            row: { name: 'Гантель 10 кг', categoryId: 10, price: '125,5', barcode: 'GNT-10' },
            allCategories,
            takenAliases: ['gantel-10-kg'],
            autoSeo: true
        });

        expect(payload.alias).toBe('gantel-10-kg-2');
        expect(payload.price).toBe('125.5');
        expect(payload.mainKategoryId).toBe('1');
        expect(payload.seo_title).toContain('Гантель 10 кг');
        expect(payload.seo_desc.length).toBeGreaterThan(20);
    });

    test('matchDroppedImagesToRows matches folders by barcode, photoRef, or name', () => {
        const rows = [
            { rowKey: 'r1', name: 'Гантель 10 кг', barcode: 'GNT-10', photoRef: '' },
            { rowKey: 'r2', name: 'Скамья универсальная', barcode: 'BN-01', photoRef: 'bench_folder' }
        ];
        const groups = [
            { folderName: 'GNT-10', files: [{ name: '1.jpg' }, { name: '2.jpg' }] },
            { folderName: 'bench_folder', files: [{ name: 'main.png' }] },
            { folderName: 'unknown_dir', files: [{ name: 'x.jpg' }] }
        ];

        const { matchesByRowKey, unmatchedGroups } = matchDroppedImagesToRows(groups, rows);
        expect(matchesByRowKey.get('r1')).toHaveLength(2);
        expect(matchesByRowKey.get('r2')).toHaveLength(1);
        expect(unmatchedGroups).toHaveLength(1);
        expect(unmatchedGroups[0].folderName).toBe('unknown_dir');
    });

    test('parseCategoryQuickAddExcel maps base fields, attributes, and skips blank rows', () => {
        const filters = [
            { id: 1, name: 'Вес', buttonType: 'number', addition: 'кг', filterIndex: 1 },
            { id: 2, name: 'Покрытие', buttonType: 'select', filterIndex: 2 },
            { id: 3, name: 'Разборная', buttonType: 'check', filterIndex: 3 }
        ];
        const sheetRows = [
            {
                'Название': 'Гантель 12 кг',
                'Цена': '145,5',
                'Артикул': 'GNT-12',
                'В наличии': 'Да',
                'Показывать': 'Нет',
                'Вес, кг': 12,
                'Покрытие': 'Неопрен',
                'Разборная': 'Нет',
                'Описание': '<p>Описание</p>',
                'URL (alias)': 'gantel-12',
                'SEO Title': '',
                'SEO Description': ''
            },
            {
                'Название': '',
                'Цена': '',
                'Артикул': ''
            }
        ];

        const parsed = parseCategoryQuickAddExcel({ sheetRows, filters });
        expect(parsed).toHaveLength(1);
        expect(parsed[0]).toMatchObject({
            name: 'Гантель 12 кг',
            price: '145.5',
            barcode: 'GNT-12',
            isExist: true,
            isShowed: false,
            description: '<p>Описание</p>',
            alias: 'gantel-12',
            seoManual: { alias: true, seo_title: false, seo_desc: false },
            specifications: {
                'Вес': '12',
                'Покрытие': 'Неопрен',
                'Разборная': 'false'
            }
        });
    });

    test('buildProductFormData appends imageOrder, images, and optional video', () => {
        const imgFile = new File(['img'], 'photo.jpg', { type: 'image/jpeg' });
        const videoFile = new File(['vid'], 'clip.mp4', { type: 'video/mp4' });
        const fd = buildProductFormData(
            {
                name: 'Товар',
                categoryId: 10,
                mainKategoryId: '1',
                price: '99',
                isExist: true,
                isShowed: true
            },
            [{ file: imgFile, url: 'blob:1' }],
            videoFile
        );

        expect(fd.get('imageOrder')).toBe(JSON.stringify([{ type: 'new' }]));
        expect(fd.getAll('images')).toHaveLength(1);
        expect(fd.get('video')).toBe(videoFile);
    });
});
