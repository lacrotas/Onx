import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import ReactDOM from 'react-dom';
import { FiUploadCloud } from 'react-icons/fi';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  rectSortingStrategy
} from '@dnd-kit/sortable';

import {
  postCategory,
  fetchAllMainCategory,
  fetchAllKategory,
  updateCategory,
  deleteCategoryById
} from '../../../http/KategoryApi';
import SortableCard from './sortableCard/SortableCard';
import AdminPageHeader from '../shared/components/AdminPageHeader';
import SeoFieldsSection from '../shared/components/SeoFieldsSection';
import { generateUniqueAlias, generateMainCategorySeo } from '../shared/utils/seoGenerator';
import { useMinimizableModal } from '../shared/context/AdminMinimizedModalsContext';
import { useAdminFeedback } from '../shared/context/AdminFeedbackContext';
import { ModalWindowControls } from '../shared/components/ModalWindowControls';
import './MainCategoryTable.scss';

const serializeMainCategorySnapshot = (data) => JSON.stringify({
  name: data.name || '',
  imageUrl: data.imageUrl || '',
  hasFile: Boolean(data.imageFile),
  seo_title: data.seo_title || '',
  seo_desc: data.seo_desc || '',
  alias: data.alias || ''
});

const MainCategoryTable = ({ viewSwitcher }) => {
  const { showToast, confirm } = useAdminFeedback();

  const [categories, setCategories] = useState([]);
  const [allCategoriesList, setAllCategoriesList] = useState([]);
  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [formData, setFormData] = useState({ name: '', imageFile: null, imageUrl: '', seo_title: '', seo_desc: '', alias: '', parentId: 0 });
  const formDataRef = useRef(formData);
  formDataRef.current = formData;
  const initialSnapshotRef = useRef('');
  const [seoAutoSync, setSeoAutoSync] = useState({ alias: true, seo_title: true, seo_desc: true });

  const fileInputRef = useRef(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const loadCategories = useCallback(async () => {
    try {
      const [data, allCats] = await Promise.all([
        fetchAllMainCategory(),
        fetchAllKategory().catch(() => [])
      ]);
      const sorted = (Array.isArray(data) ? data : []).sort((a, b) => (a.gridItemIndex || 0) - (b.gridItemIndex || 0));
      setCategories(sorted);
      setAllCategoriesList(Array.isArray(allCats) ? allCats : []);
      setHasChanges(false);
    } catch (error) {
      console.error('Ошибка при загрузке категорий:', error);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const changeSize = (id, newSize) => {
    setCategories((prev) => prev.map((c) => (
      c.id === id ? { ...c, gridSpace: newSize } : c
    )));
    setHasChanges(true);
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setCategories((items) => {
      const oldIndex = items.findIndex((i) => i.id === active.id);
      const newIndex = items.findIndex((i) => i.id === over.id);
      const updatedArray = arrayMove(items, oldIndex, newIndex);
      return updatedArray.map((item, index) => ({ ...item, gridItemIndex: index }));
    });
    setHasChanges(true);
  };

  const handleApplyChanges = async () => {
    setIsSaving(true);
    try {
      const updatePromises = categories.map((cat) => {
        const fd = new FormData();
        fd.append('gridItemIndex', cat.gridItemIndex);
        fd.append('gridSpace', cat.gridSpace || 1);
        return updateCategory(cat.id, fd);
      });
      await Promise.all(updatePromises);
      setHasChanges(false);
      showToast({ message: 'Сетка главных категорий сохранена', type: 'success' });
    } catch (error) {
      console.error(error);
      showToast({ message: 'Ошибка при сохранении сетки', type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  const existingCategoryAliases = useMemo(() => {
    const pool = allCategoriesList.length > 0 ? allCategoriesList : categories;
    return pool
      .filter((c) => !editingCategory || c.id !== editingCategory.id)
      .map((c) => c.alias)
      .filter(Boolean);
  }, [allCategoriesList, categories, editingCategory]);

  const applyMainCategoryAutoSeo = (draftData, syncFlags) => {
    const next = { ...draftData };
    if (syncFlags.alias) {
      next.alias = generateUniqueAlias(next.name, existingCategoryAliases, { reservedSuffix: 'cat' });
    }
    if (syncFlags.seo_title || syncFlags.seo_desc) {
      const generated = generateMainCategorySeo({ name: next.name });
      if (syncFlags.seo_title) next.seo_title = generated.seo_title;
      if (syncFlags.seo_desc) next.seo_desc = generated.seo_desc;
    }
    return next;
  };

  const confirmAndCloseModal = async () => {
    if (serializeMainCategorySnapshot(formDataRef.current) === initialSnapshotRef.current) {
      setIsModalOpen(false);
      return;
    }
    const ok = await confirm({
      title: 'Закрыть без сохранения?',
      message: 'Несохранённые изменения в главной категории будут потеряны.',
      confirmText: 'Закрыть',
      cancelText: 'Остаться',
      variant: 'danger'
    });
    if (ok) {
      setIsModalOpen(false);
    }
  };

  const mainCategoryModalTitle = editingCategory
    ? `Редактирование: ${formData.name || editingCategory.name || 'Главная категория'}`
    : (formData.name ? `Новая главная категория: ${formData.name}` : 'Добавление главной категории');

  const refreshAliasesPool = useCallback(async () => {
    try {
      const allCats = await fetchAllKategory();
      setAllCategoriesList(Array.isArray(allCats) ? allCats : []);
    } catch (error) {
      console.error('Ошибка при обновлении списка категорий:', error);
    }
  }, []);

  const mainCategoryModalControl = useMinimizableModal({
    id: 'mainCategories',
    sectionId: 'mainCategories',
    sectionLabel: 'Главные категории',
    title: mainCategoryModalTitle,
    isOpen: isModalOpen,
    onClose: confirmAndCloseModal,
    onRestore: refreshAliasesPool
  });

  const toggleModal = (category = null) => {
    if (!mainCategoryModalControl.guardOpen()) return;
    if (category) {
      setEditingCategory(category);
      const filled = {
        name: category.name || '',
        imageFile: null,
        imageUrl: category.image ? `${process.env.REACT_APP_API_URL}static/images/${category.image}` : '',
        seo_title: category.seo_title || '',
        alias: category.alias || '',
        seo_desc: category.seo_desc || '',
        parentId: 0
      };
      setFormData(filled);
      initialSnapshotRef.current = serializeMainCategorySnapshot(filled);
      setSeoAutoSync({ alias: false, seo_title: false, seo_desc: false });
    } else {
      setEditingCategory(null);
      const blank = {
        name: '',
        imageFile: null,
        imageUrl: '',
        seo_title: '',
        alias: '',
        seo_desc: '',
        parentId: 0
      };
      setFormData(blank);
      initialSnapshotRef.current = serializeMainCategorySnapshot(blank);
      setSeoAutoSync({ alias: true, seo_title: true, seo_desc: true });
    }
    setIsModalOpen(true);
  };

  const handleNameChange = (e) => {
    const value = e.target.value;
    setFormData((prev) => {
      const next = { ...prev, name: value };
      if (!editingCategory) {
        return applyMainCategoryAutoSeo(next, seoAutoSync);
      }
      return next;
    });
  };

  const handleSeoFieldChange = (field, value) => {
    setSeoAutoSync((prev) => ({ ...prev, [field]: false }));
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleGenerateSeoField = (field) => {
    if (!editingCategory) {
      setSeoAutoSync((prev) => ({ ...prev, [field]: true }));
    }
    setFormData((prev) => applyMainCategoryAutoSeo(prev, {
      alias: field === 'alias',
      seo_title: field === 'seo_title',
      seo_desc: field === 'seo_desc'
    }));
  };

  const handleGenerateAllSeo = () => {
    const shouldGenerateAlias = !editingCategory || !String(editingCategory?.alias || formData.alias || '').trim();
    if (!editingCategory) {
      setSeoAutoSync({ alias: true, seo_title: true, seo_desc: true });
    }
    setFormData((prev) => applyMainCategoryAutoSeo(prev, {
      alias: shouldGenerateAlias,
      seo_title: true,
      seo_desc: true
    }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setFormData((prev) => ({
        ...prev,
        imageFile: file,
        imageUrl: URL.createObjectURL(file)
      }));
    }
  };

  const handleDelete = async (id) => {
    const target = categories.find((c) => c.id === id);
    const ok = await confirm({
      title: 'Удалить главную категорию?',
      message: target?.name
        ? `При удалении «${target.name}» удалятся все связанные подкатегории и товары.`
        : 'При удалении категории удалятся все связанные товары.',
      confirmText: 'Удалить',
      cancelText: 'Отмена',
      variant: 'danger'
    });
    if (!ok) return;

    try {
      await deleteCategoryById(id);
      loadCategories();
      showToast({ message: 'Главная категория удалена', type: 'success' });
    } catch (error) {
      console.error(error);
      showToast({ message: 'Ошибка при удалении категории', type: 'error' });
    }
  };

  const handleModalSubmit = async (e) => {
    if (e) e.preventDefault();
    const fd = new FormData();
    fd.append('name', formData.name);
    fd.append('seo_title', (formData.seo_title || '').trim());
    fd.append('seo_desc', (formData.seo_desc || '').trim());
    fd.append('alias', (formData.alias || '').trim());
    fd.append('parentId', 0);
    if (formData.imageFile) {
      fd.append('image', formData.imageFile);
    }

    try {
      const result = editingCategory
        ? await updateCategory(editingCategory.id, fd)
        : await postCategory(fd);
      if (!result) return;
      setIsModalOpen(false);
      loadCategories();
      showToast({
        message: editingCategory ? 'Главная категория обновлена' : 'Главная категория добавлена',
        type: 'success'
      });
    } catch (error) {
      console.error(error);
      showToast({ message: 'Ошибка при сохранении категории', type: 'error' });
    }
  };

  return (
    <div className="admin-page-container admin-category-editor">
      <AdminPageHeader
        title="Категории"
        titleExtra={viewSwitcher}
        count={categories.length}
        onAdd={() => toggleModal()}
        addButtonText="Добавить главную"
        hasChanges={hasChanges}
        isSaving={isSaving}
        onApplyChanges={handleApplyChanges}
        onCancelChanges={loadCategories}
      />

      <main className="content-container">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={categories.map((c) => c.id)} strategy={rectSortingStrategy}>
            <div className="catalog_section">
              {categories.map((cat) => (
                <SortableCard
                  key={cat.id}
                  cat={cat}
                  onChangeSize={changeSize}
                  onEdit={toggleModal}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      </main>

      {isModalOpen && !mainCategoryModalControl.isMinimized && ReactDOM.createPortal(
        <div className="modal-overlay" onClick={mainCategoryModalControl.minimize}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingCategory ? 'Редактирование главной категории' : 'Новая главная категория'}</h2>
              <ModalWindowControls
                onMinimize={mainCategoryModalControl.minimize}
                onClose={confirmAndCloseModal}
              />
            </div>

            <form onSubmit={handleModalSubmit} className="main-category-form-shell">
              <div className="main-category-form">
                <div className="form-group">
                  <label className="label">Название</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.name}
                    onChange={handleNameChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="label">Картинка</label>
                  <div className="image-upload-container" onClick={() => fileInputRef.current.click()}>
                    {formData.imageUrl ? (
                      <div className="image-preview-container">
                        <img src={formData.imageUrl} className="uploaded-image" alt="Preview" />
                        <div className="image-overlay"><span className="overlay-text">Изменить</span></div>
                      </div>
                    ) : (
                      <div className="image-placeholder">
                        <FiUploadCloud className="placeholder-icon" />
                        <span>Загрузить фото</span>
                      </div>
                    )}
                    <input
                      type="file"
                      ref={fileInputRef}
                      style={{ display: 'none' }}
                      onChange={handleFileChange}
                      accept="image/*"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <SeoFieldsSection
                    alias={formData.alias}
                    seoTitle={formData.seo_title}
                    seoDesc={formData.seo_desc}
                    onFieldChange={handleSeoFieldChange}
                    onGenerateField={handleGenerateSeoField}
                    onGenerateAll={handleGenerateAllSeo}
                    autoSync={seoAutoSync}
                    isEditing={Boolean(editingCategory)}
                    originalAlias={editingCategory?.alias || ''}
                    existingAliases={existingCategoryAliases}
                    urlPrefix="onx.by/"
                    aliasLabel="Название в URL"
                    aliasPlaceholder="например: fitnes-aksessuary"
                    aliasRequired
                    defaultCollapsed={true}
                  />
                </div>
              </div>

              <div className="modal-buttons">
                <button type="button" onClick={confirmAndCloseModal} className="cancel-button">
                  Отмена
                </button>
                <button type="submit" className="save-button">
                  {editingCategory ? 'Сохранить' : 'Добавить'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        mainCategoryModalControl.portalTarget || document.body
      )}
    </div>
  );
};

export default MainCategoryTable;
