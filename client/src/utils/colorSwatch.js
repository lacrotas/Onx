const COLOR_MAP = {
    'черный': '#1c1c1e',
    'чёрный': '#1c1c1e',
    'белый': '#ffffff',
    'серый': '#8e8e93',
    'светло-серый': '#d1d1d6',
    'темно-серый': '#5d6066',
    'тёмно-серый': '#5d6066',
    'графит': '#3a3a3c',
    'графитовый': '#3a3a3c',
    'антрацит': '#2c2c2e',
    'красный': '#ff3b30',
    'бордовый': '#7f1d1d',
    'вишневый': '#881337',
    'вишнёвый': '#881337',
    'синий': '#0071e3',
    'голубой': '#38bdf8',
    'бирюзовый': '#06b6d4',
    'темно-синий': '#1e3a8a',
    'тёмно-синий': '#1e3a8a',
    'зеленый': '#34c759',
    'зелёный': '#34c759',
    'салатовый': '#84cc16',
    'оливковый': '#6b7f3a',
    'хаки': '#6b705c',
    'желтый': '#ffcc00',
    'жёлтый': '#ffcc00',
    'оранжевый': '#ff9500',
    'фиолетовый': '#af52de',
    'сиреневый': '#c084fc',
    'лиловый': '#a855f7',
    'розовый': '#ff2d55',
    'пыльно-розовый': '#c79299',
    'пыльно розовый': '#c79299',
    'фуксия': '#d946ef',
    'коричневый': '#8b5a2b',
    'бежевый': '#d6c2ae',
    'кремовый': '#f5ecd7',
    'песочный': '#d6c096',
    'золотой': 'linear-gradient(135deg, #f6d365 0%, #d4af37 100%)',
    'золотистый': 'linear-gradient(135deg, #f6d365 0%, #d4af37 100%)',
    'серебристый': 'linear-gradient(135deg, #e5e7eb 0%, #9ca3af 100%)',
    'серебро': 'linear-gradient(135deg, #e5e7eb 0%, #9ca3af 100%)',
    'хром': 'linear-gradient(135deg, #f3f4f6 0%, #9ca3af 100%)',
    'бронзовый': 'linear-gradient(135deg, #cd7f32 0%, #8c5220 100%)',
    'медный': 'linear-gradient(135deg, #d97757 0%, #9a3412 100%)',
    'прозрачный': 'repeating-conic-gradient(#e5e5ea 0% 25%, #ffffff 0% 50%) 50% / 8px 8px',
    'разноцветный': 'conic-gradient(#ff3b30, #ff9500, #ffcc00, #34c759, #0071e3, #af52de, #ff3b30)',
    'мультиколор': 'conic-gradient(#ff3b30, #ff9500, #ffcc00, #34c759, #0071e3, #af52de, #ff3b30)'
};

const LIGHT_COLORS = new Set(['белый', 'светло-серый', 'бежевый', 'кремовый', 'песочный', 'прозрачный', 'желтый', 'жёлтый']);

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const FUNC_COLOR_RE = /^(rgb|hsl)a?\([^)]+\)$/i;

function normalizeKey(str) {
    return String(str || '').trim().toLowerCase().replace(/ё/g, 'е');
}

function expandHex(hex) {
    const clean = String(hex || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(clean)) return clean.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(clean)) {
        const r = clean[1];
        const g = clean[2];
        const b = clean[3];
        return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    return null;
}

function isLightHexColor(hex) {
    const full = expandHex(hex);
    if (!full) return false;
    const r = parseInt(full.slice(1, 3), 16) / 255;
    const g = parseInt(full.slice(3, 5), 16) / 255;
    const b = parseInt(full.slice(5, 7), 16) / 255;
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
    return luminance > 0.82;
}

function resolveSingleColor(token) {
    const trimmed = String(token || '').trim();
    if (!trimmed) return null;

    if (HEX_RE.test(trimmed)) {
        return {
            color: trimmed,
            needsBorder: isLightHexColor(trimmed)
        };
    }

    if (FUNC_COLOR_RE.test(trimmed)) {
        return {
            color: trimmed,
            needsBorder: false
        };
    }

    const key = normalizeKey(trimmed);
    if (COLOR_MAP[key]) {
        return {
            color: COLOR_MAP[key],
            needsBorder: LIGHT_COLORS.has(key)
        };
    }

    // Попытка сопоставить прилагательное в корне (например, «черно» -> «черный»)
    if (key.endsWith('о')) {
        const stem = key.slice(0, -1);
        const matchKey = Object.keys(COLOR_MAP).find((k) => normalizeKey(k).startsWith(stem) && !k.includes('-'));
        if (matchKey) {
            return {
                color: COLOR_MAP[matchKey],
                needsBorder: LIGHT_COLORS.has(matchKey)
            };
        }
    }

    return null;
}

function findCustomColor(trimmed, customColorMap) {
    if (!customColorMap || typeof customColorMap !== 'object' || Array.isArray(customColorMap)) {
        return null;
    }
    if (Object.prototype.hasOwnProperty.call(customColorMap, trimmed)) {
        return customColorMap[trimmed];
    }
    const targetKey = normalizeKey(trimmed);
    const matchedKey = Object.keys(customColorMap).find((k) => normalizeKey(k) === targetKey);
    return matchedKey ? customColorMap[matchedKey] : null;
}

/**
 * Определяет CSS-фон и необходимость рамки для цветного свотча по названию или HEX/RGB.
 * При наличии customColorMap (заданной в админке) сначала ищет оттенок там.
 * Поддерживает составные цвета через дефис или слэш (например, «чёрно-красный», «белый/синий»).
 */
export function resolveColorSwatch(rawValue, customColorMap = null) {
    const trimmed = String(rawValue || '').trim();
    if (!trimmed) return null;

    const customValue = findCustomColor(trimmed, customColorMap);
    if (customValue) {
        const customResolved = resolveSingleColor(customValue);
        if (customResolved) {
            return {
                background: customResolved.color,
                needsBorder: customResolved.needsBorder
            };
        }
    }

    const direct = resolveSingleColor(trimmed);
    if (direct) {
        return {
            background: direct.color,
            needsBorder: direct.needsBorder
        };
    }

    const parts = trimmed.split(/[/,-]/).map((part) => part.trim()).filter(Boolean);
    if (parts.length === 2) {
        const c1 = resolveSingleColor(parts[0]);
        const c2 = resolveSingleColor(parts[1]);
        if (c1 && c2 && !c1.color.includes('gradient') && !c2.color.includes('gradient')) {
            return {
                background: `linear-gradient(135deg, ${c1.color} 50%, ${c2.color} 50%)`,
                needsBorder: c1.needsBorder || c2.needsBorder
            };
        }
    }

    return null;
}

/**
 * Возвращает валидный 6-значный HEX для <input type="color"> из объекта swatch или HEX-строки.
 */
export function toHexInputValue(swatch, fallback = '#18181b') {
    const candidate = typeof swatch === 'string' ? swatch : swatch?.background;
    const expanded = expandHex(candidate);
    return expanded || fallback;
}
