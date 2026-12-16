const { Attribute, Category, Item } = require('../models/models');
const sequelize = require('../db');
const ApiError = require('../error/ApiError');

function parseCategoryId(raw) {
    if (raw === undefined || raw === null || raw === '' || raw === 'undefined' || raw === 'null') {
        return null;
    }
    const num = Number(raw);
    return Number.isInteger(num) && num > 0 ? num : null;
}

function parseValuesList(raw) {
    let arr = raw;
    if (typeof raw === 'string') {
        try {
            arr = JSON.parse(raw);
        } catch (e) {
            arr = [];
        }
    }
    return Array.isArray(arr) ? arr : [];
}

function normalizeValues(values, buttonType) {
    if (buttonType === 'check' || buttonType === 'number') {
        return [];
    }
    const seen = new Set();
    const result = [];
    for (const item of parseValuesList(values)) {
        if (item === undefined || item === null) continue;
        const trimmed = String(item).trim();
        if (!trimmed || seen.has(trimmed)) continue;
        seen.add(trimmed);
        result.push(trimmed);
    }
    return result;
}

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function normalizeColorMap(rawColorMap, buttonType) {
    if (buttonType !== 'color') {
        return {};
    }
    const parsed = parseSpecsObject(rawColorMap);
    if (!parsed) {
        return {};
    }
    const result = {};
    Object.entries(parsed).forEach(([rawKey, rawVal]) => {
        const key = String(rawKey || '').trim();
        const val = String(rawVal || '').trim().toLowerCase();
        if (key && HEX_COLOR_RE.test(val)) {
            result[key] = val;
        }
    });
    return result;
}

function parseSpecsObject(raw) {
    if (!raw) return null;
    if (typeof raw === 'object' && !Array.isArray(raw)) {
        return raw;
    }
    if (typeof raw === 'string' && raw.trim()) {
        try {
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
        } catch (e) {
            return null;
        }
    }
    return null;
}

async function computeAttributesStats(attributes) {
    if (!Array.isArray(attributes) || attributes.length === 0) {
        return new Map();
    }

    const categoryIds = Array.from(
        new Set(
            attributes
                .map((attr) => Number(attr.categoryId))
                .filter((id) => Number.isInteger(id) && id > 0)
        )
    );

    const statsByAttrId = new Map();
    for (const attr of attributes) {
        statsByAttrId.set(attr.id, {
            itemsCount: 0,
            valueCounts: {},
            numberRange: null
        });
    }

    if (categoryIds.length === 0) {
        return statsByAttrId;
    }

    const items = await Item.findAll({
        where: { categoryId: categoryIds },
        attributes: ['id', 'categoryId', 'specificationsJSONB'],
        raw: true
    });

    const itemsByCatId = new Map();
    for (const item of items) {
        const catId = Number(item.categoryId);
        if (!itemsByCatId.has(catId)) {
            itemsByCatId.set(catId, []);
        }
        itemsByCatId.get(catId).push(parseSpecsObject(item.specificationsJSONB));
    }

    for (const attr of attributes) {
        const catItems = itemsByCatId.get(Number(attr.categoryId)) || [];
        const stat = {
            itemsCount: 0,
            valueCounts: {},
            numberRange: null
        };
        let minVal = Infinity;
        let maxVal = -Infinity;
        let hasNumber = false;

        for (const specs of catItems) {
            if (!specs || !Object.prototype.hasOwnProperty.call(specs, attr.name)) continue;
            const rawVal = specs[attr.name];
            if (rawVal === undefined || rawVal === null) continue;

            if (attr.buttonType === 'check') {
                if (rawVal === true || String(rawVal).trim().toLowerCase() === 'true') {
                    stat.itemsCount += 1;
                }
                continue;
            }

            const strVal = String(rawVal).trim();
            if (!strVal) continue;

            stat.itemsCount += 1;

            if (attr.buttonType === 'number') {
                const num = parseFloat(strVal.replace(',', '.'));
                if (!isNaN(num) && Number.isFinite(num)) {
                    hasNumber = true;
                    if (num < minVal) minVal = num;
                    if (num > maxVal) maxVal = num;
                }
            } else {
                stat.valueCounts[strVal] = (stat.valueCounts[strVal] || 0) + 1;
            }
        }

        if (attr.buttonType === 'number' && hasNumber) {
            stat.numberRange = { min: minVal, max: maxVal };
        }

        statsByAttrId.set(attr.id, stat);
    }

    return statsByAttrId;
}

class attributeController {

    async getAllAttributeByKategoryId(req, res) {
        const categoryId = req.params.categoryId || req.params.kategoryId;
        const attribute = await Attribute.findAll({
            where: { categoryId },
            include: [{ model: Category, attributes: ['id', 'name'] }],
            order: [['filterIndex', 'ASC'], ['id', 'ASC']]
        });
        return res.json(attribute);
    }

    async getAllAttribute(req, res) {
        try {
            const attributes = await Attribute.findAll({
                include: [{ model: Category, attributes: ['id', 'name'] }],
                order: [['filterIndex', 'ASC'], ['id', 'ASC']]
            });

            if (req.query.includeStats === 'true') {
                const statsMap = await computeAttributesStats(attributes);
                const enriched = attributes.map((attr) => {
                    const plain = attr.toJSON();
                    plain.stats = statsMap.get(attr.id) || { itemsCount: 0, valueCounts: {}, numberRange: null };
                    return plain;
                });
                return res.json(enriched);
            }

            return res.json(attributes);
        } catch (error) {
            console.error('Ошибка при получении фильтров:', error);
            return res.status(500).json({ message: 'Ошибка сервера при загрузке фильтров' });
        }
    }

    async getAttributeById(req, res) {
        const { id } = req.params;
        const attribute = await Attribute.findOne({
            where: { id },
            include: [{ model: Category, attributes: ['id', 'name'] }]
        });
        return res.json(attribute);
    }

    async addAttribute(req, res, next) {
        try {
            const { name, buttonType, categoryId, kategoryId, addition, attributeValues, colorMap, filterIndex } = req.body;
            const trimmedName = String(name || '').trim();
            if (!trimmedName) {
                return res.status(400).json({ message: 'Укажите название фильтра' });
            }

            const targetCategoryId = parseCategoryId(categoryId !== undefined ? categoryId : kategoryId);
            if (!targetCategoryId) {
                return res.status(400).json({ message: 'Выберите категорию' });
            }

            const existingInCategory = await Attribute.findAll({
                where: { categoryId: targetCategoryId },
                attributes: ['id', 'name', 'filterIndex'],
                raw: true
            });

            const normalizedNewName = trimmedName.toLowerCase();
            const hasDuplicate = existingInCategory.some(
                (attr) => String(attr.name || '').trim().toLowerCase() === normalizedNewName
            );
            if (hasDuplicate) {
                return res.status(400).json({ message: 'Фильтр с таким названием уже существует в этой категории' });
            }

            let nextFilterIndex;
            if (filterIndex !== undefined && filterIndex !== '' && filterIndex !== null && !isNaN(Number(filterIndex))) {
                nextFilterIndex = Number(filterIndex);
            } else {
                const maxIndex = existingInCategory.reduce(
                    (max, attr) => Math.max(max, Number(attr.filterIndex) || 0),
                    -1
                );
                nextFilterIndex = maxIndex + 1;
            }

            const resolvedButtonType = buttonType || 'check';
            const normalizedValues = normalizeValues(attributeValues, resolvedButtonType);
            const normalizedColorMap = normalizeColorMap(colorMap, resolvedButtonType);

            const created = await Attribute.create({
                name: trimmedName,
                buttonType: resolvedButtonType,
                categoryId: targetCategoryId,
                addition: resolvedButtonType === 'number' ? String(addition || '').trim() : '',
                attributeValues: normalizedValues,
                colorMap: normalizedColorMap,
                filterIndex: nextFilterIndex
            });

            const withCategory = await Attribute.findByPk(created.id, {
                include: [{ model: Category, attributes: ['id', 'name'] }]
            });
            return res.json(withCategory || created);
        } catch (e) {
            next(ApiError.badRequest(e.message));
        }
    }

    async deleteAttributeById(req, res) {
        try {
            const { id } = req.params;
            const result = await sequelize.transaction(async (t) => {
                const attribute = await Attribute.findOne({ where: { id }, transaction: t });
                if (!attribute) {
                    return null;
                }

                let affectedItemsCount = 0;
                if (attribute.categoryId && attribute.name) {
                    const items = await Item.findAll({
                        where: { categoryId: attribute.categoryId },
                        transaction: t
                    });

                    for (const item of items) {
                        const specs = parseSpecsObject(item.specificationsJSONB);
                        if (!specs || !Object.prototype.hasOwnProperty.call(specs, attribute.name)) {
                            continue;
                        }
                        const nextSpecs = { ...specs };
                        delete nextSpecs[attribute.name];
                        await item.update({ specificationsJSONB: nextSpecs }, { transaction: t });
                        affectedItemsCount += 1;
                    }
                }

                await attribute.destroy({ transaction: t });
                return { affectedItemsCount };
            });

            if (!result) {
                return res.status(404).json({ message: 'Атрибут не найден' });
            }
            return res.json({
                message: 'Атрибут удален',
                affectedItemsCount: result.affectedItemsCount
            });
        } catch (error) {
            console.error('Delete error:', error);
            return res.status(500).json({ message: 'Ошибка сервера при удалении фильтра' });
        }
    }

    async updateAttributeById(req, res) {
        const { id } = req.params;

        try {
            const existing = await Attribute.findByPk(id);
            if (!existing) {
                return res.status(404).json({ message: 'Запись не найдена' });
            }

            const body = req.body || {};
            const hasName = body.name !== undefined;
            const trimmedName = hasName ? String(body.name || '').trim() : existing.name;
            if (!trimmedName) {
                return res.status(400).json({ message: 'Укажите название фильтра' });
            }

            const rawCat = body.categoryId !== undefined ? body.categoryId : body.kategoryId;
            const parsedCat = parseCategoryId(rawCat);
            const targetCategoryId = parsedCat !== null ? parsedCat : existing.categoryId;

            if (targetCategoryId) {
                const siblings = await Attribute.findAll({
                    where: { categoryId: targetCategoryId },
                    attributes: ['id', 'name'],
                    raw: true
                });
                const normalizedNewName = trimmedName.toLowerCase();
                const hasDuplicate = siblings.some(
                    (attr) => Number(attr.id) !== Number(id)
                        && String(attr.name || '').trim().toLowerCase() === normalizedNewName
                );
                if (hasDuplicate) {
                    return res.status(400).json({ message: 'Фильтр с таким названием уже существует в этой категории' });
                }
            }

            const newButtonType = body.buttonType !== undefined ? body.buttonType : existing.buttonType;
            const hasAttributeValues = body.attributeValues !== undefined;
            const nextValues = hasAttributeValues
                ? normalizeValues(body.attributeValues, newButtonType)
                : normalizeValues(existing.attributeValues, newButtonType);

            const nextAddition = body.addition !== undefined
                ? (newButtonType === 'number' ? String(body.addition || '').trim() : '')
                : (newButtonType === 'number' ? (existing.addition || '') : '');

            const nextFilterIndex = (body.filterIndex !== undefined && body.filterIndex !== '' && body.filterIndex !== null && !isNaN(Number(body.filterIndex)))
                ? Number(body.filterIndex)
                : existing.filterIndex;

            let rawValueRenames = body.valueRenames;
            if (typeof rawValueRenames === 'string') {
                try {
                    rawValueRenames = JSON.parse(rawValueRenames);
                } catch (e) {
                    rawValueRenames = {};
                }
            }
            const valueRenames = {};
            if (rawValueRenames && typeof rawValueRenames === 'object' && !Array.isArray(rawValueRenames)) {
                Object.entries(rawValueRenames).forEach(([oldVal, newVal]) => {
                    const cleanOld = String(oldVal || '').trim();
                    const cleanNew = String(newVal || '').trim();
                    if (cleanOld && cleanNew && cleanOld !== cleanNew) {
                        valueRenames[cleanOld] = cleanNew;
                    }
                });
            }

            let rawRemovedValues = body.removedValues;
            if (typeof rawRemovedValues === 'string') {
                try {
                    rawRemovedValues = JSON.parse(rawRemovedValues);
                } catch (e) {
                    rawRemovedValues = [];
                }
            }

            let removedValuesList = Array.isArray(rawRemovedValues)
                ? rawRemovedValues.map((v) => String(v || '').trim()).filter(Boolean)
                : null;

            if (removedValuesList === null && hasAttributeValues && (newButtonType === 'select' || newButtonType === 'color')) {
                const nextValuesSet = new Set(nextValues);
                const prevValues = normalizeValues(existing.attributeValues, existing.buttonType);
                removedValuesList = prevValues.filter(
                    (val) => !nextValuesSet.has(val) && !Object.prototype.hasOwnProperty.call(valueRenames, val)
                );
            }

            const removedValuesSet = new Set(removedValuesList || []);

            const nextColorMap = body.colorMap !== undefined
                ? normalizeColorMap(body.colorMap, newButtonType)
                : normalizeColorMap(existing.colorMap, newButtonType);

            if (newButtonType === 'color') {
                Object.entries(valueRenames).forEach(([oldVal, newVal]) => {
                    if (Object.prototype.hasOwnProperty.call(nextColorMap, oldVal)) {
                        if (!Object.prototype.hasOwnProperty.call(nextColorMap, newVal)) {
                            nextColorMap[newVal] = nextColorMap[oldVal];
                        }
                        delete nextColorMap[oldVal];
                    }
                });
                removedValuesSet.forEach((removedVal) => {
                    delete nextColorMap[removedVal];
                });
            }

            const result = await sequelize.transaction(async (t) => {
                const oldName = existing.name;
                const newName = trimmedName;
                const nameChanged = oldName !== newName;
                const hasValueUpdates = Object.keys(valueRenames).length > 0 || removedValuesSet.size > 0;
                let affectedItemsCount = 0;

                if (existing.categoryId && (nameChanged || hasValueUpdates)) {
                    const items = await Item.findAll({
                        where: { categoryId: existing.categoryId },
                        transaction: t
                    });

                    for (const item of items) {
                        const specs = parseSpecsObject(item.specificationsJSONB);
                        if (!specs) continue;

                        const nextSpecs = { ...specs };
                        let changed = false;

                        if (nameChanged && Object.prototype.hasOwnProperty.call(nextSpecs, oldName)) {
                            const movedVal = nextSpecs[oldName];
                            if (!Object.prototype.hasOwnProperty.call(nextSpecs, newName) || nextSpecs[newName] === '' || nextSpecs[newName] === null || nextSpecs[newName] === undefined) {
                                nextSpecs[newName] = movedVal;
                            }
                            delete nextSpecs[oldName];
                            changed = true;
                        }

                        if (hasValueUpdates && Object.prototype.hasOwnProperty.call(nextSpecs, newName)) {
                            const currentVal = nextSpecs[newName];
                            if (currentVal !== undefined && currentVal !== null) {
                                const trimmedCurrent = String(currentVal).trim();
                                if (Object.prototype.hasOwnProperty.call(valueRenames, trimmedCurrent)) {
                                    nextSpecs[newName] = valueRenames[trimmedCurrent];
                                    changed = true;
                                } else if (removedValuesSet.has(trimmedCurrent)) {
                                    delete nextSpecs[newName];
                                    changed = true;
                                }
                            }
                        }

                        if (changed) {
                            await item.update({ specificationsJSONB: nextSpecs }, { transaction: t });
                            affectedItemsCount += 1;
                        }
                    }
                }

                await existing.update({
                    name: newName,
                    buttonType: newButtonType,
                    categoryId: targetCategoryId,
                    addition: nextAddition,
                    attributeValues: nextValues,
                    colorMap: nextColorMap,
                    filterIndex: nextFilterIndex
                }, { transaction: t });

                const updatedWithCat = await Attribute.findByPk(id, {
                    include: [{ model: Category, attributes: ['id', 'name'] }],
                    transaction: t
                });

                return {
                    updatedRows: updatedWithCat || existing,
                    affectedItemsCount
                };
            });

            return res.status(200).json({
                message: 'Данные успешно обновлены',
                updatedRows: result.updatedRows,
                affectedItemsCount: result.affectedItemsCount
            });
        } catch (error) {
            console.error('Ошибка при обновлении данных:', error);
            return res.status(500).json({ message: 'Ошибка сервера при обновлении фильтра' });
        }
    }

    async reorderAttributes(req, res) {
        try {
            const { categoryId, orderedIds } = req.body || {};
            const targetCategoryId = parseCategoryId(categoryId);
            if (!targetCategoryId) {
                return res.status(400).json({ message: 'Некорректный ID категории' });
            }
            if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
                return res.status(400).json({ message: 'Передайте список ID для сортировки' });
            }

            const cleanIds = orderedIds
                .map((id) => Number(id))
                .filter((id) => Number.isInteger(id) && id > 0);

            if (cleanIds.length !== orderedIds.length) {
                return res.status(400).json({ message: 'Некорректный список ID фильтров' });
            }

            await sequelize.transaction(async (t) => {
                for (let idx = 0; idx < cleanIds.length; idx += 1) {
                    await Attribute.update(
                        { filterIndex: idx },
                        {
                            where: { id: cleanIds[idx], categoryId: targetCategoryId },
                            transaction: t
                        }
                    );
                }
            });

            return res.json({ message: 'Порядок фильтров обновлён' });
        } catch (error) {
            console.error('Ошибка при сортировке фильтров:', error);
            return res.status(500).json({ message: 'Ошибка сервера при изменении порядка' });
        }
    }
}

module.exports = new attributeController();