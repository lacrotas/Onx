import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    FiUploadCloud,
    FiSettings,
    FiTrash2,
    FiLink,
    FiRefreshCw,
    FiFileText,
    FiMoreHorizontal,
} from 'react-icons/fi';
import AdminPageHeader from '../shared/components/AdminPageHeader';
import { useAdminFeedback } from '../shared/context/AdminFeedbackContext';
import {
    fetchPriceLists,
    updatePriceList,
    deletePriceList,
} from '../../../http/priceListApi';
import PriceUploadWizardModal from './PriceUploadWizardModal';
import PriceMatchingPanel from './PriceMatchingPanel';
import './PriceListManager.scss';

function formatDateTime(val) {
    if (!val) return 'Не загружался';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

export default function PriceListManager() {
    const { showToast, confirm } = useAdminFeedback();

    const [lists, setLists] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedId, setSelectedId] = useState(null);
    const [openMenuId, setOpenMenuId] = useState(null);
    const [wizardState, setWizardState] = useState({ open: false, mode: 'create', priceList: null });
    const menuRef = useRef(null);

    const loadLists = useCallback(async () => {
        setLoading(true);
        try {
            const data = await fetchPriceLists();
            setLists(data);
            setSelectedId((prev) => {
                if (prev && data.some((d) => d.id === prev)) return prev;
                return data[0]?.id || null;
            });
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadLists();
    }, [loadLists]);

    useEffect(() => {
        if (openMenuId === null) return;
        const onDown = (e) => {
            if (menuRef.current && menuRef.current.contains(e.target)) return;
            setOpenMenuId(null);
        };
        const onKey = (e) => {
            if (e.key === 'Escape') setOpenMenuId(null);
        };
        document.addEventListener('mousedown', onDown);
        window.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            window.removeEventListener('keydown', onKey);
        };
    }, [openMenuId]);

    const handleQuickToggle = async (list, field) => {
        setOpenMenuId(null);
        try {
            const updated = await updatePriceList(list.id, {
                [field]: !list[field],
                recalculate: true,
            });
            setLists((prev) => prev.map((l) => (l.id === list.id ? updated : l)));
            showToast({
                message: `«${field === 'autoStockEnabled' ? 'Авто-остаток' : 'Авто-РРЦ'}» ${updated[field] ? 'включено' : 'выключено'} для «${list.name}»`,
                type: 'success',
            });
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        }
    };

    const handleDelete = async (list) => {
        setOpenMenuId(null);
        const ok = await confirm({
            title: `Удалить прайс-лист «${list.name}»?`,
            message: 'Будут удалены профиль поставщика, все его позиции и история загрузок. Сами товары на сайте останутся нетронутыми.',
            confirmText: 'Удалить',
            cancelText: 'Отмена',
            variant: 'danger',
        });
        if (!ok) return;

        try {
            await deletePriceList(list.id);
            setLists((prev) => prev.filter((l) => l.id !== list.id));
            setSelectedId((prev) => (prev === list.id ? null : prev));
            showToast({ message: `Прайс-лист «${list.name}» удалён`, type: 'success' });
        } catch (err) {
            showToast({ message: err.message, type: 'error' });
        }
    };

    const handleStatsUpdated = useCallback((id, stats) => {
        setLists((prev) => prev.map((l) => (l.id === id ? { ...l, stats } : l)));
    }, []);

    const selectedList = lists.find((l) => l.id === selectedId) || null;

    return (
        <div className="pl-page">
            <AdminPageHeader
                title="Прайс-листы"
                count={lists.length}
                onAdd={() => setWizardState({ open: true, mode: 'create', priceList: null })}
                addButtonText="Добавить прайс"
                extraActions={
                    <button
                        type="button"
                        className="pl-btn-secondary"
                        onClick={loadLists}
                        disabled={loading}
                    >
                        <FiRefreshCw />
                        <span>Обновить</span>
                    </button>
                }
            />

            {loading ? (
                <div className="pl-state-card">Загрузка поставщиков...</div>
            ) : lists.length === 0 ? (
                <div className="pl-state-card pl-empty-hero">
                    <FiFileText className="pl-hero-icon" />
                    <h3>Прайс-листы ещё не добавлены</h3>
                    <p>
                        Загрузите Excel/CSV (ALPIN, OPTUS.BY, БизнесПрайд) или укажите ссылку Google Sheets.
                        Система запомнит колонки, сопоставит товары и автоматизирует остатки и РРЦ.
                    </p>
                    <button
                        type="button"
                        className="pl-btn-primary"
                        onClick={() => setWizardState({ open: true, mode: 'create', priceList: null })}
                    >
                        <FiUploadCloud />
                        <span>Загрузить первый прайс</span>
                    </button>
                </div>
            ) : (
                <>
                    <div className="pl-cards-grid">
                        {lists.map((list) => {
                            const isSelected = list.id === selectedId;
                            const isMenuOpen = openMenuId === list.id;
                            const stats = list.stats || {};
                            return (
                                <article
                                    key={list.id}
                                    className={`pl-supplier-card ${isSelected ? 'selected' : ''}`}
                                    onClick={() => setSelectedId(list.id)}
                                >
                                    <div className="pl-card-top">
                                        <div className="pl-card-title-row">
                                            <h3>{list.name}</h3>
                                            <span className="pl-source-tag">
                                                {list.sourceType === 'google_sheets' ? <FiLink /> : <FiFileText />}
                                                <span>{list.sourceType === 'google_sheets' ? 'Google Sheets' : 'Файл'}</span>
                                            </span>
                                        </div>
                                        <div
                                            className="pl-menu-anchor"
                                            ref={isMenuOpen ? menuRef : null}
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <button
                                                type="button"
                                                className="pl-icon-btn"
                                                aria-label="Действия с прайсом"
                                                aria-expanded={isMenuOpen}
                                                onClick={() => setOpenMenuId(isMenuOpen ? null : list.id)}
                                            >
                                                <FiMoreHorizontal />
                                            </button>
                                            {isMenuOpen && (
                                                <div className="pl-dropdown-menu" role="menu">
                                                    <button
                                                        type="button"
                                                        role="menuitem"
                                                        onClick={() => {
                                                            setOpenMenuId(null);
                                                            setWizardState({ open: true, mode: 'settings', priceList: list });
                                                        }}
                                                    >
                                                        <FiSettings />
                                                        <span>Настройки</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        role="menuitem"
                                                        onClick={() => handleQuickToggle(list, 'autoStockEnabled')}
                                                    >
                                                        <span className={`pl-menu-dot ${list.autoStockEnabled ? 'is-on' : ''}`} />
                                                        <span>Авто-остаток: {list.autoStockEnabled ? 'Вкл' : 'Выкл'}</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        role="menuitem"
                                                        onClick={() => handleQuickToggle(list, 'autoRrcEnabled')}
                                                    >
                                                        <span className={`pl-menu-dot ${list.autoRrcEnabled ? 'is-on' : ''}`} />
                                                        <span>Авто-РРЦ: {list.autoRrcEnabled ? 'Вкл' : 'Выкл'}</span>
                                                    </button>
                                                    <div className="pl-menu-divider" />
                                                    <button
                                                        type="button"
                                                        role="menuitem"
                                                        className="is-danger"
                                                        onClick={() => handleDelete(list)}
                                                    >
                                                        <FiTrash2 />
                                                        <span>Удалить</span>
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <div className="pl-card-meta">
                                        <span>{stats.total ?? 0} поз.</span>
                                        <span className="pl-dot-sep">·</span>
                                        <span>{stats.matched ?? 0} связано</span>
                                        <span className="pl-dot-sep">·</span>
                                        <span>{stats.unmatched ?? 0} без пары</span>
                                        <span className="pl-dot-sep">·</span>
                                        <span>В наличии: {stats.inStock ?? 0}</span>
                                    </div>

                                    <div className="pl-card-footer" onClick={(e) => e.stopPropagation()}>
                                        <span className="pl-card-date">{formatDateTime(list.lastImportedAt)}</span>
                                        <button
                                            type="button"
                                            className="pl-btn-primary-sm"
                                            onClick={() => setWizardState({ open: true, mode: 'import', priceList: list })}
                                        >
                                            <FiUploadCloud />
                                            <span>Обновить прайс</span>
                                        </button>
                                    </div>
                                </article>
                            );
                        })}
                    </div>

                    {selectedList && (
                        <PriceMatchingPanel
                            key={selectedList.id}
                            priceList={selectedList}
                            onStatsUpdated={handleStatsUpdated}
                        />
                    )}
                </>
            )}

            {wizardState.open && (
                <PriceUploadWizardModal
                    isOpen={wizardState.open}
                    mode={wizardState.mode}
                    initialPriceList={wizardState.priceList}
                    onClose={() => setWizardState({ open: false, mode: 'create', priceList: null })}
                    onCompleted={(res) => {
                        if (res.type === 'import') {
                            showToast({
                                message: `Прайс применён! Обновлено товаров на сайте: ${res.summary?.siteItemsTouched ?? 0}`,
                                type: 'success',
                                duration: 4000,
                            });
                            if (res.priceList?.id) {
                                setSelectedId(res.priceList.id);
                            }
                        } else {
                            showToast({ message: 'Настройки сохранены', type: 'success' });
                        }
                        loadLists();
                    }}
                />
            )}
        </div>
    );
}
