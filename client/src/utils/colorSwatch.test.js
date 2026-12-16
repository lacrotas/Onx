import { resolveColorSwatch, toHexInputValue } from './colorSwatch';

describe('resolveColorSwatch', () => {
    test('resolves standard Russian color names with ё and е', () => {
        expect(resolveColorSwatch('Чёрный')).toEqual({ background: '#1c1c1e', needsBorder: false });
        expect(resolveColorSwatch('черный')).toEqual({ background: '#1c1c1e', needsBorder: false });
        expect(resolveColorSwatch('Белый')).toEqual({ background: '#ffffff', needsBorder: true });
        expect(resolveColorSwatch('тёмно-синий')).toEqual({ background: '#1e3a8a', needsBorder: false });
        expect(resolveColorSwatch('Пыльно-розовый')).toEqual({ background: '#c79299', needsBorder: false });
        expect(resolveColorSwatch('Тёмно-серый')).toEqual({ background: '#5d6066', needsBorder: false });
        expect(resolveColorSwatch('Бежевый')).toEqual({ background: '#d6c2ae', needsBorder: true });
    });

    test('resolves HEX and RGB values', () => {
        expect(resolveColorSwatch('#ff0000')).toEqual({ background: '#ff0000', needsBorder: false });
        expect(resolveColorSwatch('#fff')).toEqual({ background: '#fff', needsBorder: true });
        expect(resolveColorSwatch('rgb(10, 20, 30)')).toEqual({ background: 'rgb(10, 20, 30)', needsBorder: false });
    });

    test('resolves compound colors with slash or hyphen', () => {
        const compound = resolveColorSwatch('чёрно-красный');
        expect(compound).toEqual({
            background: 'linear-gradient(135deg, #1c1c1e 50%, #ff3b30 50%)',
            needsBorder: false
        });

        const slashCompound = resolveColorSwatch('Белый / Синий');
        expect(slashCompound).toEqual({
            background: 'linear-gradient(135deg, #ffffff 50%, #0071e3 50%)',
            needsBorder: true
        });
    });

    test('resolves multicolor and returns null for unknown values', () => {
        const multi = resolveColorSwatch('Мультиколор');
        expect(multi?.background).toContain('conic-gradient');
        expect(resolveColorSwatch('Несуществующий цвет')).toBeNull();
        expect(resolveColorSwatch('')).toBeNull();
    });

    test('resolves custom colors from customColorMap and detects light hex shades', () => {
        const customMap = {
            'Капучино': '#b89f8d',
            'Слоновая кость': '#f8f4e8',
            'Чёрный': '#09090b'
        };
        expect(resolveColorSwatch('Капучино', customMap)).toEqual({
            background: '#b89f8d',
            needsBorder: false
        });
        expect(resolveColorSwatch('капучино', customMap)).toEqual({
            background: '#b89f8d',
            needsBorder: false
        });
        expect(resolveColorSwatch('Слоновая кость', customMap)).toEqual({
            background: '#f8f4e8',
            needsBorder: true
        });
        expect(resolveColorSwatch('Чёрный', customMap)).toEqual({
            background: '#09090b',
            needsBorder: false
        });
    });

    test('toHexInputValue normalizes 3/6-digit hex and falls back for gradients or null', () => {
        expect(toHexInputValue({ background: '#ABC' })).toBe('#aabbcc');
        expect(toHexInputValue({ background: '#C79299' })).toBe('#c79299');
        expect(toHexInputValue({ background: 'conic-gradient(#ff0, #00f)' })).toBe('#18181b');
        expect(toHexInputValue(null, '#ffffff')).toBe('#ffffff');
    });
});
