import React, { useState, useEffect, useMemo } from 'react';
import ReactDOM from 'react-dom';
import { FiX, FiTag, FiCheck, FiPlusCircle, FiMinusCircle, FiRefreshCw } from 'react-icons/fi';
import { hexToBadgeRgba, normalizeBadgeIds } from '../../../../../utils/badges';
import './ItemBulkBadgeModal.scss';

const ItemBulkBadgeModal = ({
    isOpen,
    onClose,
    selectedItems = [],
    badges = [],
    onApplyBadges,
    onOpenBadgeManager
}) => {
    const [mode, setMode] = useState('add'); // 'add' | 'remove' | 'replace'
    const [chosenBadgeIds, setChosenBadgeIds] = useState([]);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    useEffect(() => {
        if (isOpen) {
            setMode('add');
            setChosenBadgeIds([]);
        }
    }, [isOpen]);

    const selectedItemsBadgeCounts = useMemo(() => {
        const counts = {};
        for (const item of selectedItems) {
            const ids = normalizeBadgeIds(item.badgeIds);
            for (const id of ids) {
                counts[id] = (counts[id] || 0) + 1;
            }
        }
        return counts;
    }, [selectedItems]);

    if (!isOpen) return null;

    const toggleChosenBadge = (badgeId) => {
        const numId = Number(badgeId);
        setChosenBadgeIds((prev) => (
            prev.includes(numId)
                ? prev.filter((id) => id !== numId)
                : [...prev, numId]
        ));
    };

    const handleModeChange = (nextMode) => {
        setMode(nextMode);
        setChosenBadgeIds([]);
    };

    const buildUpdates = () => {
        const chosenSet = new Set(chosenBadgeIds);
        const updates = [];

        for (const item of selectedItems) {
            const currentIds = normalizeBadgeIds(item.badgeIds);
            let nextIds = currentIds;

            if (mode === 'add') {
                const currentSet = new Set(currentIds);
                const merged = [...currentIds];
                for (const id of chosenBadgeIds) {
                    if (!currentSet.has(id)) {
                        merged.push(id);
                    }
                }
                nextIds = merged;
            } else if (mode === 'remove') {
                nextIds = currentIds.filter((id) => !chosenSet.has(id));
            } else if (mode === 'replace') {
                nextIds = [...chosenBadgeIds];
            }

            const unchanged = nextIds.length === currentIds.length
                && nextIds.every((id, idx) => id === currentIds[idx]);

            if (!unchanged) {
                updates.push({ id: item.id, badgeIds: nextIds });
            }
        }

        return updates;
    };

    const handleApply = () => {
        const updates = buildUpdates();
        if (updates.length === 0) {
            onClose();
            return;
        }

        let summaryText = `Бейджи обновлены у ${updates.length} товаров`;
        if (mode === 'add') {
            summaryText = `Бейджи добавлены к ${updates.length} товарам`;
        } else if (mode === 'remove') {
            summaryText = `Бейджи сняты с ${updates.length} товаров`;
        } else if (mode === 'replace' && chosenBadgeIds.length === 0) {
            summaryText = `Бейджи очищены у ${updates.length} товаров`;
        }

        onApplyBadges?.(updates, summaryText);
        onClose();
    };

    const isApplyDisabled = (mode === 'add' || mode === 'remove') && chosenBadgeIds.length === 0;
    const applyLabel = mode === 'replace' && chosenBadgeIds.length === 0
        ? 'Очистить все бейджи'
        : 'Применить';

    const modalContent = (
        <div className="modal-overlay bulk-badge-overlay" onClick={onClose}>
            <div
                className="modal-content-bulk-badge"
                role="dialog"
                aria-modal="true"
                aria-labelledby="bulk-badge-title"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="modal-header">
                    <div className="header-icon-title">
                        <FiTag className="header-icon" />
                        <div>
                            <h2 id="bulk-badge-title">Массовое управление бейджами</h2>
                            <p className="modal-subtitle">
                                Выбрано товаров: <strong>{selectedItems.length} шт.</strong>
                            </p>
                        </div>
                    </div>
                    <button type="button" className="close-btn" onClick={onClose} aria-label="Закрыть">
                        <FiX />
                    </button>
                </div>

                <div className="modal-body">
                    <div className="form-group">
                        <label className="field-label">Действие:</label>
                        <div className="mode-tabs">
                            <button
                                type="button"
                                className={`mode-tab ${mode === 'add' ? 'active' : ''}`}
                                onClick={() => handleModeChange('add')}
                            >
                                <FiPlusCircle />
                                <span>Добавить</span>
                            </button>
                            <button
                                type="button"
                                className={`mode-tab ${mode === 'remove' ? 'active' : ''}`}
                                onClick={() => handleModeChange('remove')}
                            >
                                <FiMinusCircle />
                                <span>Убрать</span>
                            </button>
                            <button
                                type="button"
                                className={`mode-tab ${mode === 'replace' ? 'active' : ''}`}
                                onClick={() => handleModeChange('replace')}
                            >
                                <FiRefreshCw />
                                <span>Заменить / Очистить</span>
                            </button>
                        </div>
                    </div>

                    {badges.length === 0 ? (
                        <div className="bulk-badge-empty">
                            <p>В справочнике пока нет бейджей.</p>
                            {onOpenBadgeManager && (
                                <button
                                    type="button"
                                    className="btn-open-manager"
                                    onClick={() => {
                                        onClose();
                                        onOpenBadgeManager();
                                    }}
                                >
                                    <FiTag />
                                    <span>Создать бейджи</span>
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="form-group">
                            <div className="field-header-row">
                                <label className="field-label">
                                    {mode === 'add' && 'Выберите бейджи, которые нужно добавить к выбранным товарам:'}
                                    {mode === 'remove' && 'Выберите бейджи, которые нужно снять с выбранных товаров:'}
                                    {mode === 'replace' && 'Выберите новый набор бейджей (или оставьте пустым для очистки):'}
                                </label>
                                {onOpenBadgeManager && (
                                    <button
                                        type="button"
                                        className="btn-link-manage"
                                        onClick={onOpenBadgeManager}
                                    >
                                        Справочник
                                    </button>
                                )}
                            </div>

                            <div className="bulk-badges-grid">
                                {badges.map((badge) => {
                                    const isSelected = chosenBadgeIds.includes(Number(badge.id));
                                    const attachedCount = selectedItemsBadgeCounts[badge.id] || 0;

                                    return (
                                        <button
                                            key={badge.id}
                                            type="button"
                                            className={`bulk-badge-chip ${isSelected ? 'selected' : ''}`}
                                            aria-pressed={isSelected}
                                            onClick={() => toggleChosenBadge(badge.id)}
                                            style={isSelected ? {
                                                backgroundColor: hexToBadgeRgba(badge.color),
                                                borderColor: 'transparent',
                                                color: '#ffffff'
                                            } : undefined}
                                        >
                                            <span
                                                className="chip-dot"
                                                style={{ backgroundColor: isSelected ? '#ffffff' : badge.color }}
                                            />
                                            <span className="chip-label">{badge.name}</span>
                                            {mode === 'remove' && attachedCount > 0 && (
                                                <span className="chip-count">({attachedCount})</span>
                                            )}
                                            {isSelected && <FiCheck className="chip-check" />}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                <div className="modal-footer">
                    <button type="button" className="btn-cancel" onClick={onClose}>
                        Отмена
                    </button>
                    <button
                        type="button"
                        className={`btn-apply ${mode === 'replace' && chosenBadgeIds.length === 0 ? 'is-danger' : ''}`}
                        onClick={handleApply}
                        disabled={badges.length === 0 || isApplyDisabled}
                    >
                        <FiCheck />
                        <span>{applyLabel}</span>
                    </button>
                </div>
            </div>
        </div>
    );

    return ReactDOM.createPortal(modalContent, document.body);
};

export default ItemBulkBadgeModal;
