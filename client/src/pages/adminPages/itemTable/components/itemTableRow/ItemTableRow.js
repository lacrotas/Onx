import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { FiEdit2, FiCopy, FiTrash2, FiSliders } from 'react-icons/fi';
import { hexToBadgeRgba, resolveItemBadges } from '../../../../../utils/badges';
import './ItemTableRow.scss';

const ItemTableRow = ({
    item,
    badgeMap,
    isSelected = false,
    onToggleSelect,
    getCategoryName,
    onInlineToggle,
    onInlineAutoSettingToggle,
    onInlinePriceCommit,
    onInlineSortOrderCommit,
    openEditModal,
    openDuplicateModal,
    handleDelete
}) => {
    const [priceDraft, setPriceDraft] = useState(item.price !== undefined && item.price !== null ? String(item.price) : '');
    const savedSortOrder = Number.isNaN(parseInt(item.sortOrder, 10)) ? 0 : parseInt(item.sortOrder, 10);
    const [sortOrderDraft, setSortOrderDraft] = useState(String(savedSortOrder));
    const [isAutoPopoverOpen, setIsAutoPopoverOpen] = useState(false);
    const [popoverCoords, setPopoverCoords] = useState(null);
    const triggerRef = useRef(null);
    const popoverRef = useRef(null);

    useEffect(() => {
        if (!isAutoPopoverOpen) return;

        const updatePosition = () => {
            if (!triggerRef.current) return;
            const rect = triggerRef.current.getBoundingClientRect();
            const popoverWidth = 248;
            const estimatedHeight = 166;
            const spaceBelow = window.innerHeight - rect.bottom;
            const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
            const left = Math.max(8, Math.min(rect.left, window.innerWidth - popoverWidth - 8));
            setPopoverCoords({
                top: openUp ? Math.max(8, rect.top - estimatedHeight - 6) : rect.bottom + 6,
                left,
            });
        };

        updatePosition();

        const handleOutside = (e) => {
            if (
                triggerRef.current && triggerRef.current.contains(e.target)
            ) {
                return;
            }
            if (popoverRef.current && popoverRef.current.contains(e.target)) {
                return;
            }
            setIsAutoPopoverOpen(false);
        };
        const handleKey = (e) => {
            if (e.key === 'Escape') setIsAutoPopoverOpen(false);
        };
        const handleScrollOrResize = () => updatePosition();

        document.addEventListener('mousedown', handleOutside);
        window.addEventListener('keydown', handleKey);
        window.addEventListener('scroll', handleScrollOrResize, true);
        window.addEventListener('resize', handleScrollOrResize);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            window.removeEventListener('keydown', handleKey);
            window.removeEventListener('scroll', handleScrollOrResize, true);
            window.removeEventListener('resize', handleScrollOrResize);
        };
    }, [isAutoPopoverOpen]);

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
            <td className="price-sync-col" onClick={(e) => e.stopPropagation()}>
                {!item.priceSummary?.linked ? (
                    <span className="price-sync-empty">—</span>
                ) : (() => {
                    const wholesale = Number(item.priceSummary.wholesalePrice);
                    const hasWholesale = Number.isFinite(wholesale) && wholesale > 0;
                    const wholesaleText = hasWholesale
                        ? `${Number.isInteger(wholesale) ? wholesale : wholesale.toFixed(2)} BYN`
                        : '—';
                    const stockText = item.priceSummary.inStock
                        ? (item.priceSummary.stockRaw || 'Есть')
                        : 'Нет';
                    const rrcOn = item.autoRrc !== false;
                    const stockOn = item.autoStock !== false;
                    const autoStatusText = rrcOn && stockOn
                        ? 'Авто: РРЦ, Ост'
                        : rrcOn
                            ? 'Авто: РРЦ'
                            : stockOn
                                ? 'Авто: Ост'
                                : 'Авто выкл.';

                    return (
                        <div className="price-sync-cell">
                            <div className="price-sync-primary">
                                <span className="price-sync-cost">{wholesaleText}</span>
                                <span className={`price-sync-stock ${item.priceSummary.inStock ? 'is-in' : 'is-out'}`}>
                                    <span className="stock-dot" aria-hidden="true" />
                                    <span>{stockText}</span>
                                </span>
                            </div>
                            <div className="price-sync-trigger-wrap">
                                <button
                                    ref={triggerRef}
                                    type="button"
                                    className={`price-sync-auto-trigger ${!rrcOn && !stockOn ? 'is-muted' : ''} ${isAutoPopoverOpen ? 'is-open' : ''}`}
                                    onClick={() => setIsAutoPopoverOpen((v) => !v)}
                                    aria-expanded={isAutoPopoverOpen}
                                >
                                    <FiSliders aria-hidden="true" />
                                    <span>{autoStatusText}</span>
                                </button>
                                {isAutoPopoverOpen && popoverCoords && ReactDOM.createPortal(
                                    <div
                                        ref={popoverRef}
                                        className="price-sync-popover"
                                        style={{ top: popoverCoords.top, left: popoverCoords.left }}
                                        onClick={(e) => e.stopPropagation()}
                                        role="dialog"
                                        aria-label={`Авто-регулирование: ${item.name}`}
                                    >
                                        <div className="popover-header">
                                            <div className="popover-title">Авто-регулирование</div>
                                            <div className="popover-summary">
                                                Опт: {wholesaleText} · Остаток: {stockText}
                                            </div>
                                        </div>
                                        <div className="popover-toggle-row">
                                            <div className="popover-toggle-copy">
                                                <strong>Авто-РРЦ</strong>
                                                <span>Обновлять цену из прайса</span>
                                            </div>
                                            <label className="toggle-switch">
                                                <input
                                                    type="checkbox"
                                                    checked={rrcOn}
                                                    onChange={() => onInlineAutoSettingToggle?.(item, 'autoRrc', !rrcOn)}
                                                    aria-label={`Авто-РРЦ для ${item.name}`}
                                                />
                                                <span className="slider" />
                                            </label>
                                        </div>
                                        <div className="popover-toggle-row">
                                            <div className="popover-toggle-copy">
                                                <strong>Авто-остаток</strong>
                                                <span>Обновлять наличие</span>
                                            </div>
                                            <label className="toggle-switch">
                                                <input
                                                    type="checkbox"
                                                    checked={stockOn}
                                                    onChange={() => onInlineAutoSettingToggle?.(item, 'autoStock', !stockOn)}
                                                    aria-label={`Авто-остаток для ${item.name}`}
                                                />
                                                <span className="slider" />
                                            </label>
                                        </div>
                                    </div>,
                                    document.body
                                )}
                            </div>
                        </div>
                    );
                })()}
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
