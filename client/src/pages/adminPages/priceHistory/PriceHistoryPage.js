import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    FiRotateCcw,
    FiRefreshCw,
    FiSearch,
    FiX,
    FiChevronLeft,
    FiChevronRight,
} from 'react-icons/fi';
import AdminPageHeader from '../shared/components/AdminPageHeader';
import { useAdminFeedback } from '../shared/context/AdminFeedbackContext';
import {
    fetchPriceLists,
    fetchPriceHistoryBatches,
    fetchPriceHistoryLogs,
    revertPriceBatch,
} from '../../../http/priceListApi';
import './PriceHistoryPage.scss';

const CHANGE_TYPE_META = {
    rrc_up: { label: 'РРЦ ↑', cls: 'tone-up' },
    rrc_down: { label: 'РРЦ ↓', cls: 'tone-down' },
    wholesale_up: { label: 'Опт ↑', cls: 'tone-up' },
    wholesale_down: { label: 'Опт ↓', cls: 'tone-down' },
    stock_in: { label: 'Появился', cls: 'tone-in' },
    stock_out: { label: 'Закончился', cls: 'tone-out' },
    item_added: { label: 'Новый', cls: 'tone-info' },
    item_removed: { label: 'Исчез', cls: 'tone-warn' },
    site_price_updated: { label: 'Сайт: цена', cls: 'tone-site' },
    site_stock_updated: { label: 'Сайт: наличие', cls: 'tone-site' },
    site_visibility_updated: { label: 'Сайт: показ', cls: 'tone-site' },
};

function splitDateTime(val) {
    if (!val) return { date: '—', time: '' };
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return { date: '—', time: '' };
    return {
        date: d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }),
        time: d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
    };
}

export default function PriceHistoryPage() {
    const { showToast, confirm } = useAdminFeedback();

    const [priceLists, setPriceLists] = useState([]);
    const [batches, setBatches] = useState([]);
    const [logsData, setLogsData] = useState({ rows: [], total: 0, page: 1, totalPages: 1 });

    // Filters
    const [priceListId, setPriceListId] = useState('');
    const [batchId, setBatchId] = useState('');
    const [changeType, setChangeType] = useState('all');
    const [onlySite, setOnlySite] = useState(false);
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [searchInput, setSearchInput] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);

    const [loadingBatches, setLoadingBatches] = useState(true);
    const [loadingLogs, setLoadingLogs] = useState(true);
    const [revertingId, setRevertingId] = useState(null);

    const selectedBatch = useMemo(
        () => (batchId ? batches.find((b) => String(b.id) === String(batchId)) || null : null),
        [batches, batchId]
    );

    const loadBatches = useCallback(async () => {
        setLoadingBatches(true);
        try {
            const [pl, b] = await Promise.all([
                fetchPriceLists(),
                fetchPriceHistoryBatches({ priceListId: priceListId || undefined, limit: 20 }),
            ]);
            setPriceLists(pl);
            setBatches(b);
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        } finally {
            setLoadingBatches(false);
        }
    }, [priceListId, showToast]);

    const loadLogs = useCallback(async () => {
        setLoadingLogs(true);
        try {
            const data = await fetchPriceHistoryLogs({
                priceListId: priceListId || undefined,
                batchId: batchId || undefined,
                changeType,
                onlySite,
                dateFrom: dateFrom || undefined,
                dateTo: dateTo || undefined,
                search: search || undefined,
                page,
                limit: 50,
            });
            setLogsData(data);
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        } finally {
            setLoadingLogs(false);
        }
    }, [priceListId, batchId, changeType, onlySite, dateFrom, dateTo, search, page, showToast]);

    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchInput.trim()), 280);
        return () => clearTimeout(timer);
    }, [searchInput]);

    useEffect(() => {
        setPage(1);
    }, [priceListId, batchId, changeType, onlySite, dateFrom, dateTo, search]);

    useEffect(() => {
        loadBatches();
    }, [loadBatches]);

    useEffect(() => {
        loadLogs();
    }, [loadLogs]);

    const handleRevert = async (batch) => {
        const dt = splitDateTime(batch.createdAt);
        const ok = await confirm({
            title: `Откатить загрузку #${batch.id}?`,
            message: `Цены, наличие и видимость товаров, изменённые загрузкой «${batch.priceList?.name || ''}» (${dt.date} ${dt.time}), вернутся к состоянию до этой загрузки.`,
            confirmText: 'Откатить',
            cancelText: 'Отмена',
            variant: 'danger',
        });
        if (!ok) return;

        setRevertingId(batch.id);
        try {
            const res = await revertPriceBatch(batch.id);
            showToast({
                message: `Откат выполнен: восстановлено товаров — ${res.revertedItemsCount ?? 0}`,
                type: 'success',
            });
            loadBatches();
            loadLogs();
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        } finally {
            setRevertingId(null);
        }
    };

    return (
        <div className="ph-page">
            <AdminPageHeader
                title="История прайсов"
                count={logsData.total}
                extraActions={
                    <button
                        type="button"
                        className="ph-btn-secondary"
                        onClick={() => {
                            loadBatches();
                            loadLogs();
                        }}
                    >
                        <FiRefreshCw />
                        <span>Обновить</span>
                    </button>
                }
            />

            {/* Compact horizontal strip of recent import batches */}
            {!loadingBatches && batches.length > 0 && (
                <div className="ph-batches-strip" role="listbox" aria-label="Последние загрузки">
                    {batches.map((b) => {
                        const dt = splitDateTime(b.createdAt);
                        const sum = b.summary || {};
                        const isSelected = String(batchId) === String(b.id);
                        return (
                            <button
                                key={b.id}
                                type="button"
                                className={`ph-batch-chip ${isSelected ? 'is-selected' : ''} ${b.status === 'reverted' ? 'is-reverted' : ''}`}
                                onClick={() => setBatchId(isSelected ? '' : String(b.id))}
                                role="option"
                                aria-selected={isSelected}
                            >
                                <div className="ph-chip-top">
                                    <strong>#{b.id} · {b.priceList?.name || 'Прайс'}</strong>
                                    {b.status === 'reverted' && <span className="ph-chip-rev">откачен</span>}
                                </div>
                                <div className="ph-chip-bottom">
                                    <span>{dt.date} {dt.time}</span>
                                    <span>·</span>
                                    <span>Сайт: {sum.siteItemsTouched ?? 0}</span>
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Main focused Cloudflare/Vanta audit log card */}
            <section className="ph-card">
                {selectedBatch && (
                    <div className="ph-selected-batch-bar">
                        <div className="ph-selected-info">
                            <strong>Загрузка #{selectedBatch.id} · {selectedBatch.priceList?.name || '—'}</strong>
                            <span>
                                {selectedBatch.fileName || (selectedBatch.sourceType === 'google_sheets' ? 'Google Sheets' : 'Файл')}
                                {' · '}РРЦ ↑{selectedBatch.summary?.rrcUp ?? 0}/↓{selectedBatch.summary?.rrcDown ?? 0}
                                {' · '}Остатки +{selectedBatch.summary?.stockIn ?? 0}/−{selectedBatch.summary?.stockOut ?? 0}
                                {' · '}Сайт: {selectedBatch.summary?.siteItemsTouched ?? 0}
                            </span>
                        </div>
                        <div className="ph-selected-actions">
                            {selectedBatch.status !== 'reverted' && (selectedBatch.summary?.siteItemsTouched ?? 0) > 0 && (
                                <button
                                    type="button"
                                    className="ph-btn-revert"
                                    onClick={() => handleRevert(selectedBatch)}
                                    disabled={revertingId === selectedBatch.id}
                                >
                                    <FiRotateCcw />
                                    <span>{revertingId === selectedBatch.id ? 'Откат...' : 'Откатить изменения сайта'}</span>
                                </button>
                            )}
                            <button
                                type="button"
                                className="ph-btn-clear"
                                onClick={() => setBatchId('')}
                            >
                                Показать все
                            </button>
                        </div>
                    </div>
                )}

                <div className="ph-filters">
                    <select value={priceListId} onChange={(e) => { setPriceListId(e.target.value); setBatchId(''); }}>
                        <option value="">Все поставщики</option>
                        {priceLists.map((pl) => (
                            <option key={pl.id} value={pl.id}>{pl.name}</option>
                        ))}
                    </select>

                    <select value={changeType} onChange={(e) => setChangeType(e.target.value)}>
                        <option value="all">Все события</option>
                        <option value="site_price_updated">Сайт: цена</option>
                        <option value="site_stock_updated">Сайт: наличие</option>
                        <option value="site_visibility_updated">Сайт: показ</option>
                        <option value="rrc_up">Прайс: РРЦ ↑</option>
                        <option value="rrc_down">Прайс: РРЦ ↓</option>
                        <option value="wholesale_up">Прайс: опт ↑</option>
                        <option value="wholesale_down">Прайс: опт ↓</option>
                        <option value="stock_in">Прайс: появился</option>
                        <option value="stock_out">Прайс: закончился</option>
                        <option value="item_added">Прайс: новый</option>
                        <option value="item_removed">Прайс: исчез</option>
                    </select>

                    <div className="ph-date-range">
                        <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="Дата от" />
                        <span>—</span>
                        <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="Дата до" />
                    </div>

                    <label className="ph-check">
                        <input
                            type="checkbox"
                            checked={onlySite}
                            onChange={(e) => setOnlySite(e.target.checked)}
                        />
                        <span>Только сайт</span>
                    </label>

                    <div className="ph-search">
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

                <div className="ph-table-wrap">
                    <table className="ph-table">
                        <thead>
                            <tr>
                                <th>Время</th>
                                <th>Товар</th>
                                <th>Событие</th>
                                <th>Изменение</th>
                                <th className="text-right">Загрузка</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loadingLogs ? (
                                <tr><td colSpan={5} className="ph-empty-cell">Загрузка журнала...</td></tr>
                            ) : (logsData.rows || []).length === 0 ? (
                                <tr><td colSpan={5} className="ph-empty-cell">Изменения не найдены.</td></tr>
                            ) : logsData.rows.map((log) => {
                                const meta = CHANGE_TYPE_META[log.changeType] || { label: log.changeType, cls: '' };
                                const dt = splitDateTime(log.createdAt);
                                return (
                                    <tr key={log.id} className={log.appliedToSite ? 'is-site-change' : ''}>
                                        <td className="ph-time-cell">
                                            <div className="ph-primary-line">{dt.date}</div>
                                            <div className="ph-secondary-line">{dt.time}</div>
                                        </td>
                                        <td>
                                            <div className="ph-primary-line">{log.productName}</div>
                                            <div className="ph-secondary-line">
                                                {log.sku ? <span className="ph-mono">{log.sku}</span> : 'без артикула'}
                                                {log.priceList?.name ? ` · ${log.priceList.name}` : ''}
                                            </div>
                                        </td>
                                        <td>
                                            <span className={`ph-badge ${meta.cls}`}>{meta.label}</span>
                                        </td>
                                        <td className="ph-tabular">
                                            <span className="ph-old">{log.oldValue ?? '—'}</span>
                                            <span className="ph-arrow-sep">→</span>
                                            <strong className="ph-new">{log.newValue ?? '—'}</strong>
                                        </td>
                                        <td className="text-right">
                                            <button
                                                type="button"
                                                className="ph-batch-link"
                                                onClick={() => setBatchId(String(log.batchId))}
                                            >
                                                #{log.batchId}
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {logsData.totalPages > 1 && (
                    <div className="ph-pagination">
                        <span>Показано {logsData.rows.length} из {logsData.total}</span>
                        <div className="ph-page-btns">
                            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                                <FiChevronLeft />
                            </button>
                            <span>Стр. {page} / {logsData.totalPages}</span>
                            <button type="button" disabled={page >= logsData.totalPages} onClick={() => setPage((p) => p + 1)}>
                                <FiChevronRight />
                            </button>
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
