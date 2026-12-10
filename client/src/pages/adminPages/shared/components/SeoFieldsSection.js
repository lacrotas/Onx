import React, { useEffect, useId, useState } from 'react';
import { FiRefreshCw, FiAlertTriangle, FiCheckCircle, FiInfo, FiLink, FiChevronDown } from 'react-icons/fi';
import { isAliasTaken } from '../utils/seoGenerator';
import './SeoFieldsSection.scss';

function getLengthMeta(value, min, max, isDesc = false) {
    const len = String(value || '').trim().length;
    if (len === 0) {
        return {
            status: 'empty',
            label: `0 / ${max} симв.`,
            Icon: FiInfo
        };
    }
    if (len < min) {
        return {
            status: 'short',
            label: `${len} / ${max} симв. (${isDesc ? 'Короткое' : 'Короткий'})`,
            Icon: FiInfo
        };
    }
    if (len <= max) {
        return {
            status: 'optimal',
            label: `${len} / ${max} симв. (Оптимально)`,
            Icon: FiCheckCircle
        };
    }
    return {
        status: 'over',
        label: `${len} / ${max} симв. (Длиннее ${max})`,
        Icon: FiAlertTriangle
    };
}

const SeoFieldsSection = ({
    alias = '',
    seoTitle = '',
    seoDesc = '',
    onFieldChange,
    onGenerateField,
    onGenerateAll,
    autoSync = { alias: false, seo_title: false, seo_desc: false },
    isEditing = false,
    originalAlias = '',
    existingAliases = [],
    urlPrefix = 'onx.by/',
    aliasLabel = 'URL (alias)',
    aliasPlaceholder = 'naprimer-tovar-onx',
    aliasRequired = false,
    defaultCollapsed = true
}) => {
    const baseId = useId();
    const aliasId = `${baseId}-alias`;
    const aliasHintId = `${baseId}-alias-hint`;
    const titleId = `${baseId}-seo-title`;
    const titleHintId = `${baseId}-seo-title-hint`;
    const descId = `${baseId}-seo-desc`;
    const descHintId = `${baseId}-seo-desc-hint`;
    const contentId = `${baseId}-seo-content`;

    const [statusNote, setStatusNote] = useState('');
    const [isCollapsed, setIsCollapsed] = useState(Boolean(defaultCollapsed));

    const trimmedAlias = String(alias || '').trim();
    const aliasChangedOnEdit = Boolean(
        isEditing &&
        originalAlias &&
        trimmedAlias &&
        trimmedAlias !== String(originalAlias).trim()
    );
    const duplicateAlias = isAliasTaken(trimmedAlias, existingAliases);

    useEffect(() => {
        if (duplicateAlias || aliasChangedOnEdit) {
            setIsCollapsed(false);
        }
    }, [duplicateAlias, aliasChangedOnEdit]);

    const titleMeta = getLengthMeta(seoTitle, 30, 70, false);
    const descMeta = getLengthMeta(seoDesc, 80, 160, true);
    const TitleIcon = titleMeta.Icon;
    const DescIcon = descMeta.Icon;

    const shouldProtectLiveAlias = Boolean(isEditing && String(originalAlias || trimmedAlias).trim());
    const generateAllLabel = shouldProtectLiveAlias ? 'Сгенерировать SEO' : 'Заполнить URL и SEO';

    const summaryStatusText = duplicateAlias
        ? 'Дубликат URL'
        : (aliasChangedOnEdit
            ? 'URL изменён'
            : (autoSync.alias || autoSync.seo_title || autoSync.seo_desc
                ? 'Заполнено автоматически'
                : (trimmedAlias ? 'Настроено' : 'Не заполнено')));

    const handleRegenerateSingle = (field, humanName) => {
        onGenerateField(field);
        setStatusNote(`Поле «${humanName}» обновлено автоматически.`);
    };

    const handleRegenerateAll = () => {
        onGenerateAll();
        setStatusNote(
            shouldProtectLiveAlias
                ? 'Seo title и Seo description обновлены.'
                : 'URL (alias), Seo title и Seo description заполнены автоматически.'
        );
    };

    return (
        <fieldset className={`seo-fields-section ${isCollapsed ? 'is-collapsed' : ''}`}>
            <div className="seo-section-header">
                <button
                    type="button"
                    className="seo-collapse-trigger"
                    onClick={() => setIsCollapsed((prev) => !prev)}
                    aria-expanded={!isCollapsed}
                    aria-controls={contentId}
                >
                    <legend className="seo-section-legend">SEO и URL</legend>
                    {isCollapsed && (
                        <span className="seo-collapsed-summary">
                            <code className="summary-url">{`${urlPrefix}${trimmedAlias || '...'}`}</code>
                            <span className={`summary-status ${(duplicateAlias || aliasChangedOnEdit) ? 'is-warn' : ''}`}>
                                · {summaryStatusText}
                            </span>
                        </span>
                    )}
                    <span className="seo-collapse-label">
                        <span>{isCollapsed ? 'Настроить' : 'Свернуть'}</span>
                        <FiChevronDown className={`collapse-chevron ${isCollapsed ? '' : 'is-open'}`} />
                    </span>
                </button>

                {!isCollapsed && (
                    <button
                        type="button"
                        className="seo-generate-all-btn"
                        onClick={handleRegenerateAll}
                    >
                        <FiRefreshCw />
                        <span>{generateAllLabel}</span>
                    </button>
                )}
            </div>

            {!isCollapsed && (
                <div id={contentId} className="seo-section-body">
                    <div className="seo-field-block">
                        <div className="seo-field-label-row">
                            <label htmlFor={aliasId} className="seo-label">
                                <span>{aliasLabel}</span>
                                {aliasRequired && <span className="seo-required" aria-hidden="true">*</span>}
                                {!isEditing && autoSync.alias && <span className="seo-auto-badge">Авто</span>}
                            </label>
                            <button
                                type="button"
                                className="seo-field-gen-btn"
                                onClick={() => handleRegenerateSingle('alias', aliasLabel)}
                                title="Сгенерировать URL из названия"
                            >
                                <FiRefreshCw />
                                <span>Сгенерировать</span>
                            </button>
                        </div>

                        <input
                            id={aliasId}
                            type="text"
                            name="alias"
                            value={alias}
                            onChange={(e) => onFieldChange('alias', e.target.value)}
                            placeholder={aliasPlaceholder}
                            required={aliasRequired}
                            autoCorrect="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            aria-invalid={duplicateAlias ? 'true' : undefined}
                            aria-describedby={aliasHintId}
                            className={`seo-input ${duplicateAlias ? 'is-warning' : ''}`}
                        />

                        <div id={aliasHintId} className="seo-helper-stack">
                            <div className="seo-url-preview">
                                <FiLink className="preview-icon" aria-hidden="true" />
                                <span>Адрес:</span>
                                <code>{`${urlPrefix}${trimmedAlias || '...'}`}</code>
                            </div>

                            {duplicateAlias && (
                                <div className="seo-inline-warning" role="alert">
                                    <FiAlertTriangle aria-hidden="true" />
                                    <span>Такой URL уже используется — при сохранении автоматически добавится суффикс или нажмите «Сгенерировать»</span>
                                </div>
                            )}

                            {aliasChangedOnEdit && (
                                <div className="seo-inline-warning is-caution">
                                    <FiAlertTriangle aria-hidden="true" />
                                    <span>URL изменён — прежний адрес ({urlPrefix}{originalAlias}) перестанет открываться без редиректа</span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="seo-field-block">
                        <div className="seo-field-label-row">
                            <label htmlFor={titleId} className="seo-label">
                                <span>Seo title</span>
                                {!isEditing && autoSync.seo_title && <span className="seo-auto-badge">Авто</span>}
                            </label>
                            <div className="seo-field-tools">
                                <span id={titleHintId} className={`seo-length-badge status-${titleMeta.status}`}>
                                    <TitleIcon aria-hidden="true" />
                                    <span>{titleMeta.label}</span>
                                </span>
                                <button
                                    type="button"
                                    className="seo-field-gen-btn"
                                    onClick={() => handleRegenerateSingle('seo_title', 'Seo title')}
                                    title="Сгенерировать Seo title"
                                >
                                    <FiRefreshCw />
                                    <span>Сгенерировать</span>
                                </button>
                            </div>
                        </div>

                        <input
                            id={titleId}
                            type="text"
                            name="seo_title"
                            value={seoTitle}
                            onChange={(e) => onFieldChange('seo_title', e.target.value)}
                            placeholder="Заголовок страницы для поисковиков (50–70 символов)"
                            aria-describedby={titleHintId}
                            className="seo-input"
                        />
                    </div>

                    <div className="seo-field-block">
                        <div className="seo-field-label-row">
                            <label htmlFor={descId} className="seo-label">
                                <span>Seo description</span>
                                {!isEditing && autoSync.seo_desc && <span className="seo-auto-badge">Авто</span>}
                            </label>
                            <div className="seo-field-tools">
                                <span id={descHintId} className={`seo-length-badge status-${descMeta.status}`}>
                                    <DescIcon aria-hidden="true" />
                                    <span>{descMeta.label}</span>
                                </span>
                                <button
                                    type="button"
                                    className="seo-field-gen-btn"
                                    onClick={() => handleRegenerateSingle('seo_desc', 'Seo description')}
                                    title="Сгенерировать Seo description"
                                >
                                    <FiRefreshCw />
                                    <span>Сгенерировать</span>
                                </button>
                            </div>
                        </div>

                        <textarea
                            id={descId}
                            name="seo_desc"
                            rows={3}
                            value={seoDesc}
                            onChange={(e) => onFieldChange('seo_desc', e.target.value)}
                            placeholder="Описание для поисковиков (120–160 символов)"
                            aria-describedby={descHintId}
                            className="seo-textarea"
                        />
                    </div>
                </div>
            )}

            <p className="seo-visually-hidden" role="status" aria-live="polite">
                {statusNote}
            </p>
        </fieldset>
    );
};

export default SeoFieldsSection;
