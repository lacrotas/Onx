export const BADGE_COLOR_PRESETS = [
    { name: 'Красный', hex: '#e11d48' },
    { name: 'Зелёный', hex: '#16a34a' },
    { name: 'Синий', hex: '#0071e3' },
    { name: 'Оранжевый', hex: '#ea580c' },
    { name: 'Фиолетовый', hex: '#7c3aed' },
    { name: 'Бирюзовый', hex: '#0d9488' },
    { name: 'Розовый', hex: '#db2777' },
    { name: 'Графитовый', hex: '#334155' }
];

export const BADGE_TEXT_SUGGESTIONS = [
    'Акция',
    'Бесплатная доставка',
    'Хит',
    'Новинка',
    'Скидка',
    'Подарок'
];

export const BADGE_DEFAULT_ALPHA = 0.82;

export function normalizeHexColor(raw, fallback = '#e11d48') {
    if (typeof raw !== 'string') return fallback;
    const trimmed = raw.trim();
    const shortMatch = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
    if (shortMatch) {
        const [r, g, b] = shortMatch[1].split('');
        return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    const fullMatch = /^#([0-9a-fA-F]{6})$/.exec(trimmed);
    if (fullMatch) {
        return `#${fullMatch[1].toLowerCase()}`;
    }
    return fallback;
}

export function hexToBadgeRgba(hex, alpha = BADGE_DEFAULT_ALPHA) {
    const normalized = normalizeHexColor(hex);
    const r = parseInt(normalized.slice(1, 3), 16);
    const g = parseInt(normalized.slice(3, 5), 16);
    const b = parseInt(normalized.slice(5, 7), 16);
    const clampedAlpha = Math.max(0, Math.min(1, Number(alpha)));
    const safeAlpha = Number.isFinite(clampedAlpha) ? clampedAlpha : BADGE_DEFAULT_ALPHA;
    return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
}

export function normalizeBadgeIds(raw) {
    if (raw === undefined || raw === null || raw === '') return [];

    let list = raw;
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed) return [];
        if (trimmed.startsWith('[')) {
            try {
                list = JSON.parse(trimmed);
            } catch (e) {
                list = [];
            }
        } else if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
            list = trimmed.slice(1, -1).split(',');
        } else {
            list = trimmed.split(',');
        }
    }

    if (!Array.isArray(list)) return [];

    const seen = new Set();
    const result = [];
    for (const entry of list) {
        const num = parseInt(String(entry).trim(), 10);
        if (Number.isInteger(num) && num > 0 && !seen.has(num)) {
            seen.add(num);
            result.push(num);
        }
    }
    return result;
}

export function sortBadgesList(badges) {
    if (!Array.isArray(badges)) return [];
    return [...badges].sort((a, b) => {
        const orderA = Number.isFinite(Number(a?.sortOrder)) ? Number(a.sortOrder) : 0;
        const orderB = Number.isFinite(Number(b?.sortOrder)) ? Number(b.sortOrder) : 0;
        if (orderA !== orderB) return orderA - orderB;
        return (Number(a?.id) || 0) - (Number(b?.id) || 0);
    });
}

export function createBadgeMap(badges) {
    const map = new Map();
    if (!Array.isArray(badges)) return map;
    for (const badge of badges) {
        if (badge && badge.id !== undefined && badge.id !== null) {
            map.set(Number(badge.id), badge);
        }
    }
    return map;
}

export function resolveItemBadges(item, badgeSource, { respectStock = false } = {}) {
    if (!item || (respectStock && !item.isExist)) {
        return [];
    }

    const ids = normalizeBadgeIds(item.badgeIds);
    if (ids.length === 0) return [];

    const map = badgeSource instanceof Map
        ? badgeSource
        : createBadgeMap(badgeSource);

    if (map.size === 0) return [];

    const resolved = [];
    for (const id of ids) {
        const badge = map.get(id);
        if (badge) {
            resolved.push(badge);
        }
    }
    return sortBadgesList(resolved);
}
