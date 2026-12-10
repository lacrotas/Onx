import * as XLSX from 'xlsx';
import { generateUniqueAlias, generateProductSeo } from '../../shared/utils/seoGenerator';

const normalizeText = (value) =>
    String(value ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

export const parseBooleanValue = (val) => {
    if (val === undefined || val === null || val === '') return null;
    if (typeof val === 'boolean') return val;
    const str = String(val).toLowerCase().trim();
    if (['да', 'yes', 'true', '1', '+', 'в наличии', 'отображается', 'активен', 'виден'].includes(str)) {
        return true;
    }
    if (['нет', 'no', 'false', '0', '-', 'нет в наличии', 'скрыт', 'не отображается'].includes(str)) {
        return false;
    }
    return null;
};

export const parseSpecsString = (rawSpecs) => {
    if (!rawSpecs) return {};
    if (typeof rawSpecs === 'object' && !Array.isArray(rawSpecs)) {
        return rawSpecs;
    }
    const str = String(rawSpecs).trim();
    if (!str) return {};

    if (str.startsWith('{') && str.endsWith('}')) {
        try {
            const parsed = JSON.parse(str);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                return parsed;
            }
        } catch (e) {
            // fallback to semicolon-separated parser
        }
    }

    const specs = {};
    const pairs = str.split(/[;\n]+/);
    for (const pair of pairs) {
        const idx = pair.indexOf(':');
        if (idx === -1) continue;
        const key = pair.slice(0, idx).trim();
        const val = pair.slice(idx + 1).trim();
        if (key && val !== '') {
            specs[key] = val;
        }
    }
    return specs;
};

export const resolveCategoryFromExcel = ({
    rawCategory,
    rawMainCategory,
    allCategories = [],
    mainCategories = []
}) => {
    const cleanCat = String(rawCategory ?? '').trim();
    if (!cleanCat) return null;

    // 1. Поиск по числовому ID
    if (/^\d+$/.test(cleanCat)) {
        const byId = allCategories.find((c) => String(c.id) === cleanCat);
        if (byId) return byId;
    }

    const targetSub = normalizeText(cleanCat);
    const targetMain = normalizeText(rawMainCategory);

    // 2. Если указана главная категория — сначала ищем точное совпадение внутри неё
    if (targetMain) {
        const mainCat = mainCategories.find((m) => normalizeText(m.name) === targetMain);
        if (mainCat) {
            const matchInMain = allCategories.find(
                (c) => String(c.parentId) === String(mainCat.id) && normalizeText(c.name) === targetSub
            );
            if (matchInMain) return matchInMain;
        }
    }

    // 3. Поиск среди конечных подкатегорий (parentId > 0), затем среди всех категорий
    const subMatch = allCategories.find(
        (c) => Number(c.parentId) > 0 && normalizeText(c.name) === targetSub
    );
    if (subMatch) return subMatch;

    return allCategories.find((c) => normalizeText(c.name) === targetSub) || null;
};

export const buildProductCreationPayload = ({
    row,
    allCategories = [],
    takenAliases = [],
    autoSeo = true
}) => {
    const cleanName = String(row.name ?? '').trim();
    const categoryId = row.categoryId ? String(row.categoryId) : '';
    const subCat = allCategories.find((c) => String(c.id) === categoryId);
    const mainKategoryId = subCat && Number(subCat.parentId) > 0 ? String(subCat.parentId) : '';
    const categoryName = subCat ? String(subCat.name || '').trim() : '';

    const rawAlias = String(row.alias ?? '').trim();
    const aliasSource = rawAlias || cleanName;
    const alias = generateUniqueAlias(aliasSource, takenAliases, { reservedSuffix: 'item' });

    let seoTitle = String(row.seo_title ?? '').trim();
    let seoDesc = String(row.seo_desc ?? '').trim();

    if (autoSeo && (!seoTitle || !seoDesc)) {
        const generated = generateProductSeo({
            name: cleanName,
            categoryName,
            description: row.description || ''
        });
        if (!seoTitle) seoTitle = generated.seo_title;
        if (!seoDesc) seoDesc = generated.seo_desc;
    }

    const parsedPrice = parseFloat(String(row.price ?? '').replace(',', '.').trim());
    const normalizedPrice = isNaN(parsedPrice) ? '' : String(parsedPrice);

    return {
        name: cleanName,
        categoryId: categoryId ? Number(categoryId) : null,
        mainKategoryId,
        price: normalizedPrice,
        barcode: String(row.barcode ?? '').trim(),
        description: String(row.description ?? ''),
        specificationsJSONB: parseSpecsString(row.specifications),
        isExist: row.isExist !== undefined ? Boolean(row.isExist) : true,
        isShowed: row.isShowed !== undefined ? Boolean(row.isShowed) : true,
        sortOrder: Number.isFinite(Number(row.sortOrder)) ? parseInt(row.sortOrder, 10) : 0,
        alias,
        seo_title: seoTitle,
        seo_desc: seoDesc
    };
};

export const buildProductFormData = (payload, images = [], video = null) => {
    const formData = new FormData();
    formData.append('mainKategoryId', payload.mainKategoryId || '');
    formData.append('kategoryId', payload.categoryId || '');
    formData.append('categoryId', payload.categoryId || '');
    formData.append('name', payload.name);
    formData.append('alias', payload.alias || '');
    formData.append('seo_title', payload.seo_title || '');
    formData.append('seo_desc', payload.seo_desc || '');
    formData.append('barcode', payload.barcode || '');
    formData.append('price', payload.price);
    formData.append('description', payload.description || '');
    formData.append('specificationsJSONB', JSON.stringify(payload.specificationsJSONB || {}));
    formData.append('isExist', String(payload.isExist));
    formData.append('isShowed', String(payload.isShowed));
    formData.append('sortOrder', String(payload.sortOrder ?? 0));

    const validImages = (images || []).filter((img) => img && (img.file || img instanceof File));
    const imageOrder = validImages.map(() => ({ type: 'new' }));
    formData.append('imageOrder', JSON.stringify(imageOrder));

    validImages.forEach((img) => {
        const file = img.file || img;
        formData.append('imageStrings', img.url || file.name);
        formData.append('images', file);
    });

    if (video instanceof File) {
        formData.append('video', video);
    }

    return formData;
};

const normalizeExcelHeaderKey = (key) =>
    String(key ?? '')
        .toLowerCase()
        .replace(/[\s_\-().,:;]/g, '');

const findExcelCellByKeys = (row, candidateKeys) => {
    const rowKeys = Object.keys(row || {});
    for (const candidate of candidateKeys) {
        const target = normalizeExcelHeaderKey(candidate);
        if (!target) continue;
        for (const rk of rowKeys) {
            if (normalizeExcelHeaderKey(rk) === target && row[rk] !== undefined && row[rk] !== null && String(row[rk]).trim() !== '') {
                return row[rk];
            }
        }
    }
    return null;
};

const parseFilterValuesList = (rawValues) => {
    if (Array.isArray(rawValues)) return rawValues.filter((v) => v !== undefined && v !== null && String(v).trim() !== '');
    if (typeof rawValues === 'string' && rawValues.trim()) {
        try {
            const parsed = JSON.parse(rawValues);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }
    return [];
};

export const sortCategoryFilters = (filters = []) =>
    [...(filters || [])].sort((a, b) => {
        const idxDiff = (Number(a?.filterIndex) || 0) - (Number(b?.filterIndex) || 0);
        if (idxDiff !== 0) return idxDiff;
        return (Number(a?.id) || 0) - (Number(b?.id) || 0);
    });

export const exportCategoryQuickAddExcel = ({ categoryName = 'Категория', filters = [], rows = [] }) => {
    const sortedFilters = sortCategoryFilters(filters);
    const headers = [
        'Название',
        'Цена',
        'Артикул',
        'В наличии',
        'Показывать',
        ...sortedFilters.map((f) => f.name),
        'Описание',
        'URL (alias)',
        'SEO Title',
        'SEO Description'
    ];

    const hasRowContent = (row) => {
        if (!row) return false;
        if (
            String(row.name || '').trim() ||
            String(row.price || '').trim() ||
            String(row.barcode || '').trim() ||
            String(row.description || '').trim() ||
            String(row.alias || '').trim() ||
            String(row.seo_title || '').trim() ||
            String(row.seo_desc || '').trim()
        ) {
            return true;
        }
        return Object.values(row.specifications || {}).some(
            (v) => v !== undefined && v !== null && String(v).trim() !== ''
        );
    };

    const filledRows = (rows || []).filter(hasRowContent);
    const aoa = [headers];

    filledRows.forEach((row) => {
        const specs = row.specifications || {};
        const attrCells = sortedFilters.map((filter) => {
            const val = specs[filter.name];
            if (filter.buttonType === 'check') {
                if (val === 'true' || val === true) return 'Да';
                if (val === 'false' || val === false) return 'Нет';
                return '';
            }
            return val !== undefined && val !== null ? String(val) : '';
        });

        aoa.push([
            row.name || '',
            row.price !== '' && row.price !== undefined && row.price !== null ? Number(String(row.price).replace(',', '.')) || row.price : '',
            row.barcode || '',
            row.isExist === false ? 'Нет' : 'Да',
            row.isShowed === false ? 'Нет' : 'Да',
            ...attrCells,
            row.description || '',
            row.alias || '',
            row.seo_title || '',
            row.seo_desc || ''
        ]);
    });

    const worksheet = XLSX.utils.aoa_to_sheet(aoa);
    worksheet['!cols'] = headers.map((header) => {
        if (header === 'Название') return { wch: 34 };
        if (header === 'Описание') return { wch: 36 };
        if (header === 'URL (alias)' || header === 'SEO Title' || header === 'SEO Description') return { wch: 26 };
        if (header === 'Цена') return { wch: 12 };
        return { wch: Math.max(String(header).length + 4, 16) };
    });

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Товары');

    const selectFiltersWithValues = sortedFilters
        .map((filter) => ({
            name: filter.name,
            values: parseFilterValuesList(filter.attributeValues)
        }))
        .filter((item) => item.values.length > 0);

    if (selectFiltersWithValues.length > 0) {
        const refRows = selectFiltersWithValues.map((item) => ({
            'Характеристика': item.name,
            'Доступные значения': item.values.join('; ')
        }));
        const refSheet = XLSX.utils.json_to_sheet(refRows);
        refSheet['!cols'] = [{ wch: 28 }, { wch: 64 }];
        XLSX.utils.book_append_sheet(workbook, refSheet, 'Справочник_значений');
    }

    const safeCatName = String(categoryName || 'Категория')
        .trim()
        .replace(/[/\\:*?"<>|]+/g, '_')
        .slice(0, 60) || 'Категория';

    XLSX.writeFile(workbook, `${safeCatName}_товары.xlsx`);
};

export const parseCategoryQuickAddExcel = ({ sheetRows = [], filters = [] }) => {
    const sortedFilters = sortCategoryFilters(filters);
    const nonEmptyRows = (sheetRows || []).filter((row) =>
        Object.values(row || {}).some((val) => val !== undefined && val !== null && String(val).trim() !== '')
    );

    return nonEmptyRows.map((row) => {
        const rawName = findExcelCellByKeys(row, ['название', 'наименование', 'name', 'название товара', 'товар']);
        const rawPrice = findExcelCellByKeys(row, ['цена', 'цена byn', 'цена (byn)', 'price', 'стоимость']);
        const rawBarcode = findExcelCellByKeys(row, ['артикул', 'арт', 'article', 'штрихкод', 'barcode', 'sku']);
        const rawExist = findExcelCellByKeys(row, ['в наличии', 'наличие', 'isexist', 'статус наличия']);
        const rawShowed = findExcelCellByKeys(row, ['показывать', 'отображается на сайте', 'отображается', 'видимость', 'isshowed', 'показ']);
        const rawDesc = findExcelCellByKeys(row, ['описание', 'description']);
        const rawAlias = findExcelCellByKeys(row, ['url (alias)', 'url', 'alias', 'чпу', 'slug']);
        const rawSeoTitle = findExcelCellByKeys(row, ['seo title', 'seotitle', 'seo_title', 'сео заголовок']);
        const rawSeoDesc = findExcelCellByKeys(row, ['seo description', 'seodescription', 'seo_desc', 'сео описание']);

        const parsedExist = parseBooleanValue(rawExist);
        const parsedShowed = parseBooleanValue(rawShowed);

        const specifications = {};
        sortedFilters.forEach((filter) => {
            const candidates = [filter.name];
            if (filter.addition) {
                candidates.push(
                    `${filter.name}, ${filter.addition}`,
                    `${filter.name} (${filter.addition})`,
                    `${filter.name} ${filter.addition}`
                );
            }
            const rawAttrVal = findExcelCellByKeys(row, candidates);
            if (rawAttrVal === null) return;

            if (filter.buttonType === 'check') {
                const boolVal = parseBooleanValue(rawAttrVal);
                if (boolVal !== null) {
                    specifications[filter.name] = boolVal ? 'true' : 'false';
                }
            } else {
                specifications[filter.name] = String(rawAttrVal).trim();
            }
        });

        const cleanAlias = rawAlias !== null ? String(rawAlias).trim() : '';
        const cleanSeoTitle = rawSeoTitle !== null ? String(rawSeoTitle).trim() : '';
        const cleanSeoDesc = rawSeoDesc !== null ? String(rawSeoDesc).trim() : '';

        let normalizedPrice = '';
        if (rawPrice !== null) {
            const priceStr = String(rawPrice).replace(',', '.').trim();
            const parsed = parseFloat(priceStr);
            normalizedPrice = !isNaN(parsed) ? String(parsed) : priceStr;
        }

        return {
            name: rawName !== null ? String(rawName).trim() : '',
            price: normalizedPrice,
            barcode: rawBarcode !== null ? String(rawBarcode).trim() : '',
            isExist: parsedExist !== null ? parsedExist : true,
            isShowed: parsedShowed !== null ? parsedShowed : true,
            description: rawDesc !== null ? String(rawDesc) : '',
            alias: cleanAlias,
            seo_title: cleanSeoTitle,
            seo_desc: cleanSeoDesc,
            seoManual: {
                alias: Boolean(cleanAlias),
                seo_title: Boolean(cleanSeoTitle),
                seo_desc: Boolean(cleanSeoDesc)
            },
            specifications
        };
    });
};

// Сопоставляет перетащенные папки/файлы со строками новых товаров
export const matchDroppedImagesToRows = (groups, rows) => {
    const matchesByRowKey = new Map();
    const unmatchedGroups = [];

    const normalizeKey = (val) =>
        String(val ?? '')
            .trim()
            .toLowerCase()
            .replace(/\s+/g, ' ');

    const addFilesToRow = (rowKey, files) => {
        const existing = matchesByRowKey.get(rowKey) || [];
        matchesByRowKey.set(rowKey, [...existing, ...files]);
    };

    for (const group of groups || []) {
        const folderNorm = normalizeKey(group.folderName);

        // Если это папка — пытаемся сопоставить по колонке photoRef, артикулу или названию
        if (folderNorm) {
            const matchedRow = rows.find((row) => {
                const photoRefNorm = normalizeKey(row.photoRef);
                const barcodeNorm = normalizeKey(row.barcode);
                const nameNorm = normalizeKey(row.name);

                if (photoRefNorm && photoRefNorm === folderNorm) return true;
                if (barcodeNorm && barcodeNorm === folderNorm) return true;
                if (nameNorm && nameNorm === folderNorm) return true;
                return false;
            });

            if (matchedRow) {
                addFilesToRow(matchedRow.rowKey, group.files);
            } else {
                unmatchedGroups.push(group);
            }
            continue;
        }

        // Если перетащены отдельные файлы без папки — пробуем сопоставить по имени файла или артикулу
        const leftoverFiles = [];
        for (const file of group.files) {
            const baseFileName = normalizeKey(file.name.replace(/\.[^.]+$/, ''));
            const fullFileName = normalizeKey(file.name);

            const matchedRow = rows.find((row) => {
                const barcodeNorm = normalizeKey(row.barcode);
                const photoRefNorm = normalizeKey(row.photoRef);

                if (photoRefNorm) {
                    const tokens = photoRefNorm.split(/[;,]+/).map((t) => normalizeKey(t)).filter(Boolean);
                    if (tokens.some((t) => t === fullFileName || t === baseFileName)) {
                        return true;
                    }
                }
                if (barcodeNorm && (
                    baseFileName === barcodeNorm ||
                    baseFileName.startsWith(`${barcodeNorm}_`) ||
                    baseFileName.startsWith(`${barcodeNorm}-`) ||
                    baseFileName.startsWith(`${barcodeNorm} `)
                )) {
                    return true;
                }
                return false;
            });

            if (matchedRow) {
                addFilesToRow(matchedRow.rowKey, [file]);
            } else {
                leftoverFiles.push(file);
            }
        }

        if (leftoverFiles.length > 0) {
            unmatchedGroups.push({
                folderName: '',
                folderPath: '',
                files: leftoverFiles
            });
        }
    }

    return { matchesByRowKey, unmatchedGroups };
};
