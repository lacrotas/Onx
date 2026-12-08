const { Op } = require('sequelize');

const CYRILLIC_MAP = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh',
    з: 'z', и: 'i', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c',
    ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu',
    я: 'ya', і: 'i', ў: 'u'
};

const RESERVED_ALIASES = new Set([
    'admin',
    'login',
    'busket',
    'my-orders',
    'returns',
    'return-policy',
    'privacy',
    'privacy-policy',
    'itemsearch',
    'itempreview',
    'item',
    'kategory',
    'itemmain',
    'itemkategory',
    '404',
    'api',
    'static',
    'images',
    'video',
    'feed',
    'google-merchant'
]);

const MAX_SLUG_LENGTH = 90;

function transliterateToSlug(value) {
    if (value === undefined || value === null) return '';

    const normalized = String(value).normalize('NFKC').trim().toLowerCase();
    if (!normalized) return '';

    let transliterated = '';
    for (const ch of normalized) {
        transliterated += Object.prototype.hasOwnProperty.call(CYRILLIC_MAP, ch)
            ? CYRILLIC_MAP[ch]
            : ch;
    }

    const slug = transliterated
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '');

    if (!slug) return '';
    return slug.slice(0, MAX_SLUG_LENGTH).replace(/-+$/g, '');
}

async function ensureUniqueAlias(
    Model,
    rawAlias,
    fallbackName,
    { excludeId = null, reservedSuffix = 'item' } = {}
) {
    let base = transliterateToSlug(rawAlias) || transliterateToSlug(fallbackName);
    if (!base) {
        base = `${reservedSuffix}-${Date.now()}`;
    }
    if (RESERVED_ALIASES.has(base)) {
        base = `${base}-${reservedSuffix}`;
    }

    const whereClause = {
        alias: {
            [Op.or]: [
                { [Op.iLike]: base },
                { [Op.iLike]: `${base}-%` }
            ]
        }
    };

    if (excludeId !== null && excludeId !== undefined) {
        whereClause.id = { [Op.ne]: excludeId };
    }

    const existingRows = await Model.findAll({
        attributes: ['id', 'alias'],
        where: whereClause
    });

    const taken = new Set(
        existingRows
            .map((row) => String(row.alias || '').trim().toLowerCase())
            .filter(Boolean)
    );

    if (!taken.has(base)) {
        return base;
    }

    let suffix = 2;
    while (taken.has(`${base}-${suffix}`)) {
        suffix += 1;
    }
    return `${base}-${suffix}`;
}

module.exports = {
    CYRILLIC_MAP,
    RESERVED_ALIASES,
    transliterateToSlug,
    ensureUniqueAlias
};
