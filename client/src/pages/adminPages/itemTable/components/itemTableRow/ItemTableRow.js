import React, { useState, useEffect } from 'react';
import { FiEdit2, FiCopy, FiTrash2 } from 'react-icons/fi';
import { hexToBadgeRgba, resolveItemBadges } from '../../../../../utils/badges';
import './ItemTableRow.scss';

const ItemTableRow = ({
    item,
    badgeMap,
    isSelected = false,
    onToggleSelect,
    getCategoryName,
    onInlineToggle,
    onInlinePriceCommit,
    onInlineSortOrderCommit,
    openEditModal,
    openDuplicateModal,
    handleDelete
}) => {
    const [priceDraft, setPriceDraft] = useState(item.price !== undefined && item.price !== null ? String(item.price) : '');
    const savedSortOrder = Number.isNaN(parseInt(item.sortOrder, 10)) ? 0 : parseInt(item.sortOrder, 10);
    const [sortOrderDraft, setSortOrderDraft] = useState(String(savedSortOrder));

    useEffect(() => {
        setPriceDraft(item.price !== undefined && item.price !== null ? String(item.price) : '');
    }, [item.price]);

    useEffect(() => {
        const nextSaved = Number.isNaN(parseInt(item.sortOrder, 10)) ? 0 : parseInt(item.sortOrder, 10);
        setSortOrderDraft(String(nextSaved));
    }, [item.sortOrder]);

    const commitPrice = () => {
        const trimmed = String(priceDraft).trim();
        const saved = item.price !== undefined && item.price !== null ? String(item.price).trim() : '';
        if (trimmed === saved) return;
        if (trimmed === '' || isNaN(Number(trimmed))) {
            setPriceDraft(saved);
            return;
        }
        onInlinePriceCommit?.(item, trimmed);
    };

    const handlePriceKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            const saved = item.price !== undefined && item.price !== null ? String(item.price) : '';
            setPriceDraft(saved);
            e.currentTarget.blur();
        }
    };

    const commitSortOrder = () => {
        const saved = Number.isNaN(parseInt(item.sortOrder, 10)) ? 0 : parseInt(item.sortOrder, 10);
        const trimmed = String(sortOrderDraft).trim();
        let parsed;
        if (trimmed === '') {
            parsed = 0;
        } else if (/^-?\d+$/.test(trimmed)) {
            parsed = parseInt(trimmed, 10);
        } else {
            setSortOrderDraft(String(saved));
            return;
        }
        if (parsed === saved) {
            setSortOrderDraft(String(saved));
            return;
        }
        onInlineSortOrderCommit?.(item, parsed);
    };

    const handleSortOrderKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            const saved = Number.isNaN(parseInt(item.sortOrder, 10)) ? 0 : parseInt(item.sortOrder, 10);
            setSortOrderDraft(String(saved));
            e.currentTarget.blur();
        }
    };

    const itemBadges = resolveItemBadges(item, badgeMap, { respectStock: false });
    const visibleBadges = itemBadges.slice(0, 2);
    const hiddenBadges = itemBadges.slice(2);

    return (
        <tr className={isSelected ? 'selected-row' : undefined}>
            <td className="checkbox-cell" onClick={(e) => e.stopPropagation()}>
                <input
                    type="checkbox"
                    className="row-checkbox"
                    checked={isSelected}
                    onChange={() => onToggleSelect && onToggleSelect(item.id)}
                    aria-label={`Выбрать ${item.name}`}
                />
            </td>
            <td className="category-cell">{getCategoryName(item.categoryId || item.kategoryId)}</td>
            <td>
                <div className="table-img-box">
                    {item.images && item.images.length > 0 ? (
                        <img
                            src={`${process.env.REACT_APP_API_URL}static/images/${item.images[0]}`}
                            alt={item.name || 'Товар'}
                        />
                    ) : (
                        <div className="no-img">Нет</div>
                    )}
                </div>
            </td>
            <td className="item-title-col">
                <div className="item-title-cell-inner">
                    <div className="item-title-info">
                        <div className="item-main-name" title={item.name}>{item.name}</div>
                        {item.barcode && (
                            <div className="item-barcode-line" title="Артикул товара">
                                Арт. {item.barcode}
                            </div>
                        )}
                    </div>
                    {visibleBadges.length > 0 && (
                        <div className="item-badges-inline">
                            {visibleBadges.map((badge) => (
                                <span
                                    key={badge.id}
                                    className="admin-item-badge-pill"
                                    style={{ backgroundColor: hexToBadgeRgba(badge.color) }}
                                    title={badge.name}
                                >
                                    {badge.name}
                                </span>
                            ))}
                            {hiddenBadges.length > 0 && (
                                <span
                                    className="admin-item-badge-more"
                                    title={hiddenBadges.map((b) => b.name).join(', ')}
                                >
                                    +{hiddenBadges.length}
                                </span>
                            )}
                        </div>
                    )}
                </div>
            </td>
            <td onClick={(e) => e.stopPropagation()}>
                <div className="price-input-wrapper">
                    <input
                        type="number"
                        step="any"
                        className="quick-price-input"
                        value={priceDraft}
                        onChange={(e) => setPriceDraft(e.target.value)}
                        onBlur={commitPrice}
                        onKeyDown={handlePriceKeyDown}
                        aria-label={`Цена ${item.name}`}
                    />
                    <span className="currency-label">BYN</span>
                </div>
            </td>
            <td onClick={(e) => e.stopPropagation()}>
                <div className="index-input-wrapper">
                    <input
                        type="number"
                        step="1"
                        className="quick-index-input"
                        value={sortOrderDraft}
                        onChange={(e) => setSortOrderDraft(e.target.value)}
                        onBlur={commitSortOrder}
                        onKeyDown={handleSortOrderKeyDown}
                        placeholder="0"
                        title="Чем меньше число, тем выше товар"
                        aria-label={`Индекс сортировки ${item.name}`}
                    />
                </div>
            </td>
            <td onClick={(e) => e.stopPropagation()}>
                <label className="toggle-switch" title={item.isExist ? 'В наличии' : 'Нет в наличии'}>
                    <input
                        type="checkbox"
                        checked={Boolean(item.isExist)}
                        onChange={() => onInlineToggle?.(item, 'isExist', !item.isExist)}
                        aria-label={`Наличие ${item.name}`}
                    />
                    <span className="slider" />
                </label>
            </td>
            <td onClick={(e) => e.stopPropagation()}>
                <label className="toggle-switch" title={item.isShowed ? 'Показывается на сайте' : 'Скрыт с сайта'}>
                    <input
                        type="checkbox"
                        checked={Boolean(item.isShowed)}
                        onChange={() => onInlineToggle?.(item, 'isShowed', !item.isShowed)}
                        aria-label={`Видимость ${item.name}`}
                    />
                    <span className="slider" />
                </label>
            </td>
            <td className="text-right" onClick={(e) => e.stopPropagation()}>
                <div className="action-buttons-group">
                    <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="btn-action edit"
                        title="Редактировать"
                        aria-label={`Редактировать ${item.name}`}
                    >
                        <FiEdit2 />
                    </button>
                    <button
                        type="button"
                        onClick={() => openDuplicateModal(item)}
                        className="btn-action copy"
                        title="Создать копию"
                        aria-label={`Копировать ${item.name}`}
                    >
                        <FiCopy />
                    </button>
                    <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="btn-action delete"
                        title="Удалить"
                        aria-label={`Удалить ${item.name}`}
                    >
                        <FiTrash2 />
                    </button>
                </div>
            </td>
        </tr>
    );
};

export default ItemTableRow;
