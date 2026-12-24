import React, { useState, useRef, useMemo } from 'react';
import {
    FiUploadCloud,
    FiLink,
    FiCheck,
    FiChevronRight,
    FiChevronLeft,
    FiChevronDown,
    FiAlertCircle,
    FiRefreshCw,
} from 'react-icons/fi';
import { AdminModal } from '../shared/components/AdminModal';
import {
    createPriceList,
    updatePriceList,
    inspectPriceSource,
    previewPriceImport,
    applyPriceImport,
} from '../../../http/priceListApi';
import './PriceUploadWizardModal.scss';

const COLUMN_ROLES = [
    { key: 'sku', label: 'Артикул / Штрихкод' },
    { key: 'name', label: 'Наименование' },
    { key: 'wholesale', label: 'Опт (закупка)' },
    { key: 'rrc', label: 'РРЦ / МРЦ' },
    { key: 'stock', label: 'Остаток' },
];

const CHANGE_LABELS = {
    rrc_up: { label: 'РРЦ ↑', cls: 'tone-up' },
    rrc_down: { label: 'РРЦ ↓', cls: 'tone-down' },
    wholesale_up: { label: 'Опт ↑', cls: 'tone-up' },
    wholesale_down: { label: 'Опт ↓', cls: 'tone-down' },
    stock_in: { label: 'Появился', cls: 'tone-in' },
    stock_out: { label: 'Закончился', cls: 'tone-out' },
    item_added: { label: 'Новый', cls: 'tone-info' },
    item_removed: { label: 'Исчез', cls: 'tone-warn' },
};

function buildInitialSheetConfigs(sheets) {
    return (sheets || []).map((s) => {
        const saved = s.savedConfig;
        if (saved) {
            return {
                sheetName: s.sheetName,
                enabled: Boolean(saved.enabled),
                headerRow: saved.headerRow || s.suggestedHeaderRow || 1,
                columns: {
                    sku: saved.columns?.sku ?? s.suggestedColumns?.sku ?? null,
                    name: saved.columns?.name ?? s.suggestedColumns?.name ?? null,
                    wholesale: saved.columns?.wholesale ?? s.suggestedColumns?.wholesale ?? null,
                    rrc: saved.columns?.rrc ?? s.suggestedColumns?.rrc ?? null,
                    stock: saved.columns?.stock ?? s.suggestedColumns?.stock ?? null,
                },
            };
        }
        return {
            sheetName: s.sheetName,
            enabled: Boolean(s.suggestedEnabled),
            headerRow: s.suggestedHeaderRow || 1,
            columns: {
                sku: s.suggestedColumns?.sku ?? null,
                name: s.suggestedColumns?.name ?? null,
                wholesale: s.suggestedColumns?.wholesale ?? null,
                rrc: s.suggestedColumns?.rrc ?? null,
                stock: s.suggestedColumns?.stock ?? null,
            },
        };
    });
}

export default function PriceUploadWizardModal({
    isOpen,
    onClose,
    initialPriceList = null,
    mode = 'import',
    onCompleted,
}) {
    const isSettingsOnly = mode === 'settings' && Boolean(initialPriceList);

    const [step, setStep] = useState(1);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [settingsExpanded, setSettingsExpanded] = useState(isSettingsOnly);

    // Step 1 state
    const [name, setName] = useState(initialPriceList?.name || '');
    const [sourceType, setSourceType] = useState(
        initialPriceList?.sourceType === 'google_sheets' ? 'google_sheets' : 'file'
    );
    const [googleUrl, setGoogleUrl] = useState(initialPriceList?.googleUrl || '');
    const [file, setFile] = useState(null);
    const [dragOver, setDragOver] = useState(false);
    const [priority, setPriority] = useState(
        initialPriceList?.priority !== undefined ? String(initialPriceList.priority) : '100'
    );
    const [autoStockEnabled, setAutoStockEnabled] = useState(
        initialPriceList ? Boolean(initialPriceList.autoStockEnabled) : true
    );
    const [autoHideWhenOutOfStock, setAutoHideWhenOutOfStock] = useState(
        initialPriceList ? Boolean(initialPriceList.autoHideWhenOutOfStock) : false
    );
    const [autoRrcEnabled, setAutoRrcEnabled] = useState(
        initialPriceList ? Boolean(initialPriceList.autoRrcEnabled) : true
    );
    const [recalculateOnSettingsSave, setRecalculateOnSettingsSave] = useState(true);

    // Step 2 state
    const [inspectedSheets, setInspectedSheets] = useState([]);
    const [sheetConfigs, setSheetConfigs] = useState([]);
    const [activeSheetName, setActiveSheetName] = useState('');
    const [priceListId, setPriceListId] = useState(initialPriceList?.id || null);

    // Step 3 state
    const [autoMatchBySku, setAutoMatchBySku] = useState(true);
    const [previewData, setPreviewData] = useState(null);
    const [previewTab, setPreviewTab] = useState('site');
    const [priceFilter, setPriceFilter] = useState('all');

    const fileInputRef = useRef(null);

    const activeSheetMeta = useMemo(
        () => inspectedSheets.find((s) => s.sheetName === activeSheetName) || inspectedSheets[0] || null,
        [inspectedSheets, activeSheetName]
    );

    const activeSheetConfig = useMemo(() => {
        if (!activeSheetMeta) return null;
        return sheetConfigs.find((c) => c.sheetName === activeSheetMeta.sheetName) || null;
    }, [sheetConfigs, activeSheetMeta]);

    const filteredPriceChanges = useMemo(() => {
        const list = previewData?.priceChanges || [];
        if (priceFilter === 'all') return list;
        return list.filter((c) => c.changeType === priceFilter);
    }, [previewData, priceFilter]);

    const handleFilePicked = (picked) => {
        if (!picked) return;
        const ok = /\.(xlsx|xls|csv)$/i.test(picked.name);
        if (!ok) {
            setError('Поддерживаются только файлы .xlsx, .xls или .csv');
            return;
        }
        setError('');
        setFile(picked);
        if (!name.trim()) {
            setName(picked.name.replace(/\.(xlsx|xls|csv)$/i, ''));
        }
    };

    const handleSaveSettingsOnly = async () => {
        setError('');
        if (!name.trim()) {
            setError('Введите название прайс-листа.');
            return;
        }
        setBusy(true);
        try {
            const updated = await updatePriceList(initialPriceList.id, {
                name: name.trim(),
                sourceType,
                googleUrl: googleUrl.trim(),
                priority: parseInt(priority, 10) || 100,
                autoStockEnabled,
                autoHideWhenOutOfStock,
                autoRrcEnabled,
                recalculate: recalculateOnSettingsSave,
            });
            onCompleted?.({ type: 'settings', priceList: updated });
            onClose();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleProceedToStep2 = async () => {
        setError('');
        if (!name.trim()) {
            setError('Введите название поставщика / прайс-листа.');
            return;
        }
        if (sourceType === 'file' && !file) {
            setError('Выберите файл прайс-листа (.xlsx, .xls или .csv).');
            return;
        }
        if (sourceType === 'google_sheets' && !googleUrl.trim()) {
            setError('Вставьте ссылку на таблицу Google Sheets / Google Drive.');
            return;
        }

        setBusy(true);
        try {
            let currentId = priceListId;
            if (!currentId) {
                const created = await createPriceList({
                    name: name.trim(),
                    sourceType,
                    googleUrl: sourceType === 'google_sheets' ? googleUrl.trim() : null,
                    priority: parseInt(priority, 10) || 100,
                    autoStockEnabled,
                    autoHideWhenOutOfStock,
                    autoRrcEnabled,
                });
                currentId = created.id;
                setPriceListId(currentId);
            } else {
                await updatePriceList(currentId, {
                    name: name.trim(),
                    sourceType,
                    googleUrl: sourceType === 'google_sheets' ? googleUrl.trim() : (initialPriceList?.googleUrl || null),
                    priority: parseInt(priority, 10) || 100,
                    autoStockEnabled,
                    autoHideWhenOutOfStock,
                    autoRrcEnabled,
                });
            }

            const inspected = await inspectPriceSource({
                file: sourceType === 'file' ? file : null,
                googleUrl: sourceType === 'google_sheets' ? googleUrl.trim() : null,
                priceListId: currentId,
            });

            if (!inspected.sheets || inspected.sheets.length === 0) {
                throw new Error('В прайс-листе не найдено ни одного листа с данными.');
            }

            const initialConfigs = buildInitialSheetConfigs(inspected.sheets);
            setInspectedSheets(inspected.sheets);
            setSheetConfigs(initialConfigs);
            const firstEnabled = initialConfigs.find((c) => c.enabled) || initialConfigs[0];
            setActiveSheetName(firstEnabled ? firstEnabled.sheetName : inspected.sheets[0].sheetName);
            setStep(2);
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const updateSheetConfig = (sheetName, updater) => {
        setSheetConfigs((prev) =>
            prev.map((cfg) => (cfg.sheetName === sheetName ? updater(cfg) : cfg))
        );
    };

    const handleAssignColumnRole = (sheetName, colIdx, nextRole) => {
        updateSheetConfig(sheetName, (cfg) => {
            const cols = { ...cfg.columns };
            Object.keys(cols).forEach((k) => {
                if (cols[k] === colIdx) cols[k] = null;
            });
            if (nextRole) {
                cols[nextRole] = colIdx;
            }
            return { ...cfg, columns: cols };
        });
    };

    const getColumnRole = (columns, colIdx) => {
        if (!columns) return '';
        const found = Object.entries(columns).find(([, idx]) => idx === colIdx);
        return found ? found[0] : '';
    };

    const handleProceedToStep3 = async (overrideAutoMatch = autoMatchBySku) => {
        setError('');
        const enabledSheets = sheetConfigs.filter((c) => c.enabled);
        if (enabledSheets.length === 0) {
            setError('Включите хотя бы один активный лист.');
            return;
        }
        for (const s of enabledSheets) {
            const hasKey = s.columns.sku !== null || s.columns.name !== null;
            if (!hasKey) {
                setError(`На листе «${s.sheetName}» укажите колонку «Артикул» или «Наименование».`);
                return;
            }
        }

        setBusy(true);
        try {
            const preview = await previewPriceImport(priceListId, {
                file: sourceType === 'file' ? file : null,
                googleUrl: sourceType === 'google_sheets' ? googleUrl.trim() : null,
                sheetConfigs,
                autoMatchBySku: overrideAutoMatch,
            });
            setPreviewData(preview);
            if ((preview.totalSiteUpdates || 0) > 0) setPreviewTab('site');
            else if ((preview.totalPriceChanges || 0) > 0) setPreviewTab('price');
            else setPreviewTab('matches');
            setStep(3);
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleApplyImport = async () => {
        setError('');
        setBusy(true);
        try {
            const result = await applyPriceImport(priceListId, {
                file: sourceType === 'file' ? file : null,
                googleUrl: sourceType === 'google_sheets' ? googleUrl.trim() : null,
                sheetConfigs,
                autoMatchBySku,
                extra: {
                    autoStockEnabled,
                    autoHideWhenOutOfStock,
                    autoRrcEnabled,
                    priority: parseInt(priority, 10) || 100,
                },
            });
            onCompleted?.({ type: 'import', ...result });
            onClose();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const title = isSettingsOnly
        ? `Настройки: ${initialPriceList.name}`
        : initialPriceList
            ? `Обновление: ${initialPriceList.name}`
            : 'Добавить прайс-лист';

    const subtitle = isSettingsOnly
        ? 'Источник, приоритет и правила автоматизации'
        : step === 1
            ? 'Шаг 1 из 3 — выберите файл или ссылку Google Sheets'
            : step === 2
                ? 'Шаг 2 из 3 — сопоставьте колонки прайса'
                : 'Шаг 3 из 3 — проверьте изменения перед применением';

    const footerContent = isSettingsOnly ? (
        <>
            <button type="button" className="btn-modal-cancel" onClick={onClose} disabled={busy}>
                Отмена
            </button>
            <button type="button" className="btn-modal-submit" onClick={handleSaveSettingsOnly} disabled={busy}>
                {busy ? 'Сохранение...' : 'Сохранить'}
            </button>
        </>
    ) : (
        <div className="pw-wizard-footer">
            <div>
                {step > 1 && (
                    <button
                        type="button"
                        className="pw-btn-ghost"
                        onClick={() => setStep((s) => Math.max(1, s - 1))}
                        disabled={busy}
                    >
                        <FiChevronLeft />
                        <span>Назад</span>
                    </button>
                )}
            </div>
            <div className="pw-footer-right">
                <button type="button" className="btn-modal-cancel" onClick={onClose} disabled={busy}>
                    Отмена
                </button>
                {step === 1 && (
                    <button type="button" className="btn-modal-submit" onClick={handleProceedToStep2} disabled={busy}>
                        <span>{busy ? 'Чтение прайса...' : 'Далее'}</span>
                        {!busy && <FiChevronRight />}
                    </button>
                )}
                {step === 2 && (
                    <button type="button" className="btn-modal-submit" onClick={() => handleProceedToStep3()} disabled={busy}>
                        <span>{busy ? 'Анализ...' : 'Предпросмотр'}</span>
                        {!busy && <FiChevronRight />}
                    </button>
                )}
                {step === 3 && (
                    <button type="button" className="btn-modal-submit" onClick={handleApplyImport} disabled={busy}>
                        <FiCheck />
                        <span>{busy ? 'Применение...' : 'Применить к сайту'}</span>
                    </button>
                )}
            </div>
        </div>
    );

    return (
        <AdminModal
            isOpen={isOpen}
            onClose={onClose}
            title={title}
            subtitle={subtitle}
            maxWidth={step === 1 || isSettingsOnly ? '680px' : (step === 2 ? '1060px' : '920px')}
            footer={footerContent}
        >
            <div className="pw-wizard">
                {error && (
                    <div className="pw-error-banner" role="alert">
                        <FiAlertCircle />
                        <span>{error}</span>
                    </div>
                )}

                {(step === 1 || isSettingsOnly) && (
                    <div className="pw-step-body">
                        <label className="pw-field">
                            <span>Название поставщика / прайса</span>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Например: OPTUS.BY, ALPIN, БизнесПрайд"
                            />
                        </label>

                        <div className="pw-segmented">
                            <button
                                type="button"
                                className={sourceType === 'file' ? 'active' : ''}
                                onClick={() => setSourceType('file')}
                            >
                                <FiUploadCloud />
                                <span>Файл</span>
                            </button>
                            <button
                                type="button"
                                className={sourceType === 'google_sheets' ? 'active' : ''}
                                onClick={() => setSourceType('google_sheets')}
                            >
                                <FiLink />
                                <span>Google Sheets</span>
                            </button>
                        </div>

                        {sourceType === 'file' && !isSettingsOnly && (
                            <div
                                className={`pw-dropzone ${dragOver ? 'drag-over' : ''} ${file ? 'has-file' : ''}`}
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    setDragOver(true);
                                }}
                                onDragLeave={() => setDragOver(false)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setDragOver(false);
                                    handleFilePicked(e.dataTransfer.files?.[0]);
                                }}
                                onClick={() => fileInputRef.current?.click()}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        fileInputRef.current?.click();
                                    }
                                }}
                            >
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".xlsx,.xls,.csv"
                                    style={{ display: 'none' }}
                                    onChange={(e) => {
                                        handleFilePicked(e.target.files?.[0]);
                                        e.target.value = '';
                                    }}
                                />
                                <FiUploadCloud className="pw-drop-icon" />
                                {file ? (
                                    <div>
                                        <strong>{file.name}</strong>
                                        <p>{(file.size / 1024).toFixed(0)} КБ · Нажмите, чтобы заменить</p>
                                    </div>
                                ) : (
                                    <div>
                                        <strong>Перетащите файл сюда или нажмите для выбора</strong>
                                        <p>.xlsx, .xls или .csv (до 50 МБ)</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {sourceType === 'google_sheets' && (
                            <label className="pw-field">
                                <span>Ссылка на таблицу Google Sheets / Drive</span>
                                <input
                                    type="url"
                                    value={googleUrl}
                                    onChange={(e) => setGoogleUrl(e.target.value)}
                                    placeholder="https://docs.google.com/spreadsheets/d/..."
                                />
                                <small className="pw-hint">
                                    Откройте доступ «Все, у кого есть ссылка». Для файлов больше 10 МБ загрузите .xlsx вручную или укажите GOOGLE_SHEETS_API_KEY на сервере.
                                </small>
                            </label>
                        )}

                        <div className="pw-accordion">
                            <button
                                type="button"
                                className="pw-accordion-trigger"
                                onClick={() => setSettingsExpanded((v) => !v)}
                                aria-expanded={settingsExpanded}
                            >
                                <span>Настройки автоматизации</span>
                                <FiChevronDown className={settingsExpanded ? 'is-open' : ''} />
                            </button>
                            {settingsExpanded && (
                                <div className="pw-accordion-body">
                                    <label className="pw-check">
                                        <input
                                            type="checkbox"
                                            checked={autoStockEnabled}
                                            onChange={(e) => setAutoStockEnabled(e.target.checked)}
                                        />
                                        <span><strong>Авто-остаток</strong> — обновлять наличие на сайте</span>
                                    </label>
                                    <label className="pw-check">
                                        <input
                                            type="checkbox"
                                            checked={autoRrcEnabled}
                                            onChange={(e) => setAutoRrcEnabled(e.target.checked)}
                                        />
                                        <span><strong>Авто-РРЦ</strong> — обновлять цену продажи по колонке РРЦ/МРЦ</span>
                                    </label>
                                    <label className="pw-check">
                                        <input
                                            type="checkbox"
                                            checked={autoHideWhenOutOfStock}
                                            onChange={(e) => setAutoHideWhenOutOfStock(e.target.checked)}
                                            disabled={!autoStockEnabled}
                                        />
                                        <span>Скрывать карточку с витрины при остатке 0 (менять <code>isShowed</code>)</span>
                                    </label>
                                    <label className="pw-inline-field">
                                        <span>Приоритет цены (меньше — выше)</span>
                                        <input
                                            type="number"
                                            min="1"
                                            max="999"
                                            value={priority}
                                            onChange={(e) => setPriority(e.target.value)}
                                        />
                                    </label>
                                    {isSettingsOnly && (
                                        <label className="pw-check">
                                            <input
                                                type="checkbox"
                                                checked={recalculateOnSettingsSave}
                                                onChange={(e) => setRecalculateOnSettingsSave(e.target.checked)}
                                            />
                                            <span>Пересчитать уже привязанные товары после сохранения</span>
                                        </label>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {step === 2 && !isSettingsOnly && activeSheetMeta && activeSheetConfig && (
                    <div className="pw-step-body">
                        <div className="pw-sheets-strip" role="tablist" aria-label="Листы прайс-листа">
                            {inspectedSheets.map((s) => {
                                const cfg = sheetConfigs.find((c) => c.sheetName === s.sheetName);
                                const isActive = activeSheetMeta.sheetName === s.sheetName;
                                return (
                                    <div
                                        key={s.sheetName}
                                        className={`pw-sheet-chip ${isActive ? 'active' : ''} ${cfg?.enabled ? 'is-enabled' : ''}`}
                                        onClick={() => setActiveSheetName(s.sheetName)}
                                        role="tab"
                                        aria-selected={isActive}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={Boolean(cfg?.enabled)}
                                            onChange={(e) => {
                                                e.stopPropagation();
                                                updateSheetConfig(s.sheetName, (prev) => ({
                                                    ...prev,
                                                    enabled: e.target.checked,
                                                }));
                                            }}
                                            title="Учитывать лист"
                                        />
                                        <span className="pw-chip-label">{s.sheetName}</span>
                                        <span className="pw-chip-count">{s.totalRows}</span>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="pw-mapping-head">
                            <span className="pw-mapping-title">
                                Лист «{activeSheetMeta.sheetName}» — выберите роль для нужных столбцов
                            </span>
                            <label className="pw-inline-control">
                                <span>Строка заголовков</span>
                                <input
                                    type="number"
                                    min="1"
                                    max="20"
                                    value={activeSheetConfig.headerRow}
                                    onChange={(e) => {
                                        const v = Math.max(1, parseInt(e.target.value, 10) || 1);
                                        updateSheetConfig(activeSheetMeta.sheetName, (prev) => ({
                                            ...prev,
                                            headerRow: v,
                                        }));
                                    }}
                                />
                            </label>
                        </div>

                        <div className="pw-role-summary">
                            {COLUMN_ROLES.map((role) => {
                                const colIdx = activeSheetConfig.columns[role.key];
                                const colLabel = colIdx !== null && colIdx !== undefined
                                    ? activeSheetMeta.columnsMeta[colIdx]?.label
                                    : null;
                                return (
                                    <span
                                        key={role.key}
                                        className={`pw-role-pill ${colLabel ? 'is-set' : ''}`}
                                    >
                                        {role.label}: {colLabel || 'не задана'}
                                    </span>
                                );
                            })}
                        </div>

                        <div className="pw-sheet-preview-wrap">
                            <table className="pw-sheet-preview-table">
                                <thead>
                                    <tr>
                                        <th className="pw-row-num">#</th>
                                        {activeSheetMeta.columnsMeta.map((col) => {
                                            const role = getColumnRole(activeSheetConfig.columns, col.index);
                                            return (
                                                <th key={col.index} className={role ? 'is-mapped' : ''}>
                                                    <div className="pw-col-header">
                                                        <span className="pw-col-letter">{col.label}</span>
                                                        <select
                                                            value={role}
                                                            onChange={(e) =>
                                                                handleAssignColumnRole(
                                                                    activeSheetMeta.sheetName,
                                                                    col.index,
                                                                    e.target.value
                                                                )
                                                            }
                                                            aria-label={`Роль колонки ${col.label}`}
                                                        >
                                                            <option value="">— Пропустить —</option>
                                                            {COLUMN_ROLES.map((r) => (
                                                                <option key={r.key} value={r.key}>
                                                                    {r.label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                </th>
                                            );
                                        })}
                                    </tr>
                                </thead>
                                <tbody>
                                    {(activeSheetMeta.previewRows || []).slice(0, 15).map((row, rIdx) => {
                                        const isHeader = rIdx + 1 === Number(activeSheetConfig.headerRow);
                                        const isSkipped = rIdx + 1 < Number(activeSheetConfig.headerRow);
                                        return (
                                            <tr
                                                key={rIdx}
                                                className={`${isHeader ? 'is-header-row' : ''} ${isSkipped ? 'is-skipped-row' : ''}`}
                                            >
                                                <td className="pw-row-num">{rIdx + 1}</td>
                                                {row.map((cell, cIdx) => {
                                                    const role = getColumnRole(activeSheetConfig.columns, cIdx);
                                                    return (
                                                        <td key={cIdx} className={role ? 'is-mapped' : ''}>
                                                            {cell}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {step === 3 && previewData && !isSettingsOnly && (
                    <div className="pw-step-body">
                        <div className="pw-metrics-strip">
                            <div className="pw-metric">
                                <span>Позиций</span>
                                <strong>{previewData.summary.totalRows}</strong>
                            </div>
                            <div className="pw-metric">
                                <span>Обновится на сайте</span>
                                <strong className="tone-info">{previewData.summary.siteItemsTouched}</strong>
                            </div>
                            <div className="pw-metric">
                                <span>РРЦ ↑ / ↓</span>
                                <strong>{previewData.summary.rrcUp} / {previewData.summary.rrcDown}</strong>
                            </div>
                            <div className="pw-metric">
                                <span>Остатки + / −</span>
                                <strong>{previewData.summary.stockIn} / {previewData.summary.stockOut}</strong>
                            </div>
                            <div className="pw-metric">
                                <span>Авто-привязка</span>
                                <strong>{previewData.summary.autoMatched}</strong>
                            </div>
                        </div>

                        <div className="pw-step3-controls">
                            <div className="pw-segmented-sm">
                                <button
                                    type="button"
                                    className={previewTab === 'site' ? 'active' : ''}
                                    onClick={() => setPreviewTab('site')}
                                >
                                    Сайт ({previewData.totalSiteUpdates})
                                </button>
                                <button
                                    type="button"
                                    className={previewTab === 'price' ? 'active' : ''}
                                    onClick={() => setPreviewTab('price')}
                                >
                                    Прайс ({previewData.totalPriceChanges})
                                </button>
                                <button
                                    type="button"
                                    className={previewTab === 'matches' ? 'active' : ''}
                                    onClick={() => setPreviewTab('matches')}
                                >
                                    Привязка ({previewData.totalAutoMatches})
                                </button>
                            </div>
                            <div className="pw-step3-options">
                                <label className="pw-inline-check">
                                    <input
                                        type="checkbox"
                                        checked={autoMatchBySku}
                                        onChange={(e) => {
                                            const next = e.target.checked;
                                            setAutoMatchBySku(next);
                                            handleProceedToStep3(next);
                                        }}
                                        disabled={busy}
                                    />
                                    <span>Авто-привязка по артикулу</span>
                                </label>
                                <button
                                    type="button"
                                    className="pw-btn-ghost"
                                    onClick={() => handleProceedToStep3(autoMatchBySku)}
                                    disabled={busy}
                                >
                                    <FiRefreshCw />
                                </button>
                            </div>
                        </div>

                        {previewTab === 'site' && (
                            <div className="pw-diff-table-wrap">
                                {previewData.siteUpdates.length === 0 ? (
                                    <div className="pw-empty">
                                        После загрузки ни один привязанный товар на сайте не изменится.
                                    </div>
                                ) : (
                                    <table className="pw-clean-table">
                                        <thead>
                                            <tr>
                                                <th>Товар</th>
                                                <th>Цена</th>
                                                <th>Наличие</th>
                                                <th className="text-right">Опт</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {previewData.siteUpdates.map((u) => (
                                                <tr key={u.itemId}>
                                                    <td>
                                                        <div className="pw-cell-title">{u.productName}</div>
                                                        <div className="pw-cell-sub pw-mono">{u.sku || 'без артикула'}</div>
                                                    </td>
                                                    <td className="pw-tabular">
                                                        {u.priceUpdated ? (
                                                            <>
                                                                <span className="pw-old">{u.oldPrice || '—'}</span>
                                                                <span className="pw-arrow-sep">→</span>
                                                                <strong>{u.newPrice} BYN</strong>
                                                            </>
                                                        ) : (
                                                            <span className="pw-muted">{u.oldPrice || '—'} BYN</span>
                                                        )}
                                                    </td>
                                                    <td>
                                                        {u.stockUpdated ? (
                                                            <span className={`pw-dot-status ${u.newIsExist ? 'is-in' : 'is-out'}`}>
                                                                <i />
                                                                {u.oldIsExist ? 'В наличии' : 'Нет'} → {u.newIsExist ? 'В наличии' : 'Нет'}
                                                            </span>
                                                        ) : (
                                                            <span className="pw-muted">{u.oldIsExist ? 'В наличии' : 'Нет'}</span>
                                                        )}
                                                    </td>
                                                    <td className="text-right pw-tabular pw-muted">
                                                        {u.wholesaleUpdated
                                                            ? `${u.oldWholesale ?? '—'} → ${u.newWholesale ?? '—'}`
                                                            : (u.oldWholesale ?? '—')}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        )}

                        {previewTab === 'price' && (
                            <>
                                <div className="pw-filter-bar">
                                    <select value={priceFilter} onChange={(e) => setPriceFilter(e.target.value)}>
                                        <option value="all">Все изменения</option>
                                        <option value="rrc_up">Рост РРЦ</option>
                                        <option value="rrc_down">Снижение РРЦ</option>
                                        <option value="wholesale_up">Рост опта</option>
                                        <option value="wholesale_down">Снижение опта</option>
                                        <option value="stock_in">Появились</option>
                                        <option value="stock_out">Закончились</option>
                                        <option value="item_added">Новые в прайсе</option>
                                        <option value="item_removed">Исчезли из прайса</option>
                                    </select>
                                </div>
                                <div className="pw-diff-table-wrap">
                                    {filteredPriceChanges.length === 0 ? (
                                        <div className="pw-empty">Нет изменений по выбранному фильтру.</div>
                                    ) : (
                                        <table className="pw-clean-table">
                                            <thead>
                                                <tr>
                                                    <th>Товар</th>
                                                    <th>Событие</th>
                                                    <th>Изменение</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {filteredPriceChanges.map((ch, idx) => {
                                                    const meta = CHANGE_LABELS[ch.changeType] || { label: ch.changeType, cls: '' };
                                                    return (
                                                        <tr key={`${ch.rowKey}-${ch.field}-${idx}`}>
                                                            <td>
                                                                <div className="pw-cell-title">{ch.productName}</div>
                                                                <div className="pw-cell-sub pw-mono">{ch.sku || 'без артикула'}</div>
                                                            </td>
                                                            <td>
                                                                <span className={`pw-badge ${meta.cls}`}>{meta.label}</span>
                                                            </td>
                                                            <td className="pw-tabular">
                                                                <span className="pw-old">{ch.oldValue ?? '—'}</span>
                                                                <span className="pw-arrow-sep">→</span>
                                                                <strong>{ch.newValue ?? '—'}</strong>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    )}
                                </div>
                            </>
                        )}

                        {previewTab === 'matches' && (
                            <div className="pw-diff-table-wrap">
                                {previewData.autoMatches.length === 0 ? (
                                    <div className="pw-empty">
                                        Новых автоматических совпадений по артикулу не найдено.
                                    </div>
                                ) : (
                                    <table className="pw-clean-table">
                                        <thead>
                                            <tr>
                                                <th>Позиция в прайсе</th>
                                                <th>Найденный товар на сайте</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {previewData.autoMatches.map((m) => (
                                                <tr key={m.rowKey}>
                                                    <td>
                                                        <div className="pw-cell-title">{m.supplierName}</div>
                                                        <div className="pw-cell-sub pw-mono">{m.sku}</div>
                                                    </td>
                                                    <td><strong>{m.itemName}</strong></td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </AdminModal>
    );
}
