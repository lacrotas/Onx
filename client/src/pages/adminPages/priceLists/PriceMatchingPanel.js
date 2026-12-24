import React, { useState, useEffect, useCallback } from 'react';
import {
    FiLink,
    FiSearch,
    FiX,
    FiEyeOff,
    FiEye,
    FiZap,
    FiChevronLeft,
    FiChevronRight,
} from 'react-icons/fi';
import {
    fetchPriceListItems,
    autoMatchPriceList,
    linkPriceListItem,
    toggleIgnorePriceListItem,
    updatePriceListItemOverrides,
    searchSiteItemsForMatch,
} from '../../../http/priceListApi';
import { useAdminFeedback } from '../shared/context/AdminFeedbackContext';

const FILTER_TABS = [
    { id: 'all', label: 'Все' },
    { id: 'unmatched', label: 'Без пары' },
    { id: 'matched', label: 'Связаны' },
    { id: 'inStock', label: 'В наличии' },
    { id: 'outOfStock', label: 'Нет' },
    { id: 'missing', label: 'Исчезли' },
    { id: 'ignored', label: 'Игнор' },
];

function cycleOverrideState(current) {
    if (current === null || current === undefined) return true;
    if (current === true) return false;
    return null;
}

function getOverrideShortText(val, inheritedVal) {
    if (val === true) return 'ВКЛ';
    if (val === false) return 'ВЫКЛ';
    return inheritedVal ? 'авто' : 'выкл';
}

export default function PriceMatchingPanel({ priceList, onStatsUpdated }) {
    const { showToast } = useAdminFeedback();

    const [status, setStatus] = useState('all');
    const [sheet, setSheet] = useState('');
    const [searchInput, setSearchInput] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);

    const [rows, setRows] = useState([]);
    const [sheets, setSheets] = useState([]);
    const [stats, setStats] = useState(priceList?.stats || null);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(false);
    const [matchingBusy, setMatchingBusy] = useState(false);

    const [linkingRowId, setLinkingRowId] = useState(null);
    const [siteQuery, setSiteQuery] = useState('');
    const [siteCandidates, setSiteCandidates] = useState([]);
    const [searchingSite, setSearchingSite] = useState(false);

    const loadItems = useCallback(async () => {
        if (!priceList?.id) return;
        setLoading(true);
        try {
            const data = await fetchPriceListItems(priceList.id, {
                status,
                sheet,
                search,
                page,
                limit: 50,
            });
            setRows(data.rows || []);
            setSheets(data.sheets || []);
            setTotal(data.total || 0);
            setTotalPages(data.totalPages || 1);
            if (data.stats) {
                setStats(data.stats);
                onStatsUpdated?.(priceList.id, data.stats);
            }
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        } finally {
            setLoading(false);
        }
    }, [priceList?.id, status, sheet, search, page, showToast, onStatsUpdated]);

    useEffect(() => {
        setPage(1);
    }, [priceList?.id, status, sheet, search]);

    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchInput.trim()), 280);
        return () => clearTimeout(timer);
    }, [searchInput]);

    useEffect(() => {
        loadItems();
    }, [loadItems]);

    const openLinker = async (row) => {
        setLinkingRowId(row.id);
        setSiteQuery('');
        setSearchingSite(true);
        try {
            const suggestions = await searchSiteItemsForMatch('', row.id);
            setSiteCandidates(suggestions);
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        } finally {
            setSearchingSite(false);
        }
    };

    const runSiteSearch = async (q, rowId) => {
        setSiteQuery(q);
        setSearchingSite(true);
        try {
            const results = await searchSiteItemsForMatch(q, q.trim() ? null : rowId);
            setSiteCandidates(results);
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        } finally {
            setSearchingSite(false);
        }
    };

    const handleSelectLink = async (rowId, itemId) => {
        try {
            const updated = await linkPriceListItem(rowId, { itemId, recalculate: true });
            setRows((prev) => prev.map((r) => (r.id === rowId ? updated : r)));
            setLinkingRowId(null);
            showToast({
                message: itemId ? 'Товар привязан и пересчитан' : 'Привязка удалена',
                type: 'success',
            });
            loadItems();
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        }
    };

    const handleToggleIgnore = async (row) => {
        try {
            await toggleIgnorePriceListItem(row.id, !row.isIgnored);
            showToast({
                message: row.isIgnored ? 'Позиция возвращена из игнора' : 'Позиция скрыта',
                type: 'success',
            });
            loadItems();
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        }
    };

    const handleCycleOverride = async (row, field) => {
        const nextVal = cycleOverrideState(row[field]);
        try {
            const updated = await updatePriceListItemOverrides(row.id, {
                [field]: nextVal,
                recalculate: true,
            });
            setRows((prev) => prev.map((r) => (r.id === row.id ? updated : r)));
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        }
    };

    const handleAutoMatch = async () => {
        setMatchingBusy(true);
        try {
            const res = await autoMatchPriceList(priceList.id, { recalculate: true });
            showToast({
                message: res.matchedCount > 0
                    ? `Авто-связано: ${res.matchedCount}`
                    : 'Новых совпадений по артикулу нет',
                type: res.matchedCount > 0 ? 'success' : 'info',
            });
            loadItems();
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        } finally {
            setMatchingBusy(false);
        }
    };

    return (
        <section className="pl-matching-panel">
            <div className="pl-matching-header">
                <div>
                    <h2>{priceList.name}</h2>
                    <p>
                        {stats?.total ?? 0} поз. · {stats?.matched ?? 0} связано · {stats?.unmatched ?? 0} без пары · {stats?.ignored ?? 0} игнор
                    </p>
                </div>
                <button
                    type="button"
                    className="pl-btn-secondary"
                    onClick={handleAutoMatch}
                    disabled={matchingBusy}
                >
                    <FiZap />
                    <span>{matchingBusy ? 'Поиск...' : 'Авто-сопоставить'}</span>
                </button>
            </div>

            <div className="pl-matching-toolbar">
                <div className="pl-filter-tabs">
                    {FILTER_TABS.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            className={status === t.id ? 'active' : ''}
                            onClick={() => setStatus(t.id)}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                <div className="pl-toolbar-right">
                    {sheets.length > 1 && (
                        <select value={sheet} onChange={(e) => setSheet(e.target.value)}>
                            <option value="">Все листы</option>
                            {sheets.map((sh) => (
                                <option key={sh} value={sh}>{sh}</option>
                            ))}
                        </select>
                    )}
                    <div className="pl-search-box">
                        <FiSearch />
                        <input
                            type="text"
                            placeholder="Артикул или название..."
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                        />
                        {searchInput && (
                            <button type="button" onClick={() => setSearchInput('')} aria-label="Очистить">
                                <FiX />
                            </button>
                        )}
                    </div>
                </div>
            </div>

            <div className="pl-table-wrap">
                <table className="pl-table">
                    <thead>
                        <tr>
                            <th>Позиция прайса</th>
                            <th className="text-right">Опт</th>
                            <th className="text-right">РРЦ</th>
                            <th>Остаток</th>
                            <th>Товар на сайте</th>
                            <th>Авто</th>
                            <th />
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={7} className="pl-empty-cell">Загрузка позиций...</td></tr>
                        ) : rows.length === 0 ? (
                            <tr><td colSpan={7} className="pl-empty-cell">Позиции не найдены.</td></tr>
                        ) : rows.map((row) => {
                            const isLinking = linkingRowId === row.id;
                            const rrcState = row.autoRrcOverride;
                            const stockState = row.autoStockOverride;
                            return (
                                <tr key={row.id} className={row.isIgnored ? 'is-ignored' : (!row.isPresentInLastImport ? 'is-missing' : '')}>
                                    <td>
                                        <div className="pl-name-cell">{row.name}</div>
                                        <span className="pl-sub-meta">
                                            {row.rawSku ? <span className="pl-mono">{row.rawSku}</span> : 'без артикула'}
                                            {' · '}{row.sheetName}
                                        </span>
                                    </td>
                                    <td className="text-right pl-tabular pl-muted">{row.wholesalePrice ? `${row.wholesalePrice}` : '—'}</td>
                                    <td className="text-right pl-tabular"><strong>{row.rrcPrice ? `${row.rrcPrice}` : '—'}</strong></td>
                                    <td>
                                        {!row.isPresentInLastImport ? (
                                            <span className="pl-stock-dot is-missing">
                                                <i />
                                                <span>Исчез</span>
                                            </span>
                                        ) : row.inStock ? (
                                            <span className="pl-stock-dot is-in">
                                                <i />
                                                <span>{row.stockRaw || 'Есть'}</span>
                                            </span>
                                        ) : (
                                            <span className="pl-stock-dot is-out">
                                                <i />
                                                <span>Нет</span>
                                            </span>
                                        )}
                                    </td>
                                    <td className="pl-link-cell">
                                        {isLinking ? (
                                            <div className="pl-linker-popover">
                                                <div className="pl-linker-input">
                                                    <FiSearch />
                                                    <input
                                                        type="text"
                                                        autoFocus
                                                        placeholder="Поиск товара..."
                                                        value={siteQuery}
                                                        onChange={(e) => runSiteSearch(e.target.value, row.id)}
                                                    />
                                                    <button type="button" onClick={() => setLinkingRowId(null)}>
                                                        <FiX />
                                                    </button>
                                                </div>
                                                <div className="pl-linker-list">
                                                    {searchingSite ? (
                                                        <div className="pl-linker-empty">Поиск...</div>
                                                    ) : siteCandidates.length === 0 ? (
                                                        <div className="pl-linker-empty">Ничего не найдено</div>
                                                    ) : siteCandidates.map((cand) => (
                                                        <button
                                                            key={cand.id}
                                                            type="button"
                                                            className="pl-linker-option"
                                                            onClick={() => handleSelectLink(row.id, cand.id)}
                                                        >
                                                            <span className="pl-opt-name">{cand.name}</span>
                                                            <span className="pl-opt-meta">
                                                                {cand.barcode || 'без арт.'} · {cand.price || '—'} BYN
                                                            </span>
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        ) : row.item ? (
                                            <div className="pl-linked-item">
                                                <div>
                                                    <strong>{row.item.name}</strong>
                                                    <span className="pl-sub-meta">
                                                        {row.item.price || '—'} BYN · {row.item.isExist ? 'В наличии' : 'Нет'}
                                                    </span>
                                                </div>
                                                <div className="pl-linked-actions">
                                                    <button type="button" title="Сменить товар" onClick={() => openLinker(row)}>
                                                        <FiLink />
                                                    </button>
                                                    <button type="button" title="Отвязать" onClick={() => handleSelectLink(row.id, null)}>
                                                        <FiX />
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <button type="button" className="pl-btn-link" onClick={() => openLinker(row)}>
                                                <FiLink />
                                                <span>Привязать</span>
                                            </button>
                                        )}
                                    </td>
                                    <td>
                                        <div className="pl-override-pair">
                                            <button
                                                type="button"
                                                className={`pl-quiet-toggle ${rrcState === true ? 'is-force-on' : rrcState === false ? 'is-force-off' : ''}`}
                                                onClick={() => handleCycleOverride(row, 'autoRrcOverride')}
                                                title="Клик: по прайсу → всегда ВКЛ → всегда ВЫКЛ"
                                            >
                                                РРЦ: {getOverrideShortText(rrcState, priceList.autoRrcEnabled)}
                                            </button>
                                            <button
                                                type="button"
                                                className={`pl-quiet-toggle ${stockState === true ? 'is-force-on' : stockState === false ? 'is-force-off' : ''}`}
                                                onClick={() => handleCycleOverride(row, 'autoStockOverride')}
                                                title="Клик: по прайсу → всегда ВКЛ → всегда ВЫКЛ"
                                            >
                                                Ост: {getOverrideShortText(stockState, priceList.autoStockEnabled)}
                                            </button>
                                        </div>
                                    </td>
                                    <td className="text-right">
                                        <button
                                            type="button"
                                            className="pl-icon-btn"
                                            onClick={() => handleToggleIgnore(row)}
                                            title={row.isIgnored ? 'Вернуть из игнора' : 'Игнорировать позицию'}
                                        >
                                            {row.isIgnored ? <FiEye /> : <FiEyeOff />}
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {totalPages > 1 && (
                <div className="pl-pagination">
                    <span>Показано {rows.length} из {total}</span>
                    <div className="pl-page-btns">
                        <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                            <FiChevronLeft />
                        </button>
                        <span>Стр. {page} / {totalPages}</span>
                        <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                            <FiChevronRight />
                        </button>
                    </div>
                </div>
            )}
        </section>
    );
}
