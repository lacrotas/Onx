import React from 'react';
import ReactDOM from 'react-dom';
import { FiUploadCloud } from 'react-icons/fi';
import SeoFieldsSection from '../../../shared/components/SeoFieldsSection';
import { ModalWindowControls } from '../../../shared/components/ModalWindowControls';
import './CategoryModal.scss';

const CategoryModal = ({
    isModalOpen,
    isMinimized = false,
    onMinimize,
    portalTarget,
    confirmAndCloseModal,
    editingCategory,
    formData,
    handleInputChange,
    handleSubmit,
    handleSubmitWithoutClose,
    mainCategories,
    getMainCategoryName,
    triggerFileInput,
    fileInputRef,
    handleFileChange,
    seoAutoSync,
    existingAliases,
    urlPrefix,
    onSeoFieldChange,
    onGenerateSeoField,
    onGenerateAllSeo
}) => {
    if (!isModalOpen || isMinimized) return null;

    const modalContent = (
        <div className="modal-overlay" onClick={onMinimize || confirmAndCloseModal}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>{editingCategory ? 'Редактирование категории' : 'Новая подкатегория'}</h2>
                    <ModalWindowControls onMinimize={onMinimize} onClose={confirmAndCloseModal} />
                </div>

                <form onSubmit={handleSubmit} className="category-form-shell">
                    <div className="category-form">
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

                        {!editingCategory && mainCategories.length > 0 && (
                            <div className="form-group">
                                <label>Главная категория</label>
                                <select
                                    name="parentId"
                                    value={formData.parentId ?? formData.mainKategoryId ?? ''}
                                    onChange={handleInputChange}
                                    className="form-select"
                                    required
                                >
                                    <option value="">Выберите...</option>
                                    {mainCategories.map((mainCat) => (
                                        <option key={mainCat.id} value={mainCat.id}>{mainCat.name}</option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {editingCategory && (
                            <div className="form-group">
                                <label>Главная категория</label>
                                <div className="form-static">
                                    {getMainCategoryName(editingCategory.parentId)}
                                </div>
                            </div>
                        )}

                        <div className="form-group">
                            <label>Картинка</label>
                            <div className="image-upload-container" onClick={triggerFileInput}>
                                {formData.imageUrl ? (
                                    <div className="image-preview-container">
                                        <img src={formData.imageUrl} className="uploaded-image" alt="Preview" />
                                        <div className="image-overlay">
                                            <span className="overlay-text">Изменить</span>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="image-placeholder">
                                        <FiUploadCloud className="placeholder-icon" />
                                        <span>Загрузить изображение</span>
                                    </div>
                                )}
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    onChange={handleFileChange}
                                    accept="image/*"
                                    style={{ display: 'none' }}
                                />
                            </div>
                        </div>

                        <div className="form-group">
                            <label>Порядок отображения</label>
                            <input
                                type="text"
                                name="categoryIndex"
                                value={formData.categoryIndex}
                                onChange={handleInputChange}
                                required
                                className="form-input"
                            />
                        </div>

                        <div className="form-group">
                            <SeoFieldsSection
                                alias={formData.alias}
                                seoTitle={formData.seo_title}
                                seoDesc={formData.seo_desc}
                                onFieldChange={onSeoFieldChange}
                                onGenerateField={onGenerateSeoField}
                                onGenerateAll={onGenerateAllSeo}
                                autoSync={seoAutoSync}
                                isEditing={Boolean(editingCategory)}
                                originalAlias={editingCategory?.alias || ''}
                                existingAliases={existingAliases}
                                urlPrefix={urlPrefix}
                                aliasLabel="Ссылка в URL"
                                aliasPlaceholder="например: silovye-ramy"
                                aliasRequired
                                defaultCollapsed={true}
                            />
                        </div>
                    </div>

                    <div className="modal-actions">
                        <button type="button" onClick={confirmAndCloseModal} className="btn-cancel">
                            Отмена
                        </button>
                        {!editingCategory && (
                            <button type="button" onClick={handleSubmitWithoutClose} className="btn-secondary">
                                Сохранить и добавить ещё
                            </button>
                        )}
                        <button type="submit" className="btn-primary">
                            {editingCategory ? 'Сохранить' : 'Добавить'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );

    return ReactDOM.createPortal(modalContent, portalTarget || document.body);
};

export default CategoryModal;
