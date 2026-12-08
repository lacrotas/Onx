import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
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
import "./MainCategoryTable.scss";

const MainCategoryTable = () => {
  const [categories, setCategories] = useState([]);
  const [allCategoriesList, setAllCategoriesList] = useState([]);
  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [formData, setFormData] = useState({ name: '', imageFile: null, imageUrl: '', seo_title: '', seo_desc: '', alias: '', parentId: 0});
  const [seoAutoSync, setSeoAutoSync] = useState({ alias: true, seo_title: true, seo_desc: true });

  const fileInputRef = useRef(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const loadCategories = useCallback(async () => {
    try {
      const [data, allCats] = await Promise.all([
        fetchAllMainCategory(),
        fetchAllKategory().catch(() => [])
      ]);
      const sorted = data.sort((a, b) => (a.gridItemIndex || 0) - (b.gridItemIndex || 0));
      setCategories(sorted);
      setAllCategoriesList(Array.isArray(allCats) ? allCats : []);
      setHasChanges(false);
    } catch (error) {
      console.error("Ошибка при загрузке категорий:", error);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const changeSize = (id, newSize) => {
    setCategories(prev => prev.map(c => {
      if (c.id === id) {
        return { ...c, gridSpace: newSize };
      }
      return c;
    }));
    setHasChanges(true);
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setCategories((items) => {
      const oldIndex = items.findIndex(i => i.id === active.id);
      const newIndex = items.findIndex(i => i.id === over.id);
      const updatedArray = arrayMove(items, oldIndex, newIndex);
      return updatedArray.map((item, index) => ({ ...item, gridItemIndex: index }));
    });
    setHasChanges(true);
  };

  const handleApplyChanges = async () => {
    setIsSaving(true);
    try {
      const updatePromises = categories.map(cat => {
        const fd = new FormData();
        fd.append("gridItemIndex", cat.gridItemIndex);
        fd.append("gridSpace", cat.gridSpace || 1);
        return updateCategory(cat.id, fd);
      });
      await Promise.all(updatePromises);
      setHasChanges(false);
      setTimeout(() => { alert("Изменения сетки применены успешно!") }, 200);
    } catch (error) {
      console.error(error);
      alert("Ошибка при сохранении сетки");
    } finally {
      setIsSaving(false);
    }
  };

  const existingCategoryAliases = useMemo(() => {
    const pool = allCategoriesList.length > 0 ? allCategoriesList : categories;
    return pool
      .filter(c => !editingCategory || c.id !== editingCategory.id)
      .map(c => c.alias)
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

  const toggleModal = (category = null) => {
    if (category) {
      setEditingCategory(category);
      setFormData({
        name: category.name || '',
        imageFile: null,
        imageUrl: `${process.env.REACT_APP_API_URL}static/images/${category.image}`,
        seo_title: category.seo_title || '',
        alias: category.alias || '',
        seo_desc: category.seo_desc || '',
        parentId: 0,
      });
      setSeoAutoSync({ alias: false, seo_title: false, seo_desc: false });
    } else {
      setEditingCategory(null);
      setFormData({ name: '', imageFile: null, imageUrl: '', 
        seo_title: '',
        alias: '',
        seo_desc: '',
        parentId: 0,
      });
      setSeoAutoSync({ alias: true, seo_title: true, seo_desc: true });
    }
    setIsModalOpen(!isModalOpen);
  };

  const handleNameChange = (e) => {
    const value = e.target.value;
    setFormData(prev => {
      const next = { ...prev, name: value };
      if (!editingCategory) {
        return applyMainCategoryAutoSeo(next, seoAutoSync);
      }
      return next;
    });
  };

  const handleSeoFieldChange = (field, value) => {
    setSeoAutoSync(prev => ({ ...prev, [field]: false }));
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleGenerateSeoField = (field) => {
    if (!editingCategory) {
      setSeoAutoSync(prev => ({ ...prev, [field]: true }));
    }
    setFormData(prev => applyMainCategoryAutoSeo(prev, {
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
    setFormData(prev => applyMainCategoryAutoSeo(prev, {
      alias: shouldGenerateAlias,
      seo_title: true,
      seo_desc: true
    }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setFormData(prev => ({
        ...prev,
        imageFile: file,
        imageUrl: URL.createObjectURL(file)
      }));
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('При удалении категории удалятся все связанные товары. Продолжить?')) {
      try {
        await deleteCategoryById(id);
        loadCategories();
      } catch (error) {
        console.error(error);
        alert("Ошибка при удалении");
      }
    }
  };

  const handleModalSubmit = async (e) => {
    if (e) e.preventDefault();
    const fd = new FormData();
    fd.append("name", formData.name);
    fd.append("seo_title", (formData.seo_title || '').trim());
    fd.append("seo_desc", (formData.seo_desc || '').trim());
    fd.append("alias", (formData.alias || '').trim());
    fd.append("parentId", 0);
    if (formData.imageFile) {
      fd.append("image", formData.imageFile);
    }

    try {
      const result = editingCategory
        ? await updateCategory(editingCategory.id, fd)
        : await postCategory(fd);
      if (!result) return;
      setIsModalOpen(false);
      loadCategories();
    } catch (error) {
      console.error(error);
      alert("Ошибка при сохранении данных категории");
    }
  };

  return (
    <div className="admin-page-container admin-category-editor">
      <AdminPageHeader
        title="Главные категории"
        count={categories.length}
        onAdd={() => toggleModal()}
        addButtonText="Добавить категорию"
        hasChanges={hasChanges}
        isSaving={isSaving}
        onApplyChanges={handleApplyChanges}
        onCancelChanges={loadCategories}
      />

      <main className="content-container">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={categories.map(c => c.id)} strategy={rectSortingStrategy}>
            <div className="catalog_section">
              {categories.map(cat => (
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

      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <h2 className="my_h2">{editingCategory ? 'Редактирование' : 'Добавление'}</h2>
            <form onSubmit={handleModalSubmit}>
              <div className="form-group">
                <label className="label my_p">Название:</label>
                <input
                  type="text"
                  className="form-input my_p"
                  value={formData.name}
                  onChange={handleNameChange}
                  required
                />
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
                  aliasLabel="Название в url"
                  aliasPlaceholder="например: fitnes-aksessuary"
                  aliasRequired
                />
              </div>
              <div className="form-group">
                <label className="label my_p">Картинка:</label>
                <div className="image-upload-container" onClick={() => fileInputRef.current.click()}>
                  {formData.imageUrl ? (
                    <div className="image-preview-container">
                      <img src={formData.imageUrl} className="uploaded-image" alt="Preview" />
                      <div className="image-overlay"><span className="overlay-text my_p">поменять</span></div>
                    </div>
                  ) : (
                    <div className="image-placeholder">
                      <div className="placeholder-icon my_h1">📁</div>
                      <span className="my_p">Загрузить фото</span>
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

              <div className="modal-buttons">
                <button type="button" onClick={() => setIsModalOpen(false)} className="cancel-button my_p">Отмена</button>
                <button type="submit" className="save-button my_p">
                  {editingCategory ? 'Обновить' : 'Добавить'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MainCategoryTable;