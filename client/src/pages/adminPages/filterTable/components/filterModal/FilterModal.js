import React from 'react';
import ReactDOM from 'react-dom';
import { ModalWindowControls } from '../../../shared/components/ModalWindowControls';
import { formatSentenceCase } from '../../../../../utils/filterHelpers';
import './FilterModal.scss';

const FilterModal = ({
    isModalOpen,
    isMinimized = false,
    onMinimize,
    portalTarget,
    confirmAndCloseModal,
    editingFilter,
    formData,
    handleInputChange,
    handleSubmit,
    handleSubmitWithoutClose,
    groupedCategories = [],
    legacyEditingCategory = null,
    buttonTypeOptions,
    isSaving = false
}) => {
    if (!isModalOpen || isMinimized) return null;

    const previewTitle = formatSentenceCase(formData.name) || 'Название фильтра';
    const previewNumberTitle = formData.addition
        ? `${previewTitle}, ${String(formData.addition).trim()}`
        : previewTitle;

    const modalContent = (
        <div className="modal-overlay" onClick={onMinimize || confirmAndCloseModal}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>{editingFilter ? 'Настройки фильтра' : 'Новый фильтр'}</h2>
                    <ModalWindowControls onMinimize={onMinimize} onClose={confirmAndCloseModal} />
                </div>

                <form onSubmit={handleSubmit} className="filter-form-shell">
                    <div className="filter-form">
                        <div className="form-group">
                            <label>Название</label>
                            <input
                                type="text"
                                name="name"
                                value={formData.name}
                                onChange={handleInputChange}
                                required
                                className="form-input"
                                placeholder="Например: Цвет"
                            />
                        </div>

                        <div className="form-group">
                            <label>Подкатегория</label>
                            <select
                                name="categoryId"
                                value={formData.categoryId !== undefined && formData.categoryId !== '' ? formData.categoryId : (formData.kategoryId || '')}
                                onChange={handleInputChange}
                                className="form-select"
                                required
                            >
                                <option value="" disabled>Выберите подкатегорию</option>
                                {legacyEditingCategory && (
                                    <option value={legacyEditingCategory.id}>
                                        {(legacyEditingCategory.name || '').trim()} (главная категория)
                                    </option>
                                )}
                                {groupedCategories.map((group) => (
                                    <optgroup key={group.id} label={group.label}>
                                        {group.items.map((category) => (
                                            <option key={category.id} value={category.id}>
                                                {(category.name || '').trim()}
                                            </option>
                                        ))}
                                    </optgroup>
                                ))}
                            </select>
                        </div>

                        <div className="form-group">
                            <label>Тип фильтра</label>
                            <select
                                name="buttonType"
                                value={formData.buttonType}
                                onChange={handleInputChange}
                                className="form-select"
                                required
                            >
                                {buttonTypeOptions.map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {formData.buttonType === 'number' && (
                            <div className="form-group">
                                <label>Единица измерения (суффикс)</label>
                                <input
                                    type="text"
                                    name="addition"
                                    value={formData.addition}
                                    onChange={handleInputChange}
                                    className="form-input"
                                    placeholder="Например: кг, см, Вт"
                                />
                            </div>
                        )}

                        <div className="form-group">
                            <label>Порядок</label>
                            <input
                                type="number"
                                name="filterIndex"
                                value={formData.filterIndex}
                                onChange={handleInputChange}
                                required
                                className="form-input"
                                placeholder="Порядок отображения"
                            />
                        </div>

                        <div className="modal-preview-box" aria-hidden="true">
                            <div className="modal-preview-caption">Как будет выглядеть на сайте</div>
                            <div className="modal-preview-card">
                                {formData.buttonType === 'check' && (
                                    <div className="mini-toggle-row">
                                        <span>{previewTitle}</span>
                                        <span className="mini-switch active">
                                            <span className="mini-switch-thumb" />
                                        </span>
                                    </div>
                                )}

                                {formData.buttonType === 'select' && (
                                    <>
                                        <div className="mini-title">{previewTitle}</div>
                                        <div className="mini-check-list">
                                            <div className="mini-check-row">
                                                <span className="mini-box checked">✓</span>
                                                <span>Вариант 1</span>
                                            </div>
                                            <div className="mini-check-row">
                                                <span className="mini-box" />
                                                <span>Вариант 2</span>
                                            </div>
                                        </div>
                                    </>
                                )}

                                {formData.buttonType === 'color' && (
                                    <>
                                        <div className="mini-title">{previewTitle}</div>
                                        <div className="mini-color-list">
                                            <div className="mini-color-row active">
                                                <span className="mini-dot" style={{ background: '#c79299' }} />
                                                <span>Пыльно-розовый</span>
                                            </div>
                                            <div className="mini-color-row">
                                                <span className="mini-dot" style={{ background: '#18181b' }} />
                                                <span>Чёрный</span>
                                            </div>
                                        </div>
                                    </>
                                )}

                                {formData.buttonType === 'number' && (
                                    <>
                                        <div className="mini-title">{previewNumberTitle}</div>
                                        <div className="mini-number-inputs">
                                            <span>от 10</span>
                                            <span>до 100</span>
                                        </div>
                                        <div className="mini-slider">
                                            <div className="mini-slider-fill" />
                                            <span className="mini-thumb left" />
                                            <span className="mini-thumb right" />
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="modal-actions">
                        <button type="button" onClick={confirmAndCloseModal} className="btn-cancel" disabled={isSaving}>
                            Отмена
                        </button>
                        {!editingFilter && (
                            <button
                                type="button"
                                onClick={handleSubmitWithoutClose}
                                className="btn-secondary"
                                disabled={isSaving}
                            >
                                Сохранить и добавить ещё
                            </button>
                        )}
                        <button type="submit" className="btn-primary" disabled={isSaving}>
                            {isSaving ? 'Сохранение...' : (editingFilter ? 'Сохранить' : 'Создать')}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );

    return ReactDOM.createPortal(modalContent, portalTarget || document.body);
};

export default FilterModal;
