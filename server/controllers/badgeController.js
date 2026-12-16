const sequelize = require('../db');
const { Badge } = require('../models/models');
const ApiError = require('../error/ApiError');

function normalizeColor(raw, fallback = '#e11d48') {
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

function normalizeName(raw) {
    if (raw === undefined || raw === null) return '';
    return String(raw).trim().replace(/\s+/g, ' ').slice(0, 40);
}

function parseSortOrder(raw) {
    if (raw === undefined || raw === null) return null;
    const str = String(raw).trim();
    if (str === '' || str === 'undefined' || str === 'null') return null;
    const parsed = parseInt(str, 10);
    return Number.isNaN(parsed) ? null : parsed;
}

class BadgeController {
    async getAll(req, res, next) {
        try {
            const badges = await Badge.findAll({
                order: [['sortOrder', 'ASC'], ['id', 'ASC']]
            });
            return res.json(badges);
        } catch (error) {
            return next(ApiError.internal('Ошибка при получении бейджей: ' + error.message));
        }
    }

    async addBadge(req, res, next) {
        try {
            const name = normalizeName(req.body.name);
            if (!name) {
                return res.status(400).json({ message: 'Название бейджа не может быть пустым' });
            }

            const color = normalizeColor(req.body.color, '#e11d48');
            let sortOrder = parseSortOrder(req.body.sortOrder);
            if (sortOrder === null) {
                const maxOrder = await Badge.max('sortOrder');
                sortOrder = Number.isFinite(Number(maxOrder)) ? Number(maxOrder) + 1 : 0;
            }

            const badge = await Badge.create({ name, color, sortOrder });
            return res.status(201).json(badge);
        } catch (error) {
            return next(ApiError.badRequest(error.message));
        }
    }

    async updateBadgeById(req, res, next) {
        try {
            const { id } = req.params;
            const badge = await Badge.findOne({ where: { id } });
            if (!badge) {
                return res.status(404).json({ message: 'Бейдж не найден' });
            }

            const updateData = {};
            if (req.body.name !== undefined) {
                const name = normalizeName(req.body.name);
                if (!name) {
                    return res.status(400).json({ message: 'Название бейджа не может быть пустым' });
                }
                updateData.name = name;
            }
            if (req.body.color !== undefined) {
                updateData.color = normalizeColor(req.body.color, badge.color || '#e11d48');
            }
            if (req.body.sortOrder !== undefined) {
                const parsedOrder = parseSortOrder(req.body.sortOrder);
                if (parsedOrder !== null) {
                    updateData.sortOrder = parsedOrder;
                }
            }

            const updated = await badge.update(updateData);
            return res.json(updated);
        } catch (error) {
            return next(ApiError.badRequest(error.message));
        }
    }

    async reorderBadges(req, res, next) {
        try {
            const { orderedIds } = req.body;
            if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
                return res.status(400).json({ message: 'Список ID бейджей для сортировки пуст' });
            }

            const normalizedIds = orderedIds
                .map((rawId) => parseInt(rawId, 10))
                .filter((num) => Number.isInteger(num) && num > 0);

            if (normalizedIds.length === 0) {
                return res.status(400).json({ message: 'Некорректные ID бейджей' });
            }

            await sequelize.transaction(async (transaction) => {
                for (let index = 0; index < normalizedIds.length; index += 1) {
                    await Badge.update(
                        { sortOrder: index },
                        { where: { id: normalizedIds[index] }, transaction }
                    );
                }
            });

            const badges = await Badge.findAll({
                order: [['sortOrder', 'ASC'], ['id', 'ASC']]
            });
            return res.json(badges);
        } catch (error) {
            return next(ApiError.internal('Ошибка при изменении порядка бейджей: ' + error.message));
        }
    }

    async deleteBadgeById(req, res, next) {
        try {
            const { id } = req.params;
            const badge = await Badge.findOne({ where: { id } });
            if (!badge) {
                return res.status(404).json({ message: 'Бейдж не найден' });
            }

            const badgeId = Number(id);
            await sequelize.query(
                'UPDATE items SET "badgeIds" = array_remove("badgeIds", :badgeId) WHERE :badgeId = ANY("badgeIds")',
                { replacements: { badgeId } }
            );

            await badge.destroy();
            return res.json({ message: 'Бейдж удалён', id: badgeId });
        } catch (error) {
            return next(ApiError.internal('Ошибка при удалении бейджа: ' + error.message));
        }
    }
}

module.exports = new BadgeController();
