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

// Подкатегории: поле categoryIndex
export const compareSubcategoriesDefault = compareByOrderField('categoryIndex');

// Главные категории: gridItemIndex (задаётся перетаскиванием); без позиции — в конец, при совпадении — по названию
export const compareMainCategoriesDefault = (a, b) => {
    const toIdx = (v) => (v === undefined || v === null || v === '' || Number.isNaN(parseInt(v, 10)) ? 9999 : parseInt(v, 10));
    const diff = toIdx(a?.gridItemIndex) - toIdx(b?.gridItemIndex);
    return diff !== 0 ? diff : compareByName(a, b);
};
