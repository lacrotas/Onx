const CYRILLIC_MAP = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh',
    з: 'z', и: 'i', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c',
    ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu',
    я: 'ya', і: 'i', ў: 'u'
};

export const RESERVED_ALIASES = new Set([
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

export function transliterateToSlug(value) {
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

export function generateUniqueAlias(sourceText, existingAliases = [], { reservedSuffix = 'item' } = {}) {
    let base = transliterateToSlug(sourceText);
    if (!base) return '';

    if (RESERVED_ALIASES.has(base)) {
        base = `${base}-${reservedSuffix}`;
    }

    const taken = new Set(
        (existingAliases || [])
            .map((alias) => String(alias || '').trim().toLowerCase())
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

export function isAliasTaken(alias, existingAliases = []) {
    const normalized = String(alias || '').trim().toLowerCase();
    if (!normalized) return false;
    return (existingAliases || []).some(
        (existing) => String(existing || '').trim().toLowerCase() === normalized
    );
}

export function stripHtmlToText(html) {
    if (!html) return '';
    return String(html)
        .replace(/<[^>]*>?/gm, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

export function truncateOnWordBoundary(text, maxLen = 155) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length <= maxLen) return clean;

    const sliced = clean.slice(0, maxLen);
    const lastSpace = sliced.lastIndexOf(' ');
    const cutoff = lastSpace >= Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced;
    return `${cutoff.replace(/[,:;.\-–—]+$/g, '').trim()}...`;
}

function pickBestFitTitle(candidates, maxLen = 70) {
    for (const candidate of candidates) {
        if (candidate && candidate.length <= maxLen) {
            return candidate;
        }
    }
    const last = candidates[candidates.length - 1] || '';
    return truncateOnWordBoundary(last, maxLen);
}

export function generateProductSeo({ name, categoryName = '', description = '' }) {
    const cleanName = String(name || '').replace(/\s+/g, ' ').trim();
    const cleanCat = String(categoryName || '').replace(/\s+/g, ' ').trim();
    if (!cleanName) {
        return { seo_title: '', seo_desc: '' };
    }

    const seo_title = pickBestFitTitle([
        `Купить ${cleanName} в Минске и Беларуси | ONX.BY`,
        `Купить ${cleanName} в Минске | ONX.BY`,
        `Купить ${cleanName} | ONX.BY`
    ]);

    const plainDesc = stripHtmlToText(description);
    let seo_desc = '';
    if (plainDesc.length >= 20) {
        seo_desc = truncateOnWordBoundary(plainDesc, 155);
    } else {
        const fullDesc = `Купить ${cleanName}${cleanCat ? ` (${cleanCat.toLowerCase()})` : ''} в интернет-магазине ONX.BY. Официальная гарантия, характеристики и быстрая доставка по Минску и Беларуси.`;
        if (fullDesc.length <= 160) {
            seo_desc = fullDesc;
        } else {
            const shortDesc = `Купить ${cleanName} в интернет-магазине ONX.BY. Официальная гарантия и быстрая доставка по Минску и Беларуси.`;
            seo_desc = shortDesc.length <= 160 ? shortDesc : truncateOnWordBoundary(shortDesc, 160);
        }
    }

    return { seo_title, seo_desc };
}

export function generateSubcategorySeo({ name, mainCategoryName = '' }) {
    const cleanName = String(name || '').replace(/\s+/g, ' ').trim();
    const cleanMain = String(mainCategoryName || '').replace(/\s+/g, ' ').trim();
    if (!cleanName) {
        return { seo_title: '', seo_desc: '' };
    }

    const seo_title = pickBestFitTitle([
        `${cleanName}${cleanMain ? ` — ${cleanMain}` : ''} | Купить в Минске | ONX.BY`,
        `${cleanName} — купить в Минске и Беларуси | ONX.BY`,
        `${cleanName} | ONX.BY`
    ]);

    const fullDesc = `Купить ${cleanName.toLowerCase()} в интернет-магазине ONX.BY по выгодным ценам. Большой выбор, официальная гарантия и быстрая доставка по Минску и Беларуси.`;
    const seo_desc = fullDesc.length <= 160
        ? fullDesc
        : truncateOnWordBoundary(
            `Купить ${cleanName.toLowerCase()} в интернет-магазине ONX.BY. Гарантия и быстрая доставка по Минску и Беларуси.`,
            160
        );

    return { seo_title, seo_desc };
}

export function generateMainCategorySeo({ name }) {
    const cleanName = String(name || '').replace(/\s+/g, ' ').trim();
    if (!cleanName) {
        return { seo_title: '', seo_desc: '' };
    }

    const seo_title = pickBestFitTitle([
        `${cleanName} — купить в Минске и Беларуси | ONX.BY`,
        `${cleanName} | ONX.BY`
    ]);

    const fullDesc = `Каталог раздела «${cleanName}» в интернет-магазине ONX.BY. Большой выбор, выгодные цены, официальная гарантия и быстрая доставка по Минску и Беларуси.`;
    const seo_desc = fullDesc.length <= 160
        ? fullDesc
        : truncateOnWordBoundary(
            `Каталог «${cleanName}» в ONX.BY. Выгодные цены, гарантия и быстрая доставка по Минску и Беларуси.`,
            160
        );

    return { seo_title, seo_desc };
}
