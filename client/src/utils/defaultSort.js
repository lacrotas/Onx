// Общие правила сортировки "по умолчанию" для сайта и админки.
// Меньшее число — выше. Пустое/некорректное значение считается 0.
// При равных числах — по названию (А→Я, без учёта регистра, цифры как числа).

export const toSortNumber = (value) => {
    if (value === undefined || value === null || value === '') return 0;
    const parsed = parseInt(value, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
};

export const compareByName = (a, b) =>
    String(a?.name ?? '').trim().localeCompare(String(b?.name ?? '').trim(), 'ru', {
        numeric: true,
        sensitivity: 'base',
    });

// Компаратор по указанному числовому полю, затем по названию
export const compareByOrderField = (field) => (a, b) => {
    const diff = toSortNumber(a?.[field]) - toSortNumber(b?.[field]);
    return diff !== 0 ? diff : compareByName(a, b);
};

// Товары: поле sortOrder
export const compareItemsDefault = compareByOrderField('sortOrder');

// Товары на витрине по умолчанию: сначала в наличии, затем по sortOrder (меньше — выше), затем по названию
export const compareItemsStorefrontDefault = (a, b) => {
    const aExist = Boolean(a?.isExist);
    const bExist = Boolean(b?.isExist);
    if (aExist !== bExist) {
        return bExist ? 1 : -1;
    }
    return compareItemsDefault(a, b);
};

// Товары в админке по умолчанию: сначала категория (А→Я), затем sortOrder (меньше — выше), затем по названию
export const compareItemsAdminDefault = (a, b, getCategoryName = () => '') => {
    const aCatId = a?.categoryId || a?.kategoryId || 0;
    const bCatId = b?.categoryId || b?.kategoryId || 0;
    const aCatName = String(getCategoryName(aCatId) ?? '').trim();
    const bCatName = String(getCategoryName(bCatId) ?? '').trim();
    const catDiff = aCatName.localeCompare(bCatName, 'ru', {
        numeric: true,
        sensitivity: 'base',
    });
    if (catDiff !== 0) return catDiff;

    const catIdDiff = Number(aCatId) - Number(bCatId);
    if (catIdDiff !== 0) return catIdDiff;

    return compareItemsDefault(a, b);
};

// Подкатегории: поле categoryIndex
export const compareSubcategoriesDefault = compareByOrderField('categoryIndex');

// Главные категории: gridItemIndex (задаётся перетаскиванием); без позиции — в конец, при совпадении — по названию
export const compareMainCategoriesDefault = (a, b) => {
    const toIdx = (v) => (v === undefined || v === null || v === '' || Number.isNaN(parseInt(v, 10)) ? 9999 : parseInt(v, 10));
    const diff = toIdx(a?.gridItemIndex) - toIdx(b?.gridItemIndex);
    return diff !== 0 ? diff : compareByName(a, b);
};
