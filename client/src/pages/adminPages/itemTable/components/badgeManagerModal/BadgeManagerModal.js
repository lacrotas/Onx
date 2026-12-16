import React, { useState, useEffect, useMemo } from 'react';
import ReactDOM from 'react-dom';
import {
    FiX,
    FiTag,
    FiCheck,
    FiEdit2,
    FiTrash2,
    FiArrowUp,
    FiArrowDown,
    FiPlus
} from 'react-icons/fi';
import {
    BADGE_COLOR_PRESETS,
    BADGE_TEXT_SUGGESTIONS,
    hexToBadgeRgba,
    normalizeHexColor
} from '../../../../../utils/badges';
import {
    createBadge,
    updateBadgeById,
    reorderBadges,
    deleteBadgeById
} from '../../../../../http/badgeApi';
import { useAdminFeedback } from '../../../shared/context/AdminFeedbackContext';
import './BadgeManagerModal.scss';

const SUGGESTION_COLOR_MAP = {
    'Акция': '#e11d48',
    'Бесплатная доставка': '#16a34a',
    'Хит': '#ea580c',
    'Новинка': '#0071e3',
    'Скидка': '#db2777',
    'Подарок': '#7c3aed'
};

function formatProductsCount(count) {
    const abs = Math.abs(Number(count) || 0) % 100;
    const last = abs % 10;
    if (abs >= 11 && abs <= 19) return `${count} товаров`;
    if (last === 1) return `${count} товар`;
    if (last >= 2 && last <= 4) return `${count} товара`;
    return `${count} товаров`;
}

const BadgeManagerModal = ({
    isOpen,
    onClose,
    badges = [],
    badgeUsageCounts = {},
    onBadgesChange,
    onBadgeDeleted
}) => {
    const { showToast, confirm } = useAdminFeedback();

    const [editingBadge, setEditingBadge] = useState(null);
    const [name, setName] = useState('');
    const [color, setColor] = useState(BADGE_COLOR_PRESETS[0].hex);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && !isSubmitting) {
                onClose();
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, isSubmitting, onClose]);

    useEffect(() => {
        if (!isOpen) {
            setEditingBadge(null);
            setName('');
            setColor(BADGE_COLOR_PRESETS[0].hex);
        }
    }, [isOpen]);

    const availableSuggestions = useMemo(() => {
        const existingNames = new Set(
            badges.map((b) => String(b.name || '').trim().toLowerCase())
        );
        return BADGE_TEXT_SUGGESTIONS.filter(
            (suggestion) => !existingNames.has(suggestion.toLowerCase())
        );
    }, [badges]);

    if (!isOpen) return null;

    const resetForm = () => {
        setEditingBadge(null);
        setName('');
        setColor(BADGE_COLOR_PRESETS[0].hex);
    };

    const startEditing = (badge) => {
        setEditingBadge(badge);
        setName(badge.name || '');
        setColor(normalizeHexColor(badge.color));
    };

    const handleApplySuggestion = (suggestion) => {
        setName(suggestion);
        if (SUGGESTION_COLOR_MAP[suggestion]) {
            setColor(SUGGESTION_COLOR_MAP[suggestion]);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const trimmedName = name.trim().replace(/\s+/g, ' ');
        if (!trimmedName) {
            showToast({ message: 'Введите текст бейджа', type: 'error' });
            return;
        }

        const duplicate = badges.find(
            (b) => (!editingBadge || b.id !== editingBadge.id)
                && String(b.name || '').trim().toLowerCase() === trimmedName.toLowerCase()
        );
        if (duplicate) {
            showToast({ message: `Бейдж «${trimmedName}» уже существует`, type: 'warning' });
            return;
        }

        setIsSubmitting(true);
        try {
            const normalizedColor = normalizeHexColor(color);
            if (editingBadge) {
                const updated = await updateBadgeById(editingBadge.id, {
                    name: trimmedName,
                    color: normalizedColor
                });
                const nextList = badges.map((b) => (b.id === updated.id ? updated : b));
                onBadgesChange?.(nextList);
                showToast({ message: `Бейдж «${updated.name}» обновлён`, type: 'success' });
                resetForm();
            } else {
                const created = await createBadge({
                    name: trimmedName,
                    color: normalizedColor
                });
                onBadgesChange?.([...badges, created]);
                showToast({ message: `Бейдж «${created.name}» создан`, type: 'success' });
                resetForm();
            }
        } catch (error) {
            showToast({ message: error.message || 'Ошибка при сохранении бейджа', type: 'error' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleMove = async (index, direction) => {
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= badges.length) return;

        const previous = badges;
        const reordered = [...badges];
        const [moved] = reordered.splice(index, 1);
        reordered.splice(targetIndex, 0, moved);

        const optimistic = reordered.map((b, idx) => ({ ...b, sortOrder: idx }));
        onBadgesChange?.(optimistic);

        try {
            const savedList = await reorderBadges(optimistic.map((b) => b.id));
            onBadgesChange?.(savedList);
        } catch (error) {
            onBadgesChange?.(previous);
            showToast({ message: error.message || 'Не удалось изменить порядок', type: 'error' });
        }
    };

    const handleDelete = async (badge) => {
        const usageCount = badgeUsageCounts[badge.id] || 0;
        const ok = await confirm({
            title: `Удалить бейдж «${badge.name}»?`,
            message: usageCount > 0
                ? `Он сейчас установлен на ${formatProductsCount(usageCount)}. При удалении стикер будет снят со всех карточек.`
                : 'Бейдж будет удалён из справочника.',
            confirmText: 'Удалить',
            cancelText: 'Отмена',
            variant: 'danger'
        });
        if (!ok) return;

        try {
            await deleteBadgeById(badge.id);
            if (editingBadge && editingBadge.id === badge.id) {
                resetForm();
            }
            onBadgeDeleted?.(badge.id);
            showToast({ message: `Бейдж «${badge.name}» удалён`, type: 'success' });
        } catch (error) {
            showToast({ message: error.message || 'Ошибка при удалении бейджа', type: 'error' });
        }
    };

    const isPresetSelected = BADGE_COLOR_PRESETS.some(
        (preset) => preset.hex.toLowerCase() === normalizeHexColor(color).toLowerCase()
    );

    const previewText = name.trim() || 'Пример бейджа';

    const modalContent = (
        <div className="modal-overlay badge-manager-overlay" onClick={onClose}>
            <div
                className="modal-content-badge-manager"
                role="dialog"
                aria-modal="true"
                aria-labelledby="badge-manager-title"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="modal-header">
                    <div className="header-icon-title">
                        <FiTag className="header-icon" />
                        <div>
                            <h2 id="badge-manager-title">Справочник бейджей</h2>
                            <p className="modal-subtitle">
                                Полупрозрачные стикеры для карточек товаров
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="close-btn"
                        onClick={onClose}
                        aria-label="Закрыть"
                    >
                        <FiX />
                    </button>
                </div>

                <div className="modal-body">
                    <form className="badge-form-card" onSubmit={handleSubmit}>
                        <div className="badge-form-top">
                            <div className="badge-name-field">
                                <label htmlFor="badge-name-input">
                                    {editingBadge ? `Редактирование «${editingBadge.name}»` : 'Новый бейдж'}
                                </label>
                                <input
                                    id="badge-name-input"
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    maxLength={40}
                                    placeholder="Например: Акция или Бесплатная доставка"
                                    className="badge-text-input"
                                    disabled={isSubmitting}
                                />
                            </div>

                            <div className="badge-preview-box" aria-label="Предпросмотр стикера">
                                <span className="preview-caption">На фото</span>
                                <span
                                    className="badge-preview-pill"
                                    style={{ backgroundColor: hexToBadgeRgba(color) }}
                                >
                                    {previewText}
                                </span>
                            </div>
                        </div>

                        {!editingBadge && availableSuggestions.length > 0 && (
                            <div className="badge-suggestions-row">
                                <span className="suggestions-label">Шаблоны:</span>
                                {availableSuggestions.map((suggestion) => (
                                    <button
                                        key={suggestion}
                                        type="button"
                                        className="suggestion-chip"
                                        onClick={() => handleApplySuggestion(suggestion)}
                                    >
                                        <FiPlus />
                                        <span>{suggestion}</span>
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className="badge-color-row">
                            <span className="color-label">Цвет:</span>
                            <div className="color-swatches">
                                {BADGE_COLOR_PRESETS.map((preset) => {
                                    const active = normalizeHexColor(color) === preset.hex.toLowerCase();
                                    return (
                                        <button
                                            key={preset.hex}
                                            type="button"
                                            className={`color-swatch-btn ${active ? 'active' : ''}`}
                                            style={{ backgroundColor: preset.hex }}
                                            onClick={() => setColor(preset.hex)}
                                            title={preset.name}
                                            aria-label={`Цвет: ${preset.name}`}
                                            aria-pressed={active}
                                        >
                                            {active && <FiCheck />}
                                        </button>
                                    );
                                })}

                                <label
                                    className={`custom-color-pill ${!isPresetSelected ? 'active' : ''}`}
                                    title="Выбрать произвольный оттенок"
                                >
                                    <input
                                        type="color"
                                        value={normalizeHexColor(color)}
                                        onChange={(e) => setColor(e.target.value)}
                                        aria-label="Свой цвет"
                                    />
                                    <span
                                        className="custom-color-dot"
                                        style={{ backgroundColor: normalizeHexColor(color) }}
                                    />
                                    <span>Свой</span>
                                </label>
                            </div>
                        </div>

                        <div className="badge-form-actions">
                            {editingBadge && (
                                <button
                                    type="button"
                                    className="btn-cancel-edit"
                                    onClick={resetForm}
                                    disabled={isSubmitting}
                                >
                                    Отмена
                                </button>
                            )}
                            <button
                                type="submit"
                                className="btn-save-badge"
                                disabled={isSubmitting || !name.trim()}
                            >
                                {editingBadge ? 'Сохранить изменения' : 'Создать бейдж'}
                            </button>
                        </div>
                    </form>

                    <div className="badge-list-section">
                        <div className="badge-list-header">
                            <span>Созданные бейджи ({badges.length})</span>
                            {badges.length > 1 && (
                                <span className="order-hint">Порядок задаёт отображение на карточке</span>
                            )}
                        </div>

                        {badges.length === 0 ? (
                            <div className="badge-empty-state">
                                Пока нет ни одного бейджа. Создайте первый выше — например «Акция» или «Бесплатная доставка».
                            </div>
                        ) : (
                            <ul className="badge-items-list">
                                {badges.map((badge, index) => {
                                    const usageCount = badgeUsageCounts[badge.id] || 0;
                                    const isEditingCurrent = editingBadge?.id === badge.id;

                                    return (
                                        <li
                                            key={badge.id}
                                            className={`badge-list-item ${isEditingCurrent ? 'is-editing' : ''}`}
                                        >
                                            <div className="badge-item-main">
                                                <span
                                                    className="badge-pill-sample"
                                                    style={{ backgroundColor: hexToBadgeRgba(badge.color) }}
                                                >
                                                    {badge.name}
                                                </span>
                                                <span className="badge-usage-count">
                                                    {formatProductsCount(usageCount)}
                                                </span>
                                            </div>

                                            <div className="badge-item-actions">
                                                <button
                                                    type="button"
                                                    className="btn-icon"
                                                    onClick={() => handleMove(index, -1)}
                                                    disabled={index === 0}
                                                    title="Поднять выше"
                                                    aria-label={`Поднять «${badge.name}»`}
                                                >
                                                    <FiArrowUp />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn-icon"
                                                    onClick={() => handleMove(index, 1)}
                                                    disabled={index === badges.length - 1}
                                                    title="Опустить ниже"
                                                    aria-label={`Опустить «${badge.name}»`}
                                                >
                                                    <FiArrowDown />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn-icon"
                                                    onClick={() => startEditing(badge)}
                                                    title="Редактировать"
                                                    aria-label={`Редактировать «${badge.name}»`}
                                                >
                                                    <FiEdit2 />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn-icon danger"
                                                    onClick={() => handleDelete(badge)}
                                                    title="Удалить"
                                                    aria-label={`Удалить «${badge.name}»`}
                                                >
                                                    <FiTrash2 />
                                                </button>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );

    return ReactDOM.createPortal(modalContent, document.body);
};

export default BadgeManagerModal;
