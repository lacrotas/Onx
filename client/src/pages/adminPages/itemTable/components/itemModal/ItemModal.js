import React, { useState } from 'react';
import ReactDOM from 'react-dom';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { FiVideo, FiPlus, FiCheck, FiX, FiTag } from 'react-icons/fi';
import ProductImageManager from './ProductImageManager';
import SeoFieldsSection from '../../../shared/components/SeoFieldsSection';
import { ModalWindowControls } from '../../../shared/components/ModalWindowControls';
import { resolveColorSwatch } from '../../../../../utils/colorSwatch';
import { hexToBadgeRgba, normalizeBadgeIds } from '../../../../../utils/badges';
import './ItemModal.scss';

const ItemModal = ({
    isModalOpen,
    isMinimized = false,
    onMinimize,
    portalTarget,
    confirmAndCloseModal,
    editingItem,
    formData,
    handleInputChange,
    handleSubmit,
    categories = [],
    handleCategoryChange,
    handleDescriptionChange,
    setMainImage,
    reorderImages,
    getImageSource,
    removeImage,
    triggerImageInput,
    imageInputRef,
    handleAddImages,
    videoInputRef,
    triggerVideoInput,
    handleVideoChange,
    filtersForCategory,
    handleSpecificationChange,
    onQuickAddFilterValue,
    handleSubmitWithoutClose,
    seoAutoSync,
    existingAliases,
    urlPrefix,
    onSeoFieldChange,
    onGenerateSeoField,
    onGenerateAllSeo,
    badges = [],
    onToggleBadge,
    onOpenBadgeManager
}) => {
    const [quickAddFilterId, setQuickAddFilterId] = useState(null);
    const [quickAddValue, setQuickAddValue] = useState('');
    const [quickAddSaving, setQuickAddSaving] = useState(false);

    if (!isModalOpen || isMinimized) return null;

    const openQuickAdd = (filterId) => {
        setQuickAddFilterId(filterId);
        setQuickAddValue('');
    };

    const cancelQuickAdd = () => {
        setQuickAddFilterId(null);
        setQuickAddValue('');
    };

    const submitQuickAdd = async (filter) => {
        if (!quickAddValue.trim() || !onQuickAddFilterValue || quickAddSaving) return;
        setQuickAddSaving(true);
        const ok = await onQuickAddFilterValue(filter, quickAddValue);
        setQuickAddSaving(false);
        if (ok) {
            cancelQuickAdd();
        }
    };

    const handleFileDropGuard = (e) => {
        if (Array.from(e.dataTransfer?.types || []).includes('Files')) {
            e.preventDefault();
            e.stopPropagation();
        }
    };

    const modalContent = (
        <div
            className="modal-overlay"
            onClick={onMinimize || confirmAndCloseModal}
            onDragOver={handleFileDropGuard}
            onDrop={handleFileDropGuard}
        >
            <div
                className="modal-content-large"
                onClick={(e) => e.stopPropagation()}
                onDragOver={handleFileDropGuard}
                onDrop={handleFileDropGuard}
            >
                <div className="modal-header">
                    <h2>{editingItem ? 'Редактирование товара' : 'Новый товар'}</h2>
                    <ModalWindowControls onMinimize={onMinimize} onClose={confirmAndCloseModal} />
                </div>

                <form onSubmit={handleSubmit} className="item-form-shell">
                    <div className="item-form">
                        <div className="form-row">
                            <div className="form-group">
                                <label>Название</label>
                                <input
                                    type="text"
                                    name="name"
                                    value={formData.name}
                                    onChange={handleInputChange}
                                    required
                                    className="form-input"
                                />
                            </div>
                            <div className="form-group form-group-price">
                                <label>Цена (BYN)</label>
                                <input
                                    type="number"
                                    step="any"
                                    name="price"
                                    value={formData.price}
                                    onChange={handleInputChange}
                                    required
                                    className="form-input"
                                />
                            </div>
                        </div>

                        <div className="form-row">
                            <div className="form-group">
                                <label>Категория</label>
                                <select
                                    name="kategoryId"
                                    value={formData.kategoryId}
                                    onChange={handleCategoryChange}
                                    className="form-select"
                                    required
                                    disabled={categories.length === 0}
                                >
                                    <option value="">Выберите...</option>
                                    {categories.map((category) => (
                                        <option key={category.id} value={category.id}>
                                            {(category.name || '').trim()}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="form-group">
                                <label>Артикул</label>
                                <input
                                    type="text"
                                    name="barcode"
                                    value={formData.barcode || ''}
                                    onChange={handleInputChange}
                                    placeholder="Например: ART-12345"
                                    className="form-input"
                                />
                            </div>
                            <div className="form-group form-group-sort-order">
                                <label title="Чем меньше число, тем выше товар. При одинаковом индексе — по названию">
                                    Индекс сортировки
                                </label>
                                <input
                                    type="number"
                                    step="1"
                                    name="sortOrder"
                                    value={formData.sortOrder ?? ''}
                                    onChange={handleInputChange}
                                    placeholder="0"
                                    title="Чем меньше число, тем выше товар. При одинаковом индексе — по названию"
                                    className="form-input"
                                />
                            </div>
                        </div>

                        <div className="form-row checkbox-row">
                            <label className="custom-checkbox">
                                <input
                                    type="checkbox"
                                    name="isExist"
                                    checked={formData.isExist}
                                    onChange={handleInputChange}
                                />
                                <span className="checkmark" />
                                <span>В наличии</span>
                            </label>
                            <label className="custom-checkbox">
                                <input
                                    type="checkbox"
                                    name="isShowed"
                                    checked={formData.isShowed}
                                    onChange={handleInputChange}
                                />
                                <span className="checkmark" />
                                <span>Показывать на сайте</span>
                            </label>
                        </div>

                        <div className="form-row checkbox-row">
                            <label className="custom-checkbox" title="Автоматически обновлять цену продажи из привязанных прайс-листов">
                                <input
                                    type="checkbox"
                                    name="autoRrc"
                                    checked={formData.autoRrc !== false}
                                    onChange={handleInputChange}
                                />
                                <span className="checkmark" />
                                <span>Авто-РРЦ из прайсов</span>
                            </label>
                            <label className="custom-checkbox" title="Автоматически обновлять «В наличии» по остаткам поставщиков">
                                <input
                                    type="checkbox"
                                    name="autoStock"
                                    checked={formData.autoStock !== false}
                                    onChange={handleInputChange}
                                />
                                <span className="checkmark" />
                                <span>Авто-остаток из прайсов</span>
                            </label>
                            {formData.wholesalePrice !== null && formData.wholesalePrice !== undefined && formData.wholesalePrice !== '' && (
                                <span className="form-hint" style={{ marginLeft: 'auto', fontSize: 12, color: '#6e6e73' }}>
                                    Опт (справочно): <strong>{formData.wholesalePrice} BYN</strong>
                                </span>
                            )}
                        </div>

                        {(() => {
                            const selectedBadgeIds = normalizeBadgeIds(formData.badgeIds);
                            const tooManySelected = selectedBadgeIds.length > 3;

                            return (
                                <div className="form-group full-width badges-picker-section">
                                    <div className="badges-picker-header">
                                        <div className="badges-picker-title-row">
                                            <label>Бейджи на карточке</label>
                                            <span className={`badges-picker-hint ${tooManySelected ? 'is-warning' : ''}`}>
                                                {tooManySelected
                                                    ? `Выбрано ${selectedBadgeIds.length} — на карточке лучше до 3`
                                                    : 'Рекомендуется до 3'}
                                            </span>
                                        </div>
                                        {onOpenBadgeManager && (
                                            <button
                                                type="button"
                                                className="btn-manage-badges-inline"
                                                onClick={onOpenBadgeManager}
                                            >
                                                <FiTag />
                                                <span>Настроить</span>
                                            </button>
                                        )}
                                    </div>

                                    {badges.length > 0 ? (
                                        <div className="badges-picker-pills">
                                            {badges.map((badge) => {
                                                const isSelected = selectedBadgeIds.includes(Number(badge.id));
                                                return (
                                                    <button
                                                        key={badge.id}
                                                        type="button"
                                                        className={`badge-toggle-pill ${isSelected ? 'selected' : ''}`}
                                                        aria-pressed={isSelected}
                                                        onClick={() => onToggleBadge?.(badge.id)}
                                                        style={isSelected ? {
                                                            backgroundColor: hexToBadgeRgba(badge.color),
                                                            borderColor: 'transparent',
                                                            color: '#ffffff'
                                                        } : undefined}
                                                    >
                                                        <span
                                                            className="badge-pill-dot"
                                                            style={{ backgroundColor: isSelected ? '#ffffff' : badge.color }}
                                                        />
                                                        <span>{badge.name}</span>
                                                        {isSelected && <FiCheck className="badge-pill-check" />}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="badges-picker-empty">
                                            <span>Пока нет созданных бейджей.</span>
                                            {onOpenBadgeManager && (
                                                <button
                                                    type="button"
                                                    className="btn-create-first-badge"
                                                    onClick={onOpenBadgeManager}
                                                >
                                                    <FiPlus />
                                                    <span>Создать первый бейдж</span>
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })()}

                        <div className="form-group full-width">
                            <ProductImageManager
                                images={formData.images}
                                getImageSource={getImageSource}
                                onAddImages={handleAddImages}
                                onReorderImages={reorderImages}
                                onSetMainImage={setMainImage}
                                onRemoveImage={removeImage}
                                imageInputRef={imageInputRef}
                                triggerImageInput={triggerImageInput}
                            />
                        </div>

                        <div className="form-group full-width">
                            <label>Описание</label>
                            <div className="quill-wrapper">
                                <ReactQuill
                                    theme="snow"
                                    value={formData.description}
                                    onChange={handleDescriptionChange}
                                    modules={{
                                        toolbar: [
                                            [{ header: [1, 2, false] }],
                                            ['bold', 'italic', 'underline', 'strike'],
                                            [{ list: 'ordered' }, { list: 'bullet' }],
                                            ['clean']
                                        ]
                                    }}
                                />
                            </div>
                        </div>

                        {filtersForCategory.length > 0 && (
                            <div className="form-group full-width spec-section">
                                <label className="spec-section-title">Характеристики</label>
                                <div className="spec-grid">
                                    {filtersForCategory.map((filter) => {
                                        const currentVal = formData.specifications[filter.name] || '';
                                        return (
                                            <div key={filter.id} className="spec-box">
                                                <span className="spec-name">{filter.name}</span>

                                                {filter.buttonType === 'check' && (
                                                    <label className="custom-checkbox">
                                                        <input
                                                            type="checkbox"
                                                            checked={currentVal === 'true'}
                                                            onChange={(e) => handleSpecificationChange(filter.name, e.target.checked ? 'true' : 'false')}
                                                        />
                                                        <span className="checkmark" />
                                                    </label>
                                                )}

                                                {(filter.buttonType === 'select' || filter.buttonType === 'color') && (() => {
                                                    const valuesList = Array.isArray(filter.attributeValues) ? filter.attributeValues : [];
                                                    const hasLegacyVal = currentVal && !valuesList.includes(currentVal);
                                                    const activeSwatch = filter.buttonType === 'color' && currentVal
                                                        ? resolveColorSwatch(currentVal, filter.colorMap)
                                                        : null;
                                                    const isQuickAdding = quickAddFilterId === filter.id;

                                                    return (
                                                        <div className="spec-select-group">
                                                            <div className="spec-select-row">
                                                                {filter.buttonType === 'color' && currentVal && (
                                                                    <span
                                                                        className={`spec-color-preview ${activeSwatch?.needsBorder ? 'bordered' : ''} ${!activeSwatch ? 'unknown' : ''}`}
                                                                        style={activeSwatch ? { background: activeSwatch.background } : undefined}
                                                                        title={currentVal}
                                                                    />
                                                                )}
                                                                <select
                                                                    value={currentVal}
                                                                    onChange={(e) => handleSpecificationChange(filter.name, e.target.value)}
                                                                    className="form-select"
                                                                >
                                                                    <option value="">Не выбрано</option>
                                                                    {hasLegacyVal && (
                                                                        <option value={currentVal}>{currentVal}</option>
                                                                    )}
                                                                    {valuesList.map((val, i) => (
                                                                        <option key={i} value={val}>{val}</option>
                                                                    ))}
                                                                </select>
                                                                {onQuickAddFilterValue && (
                                                                    <button
                                                                        type="button"
                                                                        className={`spec-quick-add-toggle ${isQuickAdding ? 'active' : ''}`}
                                                                        onClick={() => (isQuickAdding ? cancelQuickAdd() : openQuickAdd(filter.id))}
                                                                        title="Добавить новое значение в фильтр"
                                                                        aria-label={`Добавить новое значение для «${filter.name}»`}
                                                                    >
                                                                        {isQuickAdding ? <FiX /> : <FiPlus />}
                                                                    </button>
                                                                )}
                                                            </div>

                                                            {isQuickAdding && (
                                                                <div className="spec-quick-add-box">
                                                                    <input
                                                                        type="text"
                                                                        value={quickAddValue}
                                                                        onChange={(e) => setQuickAddValue(e.target.value)}
                                                                        onKeyDown={(e) => {
                                                                            if (e.key === 'Enter') {
                                                                                e.preventDefault();
                                                                                submitQuickAdd(filter);
                                                                            } else if (e.key === 'Escape') {
                                                                                e.preventDefault();
                                                                                cancelQuickAdd();
                                                                            }
                                                                        }}
                                                                        placeholder="Новое значение..."
                                                                        className="form-input spec-quick-add-input"
                                                                        autoFocus
                                                                        disabled={quickAddSaving}
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        className="spec-quick-add-submit"
                                                                        onClick={() => submitQuickAdd(filter)}
                                                                        disabled={quickAddSaving || !quickAddValue.trim()}
                                                                        title="Сохранить значение"
                                                                        aria-label="Сохранить новое значение"
                                                                    >
                                                                        <FiCheck />
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })()}

                                                {filter.buttonType === 'number' && (
                                                    <div className="spec-number-wrapper">
                                                        <input
                                                            type="number"
                                                            value={currentVal}
                                                            onChange={(e) => handleSpecificationChange(filter.name, e.target.value)}
                                                            className="form-input"
                                                        />
                                                        {filter.addition && <span className="spec-addition">{filter.addition}</span>}
                                                    </div>
                                                )}

                                                {filter.buttonType !== 'check' && filter.buttonType !== 'select' && filter.buttonType !== 'color' && filter.buttonType !== 'number' && (
                                                    <input
                                                        type="text"
                                                        value={currentVal}
                                                        onChange={(e) => handleSpecificationChange(filter.name, e.target.value)}
                                                        className="form-input"
                                                    />
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div className="form-group full-width">
                            <SeoFieldsSection
                                alias={formData.alias}
                                seoTitle={formData.seo_title}
                                seoDesc={formData.seo_desc}
                                onFieldChange={onSeoFieldChange}
                                onGenerateField={onGenerateSeoField}
                                onGenerateAll={onGenerateAllSeo}
                                autoSync={seoAutoSync}
                                isEditing={Boolean(editingItem)}
                                originalAlias={editingItem?.alias || ''}
                                existingAliases={existingAliases}
                                urlPrefix={urlPrefix}
                                aliasLabel="URL (alias)"
                                aliasPlaceholder="например: gantel-geksagonalnaya-20kg"
                                defaultCollapsed={true}
                            />
                        </div>

                        <div className="form-group full-width">
                            {formData.videoUrl ? (
                                <div className="video-section">
                                    <label>Видео</label>
                                    <video
                                        src={formData.videoUrl.startsWith('blob:') ? formData.videoUrl : `${process.env.REACT_APP_API_URL}static/video/${formData.videoUrl}`}
                                        controls
                                        className="video-player"
                                    />
                                    <button type="button" className="upload-btn" onClick={triggerVideoInput}>
                                        Заменить видео
                                    </button>
                                </div>
                            ) : (
                                <div className="video-compact-bar">
                                    <div className="video-compact-info">
                                        <FiVideo className="video-icon" />
                                        <span className="video-label">Видеообзор</span>
                                        <span className="video-status">· Не добавлено</span>
                                    </div>
                                    <button type="button" className="upload-btn-compact" onClick={triggerVideoInput}>
                                        Загрузить видео
                                    </button>
                                </div>
                            )}
                            <input
                                type="file"
                                ref={videoInputRef}
                                onChange={handleVideoChange}
                                accept="video/*"
                                style={{ display: 'none' }}
                            />
                        </div>
                    </div>

                    <div className="modal-actions">
                        <button type="button" onClick={confirmAndCloseModal} className="btn-cancel">
                            Отмена
                        </button>
                        {!editingItem && (
                            <button type="button" onClick={handleSubmitWithoutClose} className="btn-secondary">
                                Сохранить и добавить ещё
                            </button>
                        )}
                        <button type="submit" className="btn-primary">
                            {editingItem ? 'Сохранить' : 'Добавить товар'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );

    return ReactDOM.createPortal(modalContent, portalTarget || document.body);
};

export default ItemModal;
