import React from 'react';
import ReactDOM from 'react-dom';
import { ModalWindowControls } from '../../../shared/components/ModalWindowControls';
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
    categories,
    buttonTypeOptions
}) => {
    if (!isModalOpen || isMinimized) return null;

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
                            <label>Категория</label>
                            <select
                                name="categoryId"
                                value={formData.categoryId !== undefined && formData.categoryId !== '' ? formData.categoryId : (formData.kategoryId || '')}
                                onChange={handleInputChange}
                                className="form-select"
                                required
                            >
                                <option value="" disabled>Выберите категорию</option>
                                {categories.map((category) => (
                                    <option key={category.id} value={category.id}>
                                        {category.name}
                                    </option>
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
                    </div>

                    <div className="modal-actions">
                        <button type="button" onClick={confirmAndCloseModal} className="btn-cancel">
                            Отмена
                        </button>
                        {!editingFilter && (
                            <button type="button" onClick={handleSubmitWithoutClose} className="btn-secondary">
                                Сохранить и добавить ещё
                            </button>
                        )}
                        <button type="submit" className="btn-primary">
                            {editingFilter ? 'Сохранить' : 'Создать'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );

    return ReactDOM.createPortal(modalContent, portalTarget || document.body);
};

export default FilterModal;
