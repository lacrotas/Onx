import React, { useState, useEffect, useMemo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { FiSettings, FiTrash2, FiX, FiMove, FiEdit2, FiCheck, FiArrowDown, FiAlertTriangle, FiInfo, FiDownload } from 'react-icons/fi';
import { resolveColorSwatch, toHexInputValue } from '../../../../../utils/colorSwatch';
import { getFilterHealthIssues } from '../../utils/filterAdminHelpers';
import './FilterCard.scss';

const canonicalizeColorMap = (map) => {
    if (!map || typeof map !== 'object' || Array.isArray(map)) return '{}';
    const sortedEntries = Object.keys(map)
        .sort()
        .map((k) => [k, String(map[k] || '').trim().toLowerCase()]);
    return JSON.stringify(sortedEntries);
};

const compareRu = (a, b) => String(a || '').localeCompare(String(b || ''), 'ru', { sensitivity: 'base' });

const splitBatchValues = (raw) => String(raw || '')
    .split(/[\n,;]+/)
    .map((v) => v.trim())
    .filter(Boolean);

const FilterCard = ({
    filter,
    positionIndex,
    dragDisabled = false,
    compact = false,
    isMergedCheck = false,
    onDraftValuesChange,
    onDraftColorMapChange,
    saveFilterValues,
    openEditModal,
    handleDelete
}) => {
    const [inputValue, setInputValue] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [editingIndex, setEditingIndex] = useState(null);
    const [editingText, setEditingText] = useState('');
    const [pendingRenames, setPendingRenames] = useState({});

    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id: filter.id, disabled: dragDisabled });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition
    };

    const originalValues = useMemo(
        () => (Array.isArray(filter.attributeValues) ? filter.attributeValues : []),
        [filter.attributeValues]
    );
    const originalColorMap = useMemo(
        () => (filter.colorMap && typeof filter.colorMap === 'object' && !Array.isArray(filter.colorMap)
            ? filter.colorMap
            : {}),
        [filter.colorMap]
    );

    const [localValues, setLocalValues] = useState(originalValues);
    const [localColorMap, setLocalColorMap] = useState(originalColorMap);

    useEffect(() => {
        setLocalValues(Array.isArray(filter.attributeValues) ? filter.attributeValues : []);
        setPendingRenames({});
        setEditingIndex(null);
        setEditingText('');
    }, [filter.attributeValues]);

    useEffect(() => {
        setLocalColorMap(
            filter.colorMap && typeof filter.colorMap === 'object' && !Array.isArray(filter.colorMap)
                ? filter.colorMap
                : {}
        );
    }, [filter.colorMap]);

    const isTagBased = filter.buttonType === 'select' || filter.buttonType === 'color';
    const hasValuesChanges = isTagBased && (
        JSON.stringify(originalValues) !== JSON.stringify(localValues)
        || Object.keys(pendingRenames).length > 0
    );
    const hasColorMapChanges = filter.buttonType === 'color'
        && canonicalizeColorMap(originalColorMap) !== canonicalizeColorMap(localColorMap);
    const hasChanges = hasValuesChanges || hasColorMapChanges;

    useEffect(() => {
        if (!onDraftValuesChange || !isTagBased) return;
        onDraftValuesChange(filter.id, hasValuesChanges ? localValues : null);
    }, [onDraftValuesChange, isTagBased, hasValuesChanges, filter.id, localValues]);

    useEffect(() => {
        if (!onDraftColorMapChange || filter.buttonType !== 'color') return;
        onDraftColorMapChange(filter.id, hasColorMapChanges ? localColorMap : null);
    }, [onDraftColorMapChange, filter.buttonType, hasColorMapChanges, filter.id, localColorMap]);

    const stats = filter.stats || { itemsCount: 0, valueCounts: {}, numberRange: null };
    const valueCounts = useMemo(
        () => (filter.stats?.valueCounts || {}),
        [filter.stats]
    );

    const { issues, missingProductValues } = useMemo(
        () => getFilterHealthIssues(filter, localValues, localColorMap),
        [filter, localValues, localColorMap]
    );

    const handlePickColor = (valueName, hexColor) => {
        if (!valueName || !hexColor) return;
        setLocalColorMap((prev) => ({
            ...prev,
            [valueName]: String(hexColor).toLowerCase()
        }));
    };

    const handleSyncFromProducts = () => {
        if (missingProductValues.length === 0) return;
        setLocalValues((prev) => {
            const next = [...prev];
            missingProductValues.forEach((val) => {
                if (!next.includes(val)) {
                    next.push(val);
                }
            });
            return next;
        });
    };

    const getOriginalNameForValue = (currentVal) => {
        const entry = Object.entries(pendingRenames).find(([, mapped]) => mapped === currentVal);
        return entry ? entry[0] : currentVal;
    };

    const getValueCount = (currentVal) => {
        const origKey = getOriginalNameForValue(currentVal);
        return valueCounts[origKey] || 0;
    };

    const affectedRemoveCount = useMemo(() => {
        if (!hasChanges) return 0;
        const keptOriginalSet = new Set(
            localValues.map((val) => {
                const entry = Object.entries(pendingRenames).find(([, mapped]) => mapped === val);
                return entry ? entry[0] : val;
            })
        );
        return originalValues.reduce((sum, origVal) => {
            if (keptOriginalSet.has(origVal)) return sum;
            return sum + (valueCounts[origVal] || 0);
        }, 0);
    }, [hasChanges, localValues, originalValues, pendingRenames, valueCounts]);

    const addValuesBatch = (rawText) => {
        const parts = splitBatchValues(rawText);
        if (parts.length === 0) return;

        setLocalValues((prev) => {
            const next = [...prev];
            parts.forEach((val) => {
                if (!next.includes(val)) {
                    next.push(val);
                }
            });
            return next;
        });
        setInputValue('');
    };

    const handleAddKeyDown = (e) => {
        if (e.key === 'Enter' && inputValue.trim() !== '') {
            e.preventDefault();
            addValuesBatch(inputValue);
        }
    };

    const handleInputPaste = (e) => {
        const pasted = e.clipboardData?.getData('text');
        if (pasted && /[\n,;]/.test(pasted)) {
            e.preventDefault();
            addValuesBatch(pasted);
        }
    };

    const handleRemoveValue = (valueToRemove) => {
        setLocalValues((prev) => prev.filter((val) => val !== valueToRemove));
        setLocalColorMap((prev) => {
            if (!Object.prototype.hasOwnProperty.call(prev, valueToRemove)) return prev;
            const next = { ...prev };
            delete next[valueToRemove];
            return next;
        });
        setPendingRenames((prev) => {
            const next = { ...prev };
            Object.keys(next).forEach((origKey) => {
                if (next[origKey] === valueToRemove) {
                    delete next[origKey];
                }
            });
            return next;
        });
        if (editingIndex !== null) {
            setEditingIndex(null);
            setEditingText('');
        }
    };

    const startEditingValue = (index, val) => {
        setEditingIndex(index);
        setEditingText(val);
    };

    const cancelEditingValue = () => {
        setEditingIndex(null);
        setEditingText('');
    };

    const commitEditingValue = () => {
        if (editingIndex === null) return;
        const oldVal = localValues[editingIndex];
        const trimmed = editingText.trim();

        if (!trimmed || trimmed === oldVal) {
            cancelEditingValue();
            return;
        }

        if (localValues.some((v, idx) => idx !== editingIndex && v === trimmed)) {
            cancelEditingValue();
            return;
        }

        const nextValues = localValues.map((v, idx) => (idx === editingIndex ? trimmed : v));
        setLocalValues(nextValues);
        setLocalColorMap((prev) => {
            if (!Object.prototype.hasOwnProperty.call(prev, oldVal)) return prev;
            const next = { ...prev };
            if (!Object.prototype.hasOwnProperty.call(next, trimmed)) {
                next[trimmed] = next[oldVal];
            }
            delete next[oldVal];
            return next;
        });

        const origKey = getOriginalNameForValue(oldVal);
        setPendingRenames((prev) => {
            const next = { ...prev };
            if (origKey === trimmed) {
                delete next[origKey];
            } else if (originalValues.includes(origKey)) {
                next[origKey] = trimmed;
            }
            return next;
        });

        setEditingIndex(null);
        setEditingText('');
    };

    const handleSortValuesAlpha = () => {
        setLocalValues((prev) => [...prev].sort(compareRu));
    };

    const handleApply = async () => {
        setIsSaving(true);
        try {
            const keptOriginalSet = new Set(
                localValues.map((val) => getOriginalNameForValue(val))
            );
            const removedValues = originalValues.filter((v) => !keptOriginalSet.has(v));
            await saveFilterValues(filter, localValues, {
                valueRenames: pendingRenames,
                removedValues,
                colorMap: filter.buttonType === 'color' ? localColorMap : undefined
            });
        } catch (e) {
            // Ошибка уже показана тостом в saveFilterValues
        } finally {
            setIsSaving(false);
        }
    };

    const handleCancel = () => {
        setLocalValues(originalValues);
        setLocalColorMap(originalColorMap);
        setPendingRenames({});
        setInputValue('');
        cancelEditingValue();
    };

    const typeMap = {
        check: 'Переключатель',
        color: 'Цвет',
        select: 'Чекбоксы',
        number: 'Диапазон'
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`filter-card ${compact ? 'compact-row' : ''} ${hasChanges ? 'modified' : ''} ${isDragging ? 'is-dragging' : ''}`}
        >
            <div className="filter-header">
                <div className="filter-title-block">
                    <button
                        type="button"
                        className={`drag-handle-btn ${dragDisabled ? 'disabled' : ''}`}
                        {...(!dragDisabled ? attributes : {})}
                        {...(!dragDisabled ? listeners : {})}
                        disabled={dragDisabled}
                        title={dragDisabled ? 'Очистите поиск для изменения порядка' : 'Перетащить для изменения порядка'}
                        aria-label={`Перетащить фильтр ${filter.name}`}
                    >
                        <FiMove />
                    </button>
                    <div>
                        <div className="filter-name-row">
                            <span className="filter-order-badge">#{positionIndex}</span>
                            <div className="filter-name">{filter.name}</div>
                        </div>
                        {filter.addition && (
                            <div className="filter-addition">Ед.: {filter.addition}</div>
                        )}
                    </div>
                </div>
                <span className={`filter-type type-${filter.buttonType || 'default'}`}>
                    {typeMap[filter.buttonType] || filter.buttonType}
                </span>
            </div>

            {(issues.length > 0 || missingProductValues.length > 0 || isMergedCheck) && (
                <div className="health-badges-row">
                    {isMergedCheck && (
                        <span
                            className="health-badge merged"
                            title="Идущие подряд переключатели объединяются в одну карточку на сайте"
                        >
                            Объединяется в блок свитчей
                        </span>
                    )}
                    {issues.map((issue) => (
                        <span key={issue.code} className={`health-badge ${issue.severity}`}>
                            {issue.severity === 'warning' ? <FiAlertTriangle size={12} /> : <FiInfo size={12} />}
                            <span>{issue.text}</span>
                        </span>
                    ))}
                    {missingProductValues.length > 0 && (
                        <button
                            type="button"
                            className="btn-sync-values"
                            onClick={handleSyncFromProducts}
                            title={`Добавить значения из товаров: ${missingProductValues.join(', ')}`}
                        >
                            <FiDownload size={12} />
                            <span>Подтянуть из товаров (+{missingProductValues.length})</span>
                        </button>
                    )}
                </div>
            )}

            {filter.buttonType === 'check' && (
                <div className="non-tag-summary">
                    <div className="summary-pill">Переключатель (свитч «Да / Нет»)</div>
                    <div className="summary-stat">
                        Включено у <strong>{stats.itemsCount}</strong> товар(ов)
                    </div>
                </div>
            )}

            {filter.buttonType === 'number' && (
                <div className="non-tag-summary">
                    <div className="summary-pill">
                        Числовой диапазон{filter.addition ? ` (${filter.addition})` : ''}
                    </div>
                    <div className="summary-stat">
                        Заполнено у <strong>{stats.itemsCount}</strong> товар(ов)
                        {stats.numberRange && (
                            <span className="summary-range">
                                {' · '}от {stats.numberRange.min} до {stats.numberRange.max}
                                {filter.addition ? ` ${filter.addition}` : ''}
                            </span>
                        )}
                    </div>
                </div>
            )}

            {isTagBased && (
                <div className="values-list">
                    {localValues.map((val, index) => {
                        const swatch = filter.buttonType === 'color'
                            ? resolveColorSwatch(val, localColorMap)
                            : null;
                        const count = getValueCount(val);

                        if (editingIndex === index) {
                            return (
                                <div key={`${val}-${index}`} className="value-tag editing">
                                    <input
                                        type="text"
                                        className="tag-edit-input"
                                        value={editingText}
                                        autoFocus
                                        onChange={(e) => setEditingText(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                commitEditingValue();
                                            } else if (e.key === 'Escape') {
                                                e.preventDefault();
                                                cancelEditingValue();
                                            }
                                        }}
                                        onBlur={commitEditingValue}
                                    />
                                    <button
                                        type="button"
                                        className="tag-confirm-btn"
                                        onMouseDown={(e) => e.preventDefault()}
                                        onClick={commitEditingValue}
                                        aria-label="Применить переименование"
                                    >
                                        <FiCheck />
                                    </button>
                                </div>
                            );
                        }

                        return (
                            <div
                                key={`${val}-${index}`}
                                className="value-tag"
                                onDoubleClick={() => startEditingValue(index, val)}
                                title="Двойной клик — переименовать значение"
                            >
                                {filter.buttonType === 'color' && (
                                    <label
                                        className="color-dot-picker"
                                        title="Нажмите, чтобы выбрать оттенок"
                                        onDoubleClick={(e) => e.stopPropagation()}
                                    >
                                        <span
                                            className={`color-dot ${swatch?.needsBorder ? 'bordered' : ''} ${!swatch ? 'unknown' : ''}`}
                                            style={swatch ? { background: swatch.background } : undefined}
                                        />
                                        <input
                                            type="color"
                                            className="color-picker-native"
                                            value={toHexInputValue(swatch)}
                                            onChange={(e) => handlePickColor(val, e.target.value)}
                                            aria-label={`Выбрать оттенок для «${val}»`}
                                        />
                                    </label>
                                )}
                                <span className="tag-label">{val}</span>
                                {count > 0 && <span className="tag-count">{count}</span>}
                                <button
                                    type="button"
                                    className="rename-tag-btn"
                                    onClick={() => startEditingValue(index, val)}
                                    aria-label={`Переименовать значение ${val}`}
                                    title="Переименовать"
                                >
                                    <FiEdit2 />
                                </button>
                                <button
                                    type="button"
                                    className="remove"
                                    onClick={() => handleRemoveValue(val)}
                                    aria-label={`Удалить значение ${val}`}
                                    title="Удалить"
                                >
                                    <FiX />
                                </button>
                            </div>
                        );
                    })}

                    <input
                        type="text"
                        className="add-value-input"
                        placeholder="+ Значение или список (Enter)"
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={handleAddKeyDown}
                        onPaste={handleInputPaste}
                    />
                </div>
            )}

            {hasChanges && (
                <div className="local-actions">
                    <div className="unsaved-info">
                        <span className="unsaved-badge">Есть изменения</span>
                        {affectedRemoveCount > 0 && (
                            <span className="unsaved-warning">
                                Очистится у {affectedRemoveCount} товар(ов)
                            </span>
                        )}
                    </div>
                    <div className="action-btns">
                        <button
                            type="button"
                            className="btn-local-cancel"
                            onClick={handleCancel}
                            disabled={isSaving}
                        >
                            Отменить
                        </button>
                        <button
                            type="button"
                            className="btn-local-apply"
                            onClick={handleApply}
                            disabled={isSaving}
                        >
                            {isSaving ? 'Сохранение...' : 'Сохранить'}
                        </button>
                    </div>
                </div>
            )}

            <div className="card-footer">
                <span className="info-text">
                    {isTagBased
                        ? `${localValues.length} знач. · ${stats.itemsCount} товар(ов)`
                        : `Всего товаров: ${stats.itemsCount}`}
                </span>
                <div className="action-buttons-group">
                    {isTagBased && localValues.length > 1 && (
                        <button
                            type="button"
                            className="btn-action sort"
                            onClick={handleSortValuesAlpha}
                            title="Сортировать значения А–Я"
                            aria-label={`Сортировать значения фильтра ${filter.name} по алфавиту`}
                        >
                            <FiArrowDown />
                            <span>А–Я</span>
                        </button>
                    )}
                    <button
                        type="button"
                        className="btn-action edit"
                        onClick={() => openEditModal(filter)}
                        title="Настройки фильтра"
                        aria-label={`Настройки фильтра ${filter.name}`}
                    >
                        <FiSettings />
                    </button>
                    <button
                        type="button"
                        className="btn-action delete"
                        onClick={() => handleDelete(filter)}
                        title="Удалить фильтр"
                        aria-label={`Удалить фильтр ${filter.name}`}
                    >
                        <FiTrash2 />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default FilterCard;
