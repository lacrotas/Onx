import React, { useState, useEffect, useRef, useMemo } from 'react';
import { fetchAllKategory, fetchAllMainCategory, postCategory, updateCategory, deleteCategoryById } from '../../../http/KategoryApi';
import AdminPageHeader from '../shared/components/AdminPageHeader';
import { AdminTable } from '../shared/components/AdminTable';
import CategoryTableRow from './components/categoryTableRow/CategoryTableRow';
import CategoryModal from './components/categoryModal/CategoryModal';
import './CategoryTable.scss';
import Loader from '../../../components/loader/Loader';
import { generateUniqueAlias, generateSubcategorySeo } from '../shared/utils/seoGenerator';
import { useMinimizableModal } from '../shared/context/AdminMinimizedModalsContext';
import { useAdminFeedback } from '../shared/context/AdminFeedbackContext';

const serializeCategorySnapshot = (data) => JSON.stringify({
    name: data.name || '',
    imageUrl: data.imageUrl || '',
    hasFile: Boolean(data.imageFile),
    parentId: String(data.parentId || data.mainKategoryId || ''),
    categoryIndex: String(data.categoryIndex ?? ''),
    seo_title: data.seo_title || '',
    seo_desc: data.seo_desc || '',
    alias: data.alias || ''
});

const CategoryTable = ({ viewSwitcher }) => {
    const { showToast, confirm } = useAdminFeedback();

    const [categories, setCategories] = useState([]);
    const [filteredCategories, setFilteredCategories] = useState([]);
    const [mainCategories, setMainCategories] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');

    const [selectedFilterMainCategory, setSelectedFilterMainCategory] = useState('');
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'ascending' });

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState(null);
    const [formData, setFormData] = useState({
        name: '',
        imageFile: null,
        imageUrl: '',
        parentId: '',
        mainKategoryId: '',
        categoryIndex: '',
        seo_desc: '',
        seo_title: '',
        alias: ''
    });
    const formDataRef = useRef(formData);
    formDataRef.current = formData;
    const initialSnapshotRef = useRef('');
    const fileInputRef = useRef(null);

    const [isSaving, setIsSaving] = useState(false);
    const [isInitialLoading, setIsInitialLoading] = useState(true);
    const [seoAutoSync, setSeoAutoSync] = useState({
        alias: true,
        seo_title: true,
        seo_desc: true
    });

    useEffect(() => {
        Promise.all([loadCategories(), loadMainCategories()]).finally(() => {
            setIsInitialLoading(false);
        });
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const getMainCategoryName = (parentId) => {
        const mainCat = mainCategories.find((cat) => String(cat.id) === String(parentId));
        return mainCat ? mainCat.name : 'Не указана';
    };

    useEffect(() => {
        let result = categories.filter((category) => {
            const matchesSearch = (category.name || '').toLowerCase().includes(searchTerm.toLowerCase());
            const catParent = category.parentId !== undefined ? category.parentId : category.mainKategoryId;
            const matchesMainCategory = selectedFilterMainCategory === '' || String(catParent) === String(selectedFilterMainCategory);

            return matchesSearch && matchesMainCategory;
        });

        if (sortConfig.key) {
            result = [...result].sort((a, b) => {
                if (sortConfig.key === 'categoryIndex') {
                    const aVal = parseInt(a.categoryIndex ?? a.kategoryIndex, 10) || 0;
                    const bVal = parseInt(b.categoryIndex ?? b.kategoryIndex, 10) || 0;
                    return sortConfig.direction === 'ascending' ? aVal - bVal : bVal - aVal;
                }

                const aValue = sortConfig.key === 'parentId'
                    ? getMainCategoryName(a.parentId)
                    : (a[sortConfig.key] || '');
                const bValue = sortConfig.key === 'parentId'
                    ? getMainCategoryName(b.parentId)
                    : (b[sortConfig.key] || '');

                const diff = String(aValue).localeCompare(String(bValue), 'ru', { sensitivity: 'base', numeric: true });
                return sortConfig.direction === 'ascending' ? diff : -diff;
            });
        }

        setFilteredCategories(result);
    }, [searchTerm, selectedFilterMainCategory, categories, sortConfig, mainCategories]); // eslint-disable-line react-hooks/exhaustive-deps

    const loadCategories = async () => {
        try {
            const data = await fetchAllKategory();
            setCategories(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Error loading categories:', error);
            setCategories([]);
        }
    };

    const loadMainCategories = async (options = {}) => {
        try {
            const data = await fetchAllMainCategory();
            const safeData = Array.isArray(data) ? data : [];
            setMainCategories(safeData);
            if (!options.preserveForm && safeData.length > 0 && !editingCategory) {
                setFormData((prev) => {
                    if (prev.parentId) return prev;
                    return {
                        ...prev,
                        parentId: safeData[0].id,
                        mainKategoryId: safeData[0].id
                    };
                });
            }
        } catch (error) {
            console.error('Error loading main categories:', error);
            setMainCategories([]);
        }
    };

    const requestSort = (key) => {
        let direction = 'ascending';
        if (sortConfig.key === key && sortConfig.direction === 'ascending') {
            direction = 'descending';
        }
        setSortConfig({ key, direction });
    };

    const getSortIndicator = (key) => {
        if (sortConfig.key !== key) return null;
        return sortConfig.direction === 'ascending' ? ' ▲' : ' ▼';
    };

    const handleSearch = (e) => {
        setSearchTerm(e.target.value);
    };

    const handleFilterMainCategoryChange = (e) => {
        setSelectedFilterMainCategory(e.target.value);
    };

    const handleInlineIndexCommit = async (category, nextIndex) => {
        const prevValue = category.categoryIndex ?? category.kategoryIndex ?? 0;
        const parsed = nextIndex === '' ? 0 : parseInt(nextIndex, 10);
        const safeNext = isNaN(parsed) ? 0 : parsed;

        setCategories((prev) => prev.map((c) => (
            c.id === category.id ? { ...c, categoryIndex: safeNext } : c
        )));

        try {
            const fd = new FormData();
            fd.append('categoryIndex', safeNext);
            await updateCategory(category.id, fd);
            showToast({ message: `Индекс «${category.name}» обновлён`, type: 'success', duration: 2200 });
        } catch (error) {
            console.error(error);
            setCategories((prev) => prev.map((c) => (
                c.id === category.id ? { ...c, categoryIndex: prevValue } : c
            )));
            showToast({ message: 'Не удалось обновить индекс', type: 'error' });
        }
    };

    const existingCategoryAliases = useMemo(() => (
        categories
            .filter((c) => !editingCategory || c.id !== editingCategory.id)
            .map((c) => c.alias)
            .filter(Boolean)
    ), [categories, editingCategory]);

    const applyCategoryAutoSeo = (draftData, syncFlags) => {
        const next = { ...draftData };
        const parentId = next.parentId || next.mainKategoryId;
        const mainCat = mainCategories.find((m) => String(m.id) === String(parentId));
        const mainCategoryName = mainCat ? (mainCat.name || '').trim() : '';

        if (syncFlags.alias) {
            next.alias = generateUniqueAlias(next.name, existingCategoryAliases, { reservedSuffix: 'cat' });
        }
        if (syncFlags.seo_title || syncFlags.seo_desc) {
            const generated = generateSubcategorySeo({
                name: next.name,
                mainCategoryName
            });
            if (syncFlags.seo_title) next.seo_title = generated.seo_title;
            if (syncFlags.seo_desc) next.seo_desc = generated.seo_desc;
        }
        return next;
    };

    const openAddModal = () => {
        if (!categoryModalControl.guardOpen()) return;
        setEditingCategory(null);
        const defaultParent = mainCategories.length > 0 ? mainCategories[0].id : '';
        const blank = {
            name: '',
            imageFile: null,
            seo_title: '',
            alias: '',
            seo_desc: '',
            imageUrl: '',
            parentId: defaultParent,
            mainKategoryId: defaultParent,
            categoryIndex: ''
        };
        setFormData(blank);
        initialSnapshotRef.current = serializeCategorySnapshot(blank);
        setSeoAutoSync({ alias: true, seo_title: true, seo_desc: true });
        setIsModalOpen(true);
    };

    const openEditModal = (category) => {
        if (!categoryModalControl.guardOpen()) return;
        setEditingCategory(category);
        const currentParent = category.parentId !== undefined ? category.parentId : (category.mainKategoryId || '');
        const filled = {
            name: category.name || '',
            imageFile: null,
            seo_title: category.seo_title || '',
            alias: category.alias || '',
            seo_desc: category.seo_desc || '',
            imageUrl: category.image ? `${process.env.REACT_APP_API_URL}static/images/${category.image}` : '',
            parentId: currentParent,
            mainKategoryId: currentParent,
            categoryIndex: category.categoryIndex ?? category.kategoryIndex ?? ''
        };
        setFormData(filled);
        initialSnapshotRef.current = serializeCategorySnapshot(filled);
        setSeoAutoSync({ alias: false, seo_title: false, seo_desc: false });
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingCategory(null);
    };

    const confirmAndCloseModal = async () => {
        if (serializeCategorySnapshot(formDataRef.current) === initialSnapshotRef.current) {
            closeModal();
            return;
        }
        const ok = await confirm({
            title: 'Закрыть без сохранения?',
            message: 'Несохранённые изменения в категории будут потеряны.',
            confirmText: 'Закрыть',
            cancelText: 'Остаться',
            variant: 'danger'
        });
        if (ok) closeModal();
    };

    const categoryModalTitle = editingCategory
        ? `Редактирование: ${formData.name || editingCategory.name || 'Категория'}`
        : (formData.name ? `Новая категория: ${formData.name}` : 'Добавление категории');

    const categoryModalControl = useMinimizableModal({
        id: 'categories',
        sectionId: 'categories',
        sectionLabel: 'Категории',
        title: categoryModalTitle,
        isOpen: isModalOpen,
        onClose: confirmAndCloseModal,
        onRestore: () => loadMainCategories({ preserveForm: true })
    });

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => {
            const next = {
                ...prev,
                [name]: value,
                ...(name === 'parentId' ? { mainKategoryId: value } : {}),
                ...(name === 'mainKategoryId' ? { parentId: value } : {})
            };

            if (!editingCategory && (name === 'name' || name === 'parentId' || name === 'mainKategoryId')) {
                return applyCategoryAutoSeo(next, {
                    alias: name === 'name' ? seoAutoSync.alias : false,
                    seo_title: seoAutoSync.seo_title,
                    seo_desc: seoAutoSync.seo_desc
                });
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
        setFormData((prev) => applyCategoryAutoSeo(prev, {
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
        setFormData((prev) => applyCategoryAutoSeo(prev, {
            alias: shouldGenerateAlias,
            seo_title: true,
            seo_desc: true
        }));
    };

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                setFormData((prev) => ({
                    ...prev,
                    imageFile: file,
                    imageUrl: event.target.result
                }));
            };
            reader.readAsDataURL(file);
        }
    };

    const triggerFileInput = () => {
        fileInputRef.current?.click();
    };

    const buildCategoryFormData = () => {
        const myFormData = new FormData();
        myFormData.append('seo_title', (formData.seo_title || '').trim());
        myFormData.append('alias', (formData.alias || '').trim());
        myFormData.append('seo_desc', (formData.seo_desc || '').trim());
        myFormData.append('name', formData.name || '');
        if (formData.imageFile) {
            myFormData.append('image', formData.imageFile);
        }
        if (formData.categoryIndex !== undefined && formData.categoryIndex !== '') {
            myFormData.append('categoryIndex', formData.categoryIndex);
        }
        const pId = formData.parentId || formData.mainKategoryId || 0;
        myFormData.append('parentId', pId);
        myFormData.append('mainKategoryId', pId);
        return myFormData;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const myFormData = buildCategoryFormData();
            const result = editingCategory
                ? await updateCategory(editingCategory.id, myFormData)
                : await postCategory(myFormData);
            if (!result) return;

            closeModal();
            await loadCategories();
            showToast({
                message: editingCategory ? 'Категория обновлена' : 'Категория добавлена',
                type: 'success'
            });
        } catch (error) {
            console.error(error);
            showToast({ message: 'Ошибка при сохранении категории', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleSubmitWithoutClose = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const myFormData = buildCategoryFormData();
            const result = editingCategory
                ? await updateCategory(editingCategory.id, myFormData)
                : await postCategory(myFormData);
            if (!result) return;

            await loadCategories();
            initialSnapshotRef.current = serializeCategorySnapshot(formDataRef.current);
            showToast({ message: 'Категория добавлена', type: 'success' });
        } catch (error) {
            console.error(error);
            showToast({ message: 'Ошибка при сохранении категории', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (id) => {
        const target = categories.find((c) => c.id === id);
        const ok = await confirm({
            title: 'Удалить категорию?',
            message: target?.name
                ? `Категория «${target.name}» будет удалена.`
                : 'Вы уверены, что хотите удалить эту категорию?',
            confirmText: 'Удалить',
            cancelText: 'Отмена',
            variant: 'danger'
        });
        if (!ok) return;

        setIsSaving(true);
        try {
            await deleteCategoryById(id);
            await loadCategories();
            showToast({ message: 'Категория удалена', type: 'success' });
        } catch (error) {
            console.error(error);
            showToast({ message: 'Ошибка при удалении категории', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    const subCategories = filteredCategories.filter((c) => Number(c.parentId) !== 0);

    const selectedMainCatAlias = mainCategories.find(
        (m) => String(m.id) === String(formData.parentId || formData.mainKategoryId)
    )?.alias;
    const subcatUrlPrefix = selectedMainCatAlias ? `onx.by/${selectedMainCatAlias}/` : 'onx.by/';

    const COLUMNS = [
        { label: 'Название', sortKey: 'name' },
        { label: 'Картинка', width: '84px' },
        { label: 'Главная категория', sortKey: 'parentId' },
        { label: 'Индекс', sortKey: 'categoryIndex', width: '116px' },
        { label: 'Действия', align: 'right', width: '96px' }
    ];

    return (
        <div className="admin-page-container admin-category-editor">
            <AdminPageHeader
                title="Категории"
                titleExtra={viewSwitcher}
                count={subCategories.length}
                searchTerm={searchTerm}
                onSearch={handleSearch}
                searchPlaceholder="Поиск подкатегории..."
                onAdd={openAddModal}
                addButtonText="Добавить подкатегорию"
            >
                <select
                    value={selectedFilterMainCategory}
                    onChange={handleFilterMainCategoryChange}
                    className="admin-form-select"
                    aria-label="Фильтр по главной категории"
                >
                    <option value="">Все главные категории</option>
                    {mainCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                </select>
            </AdminPageHeader>

            <AdminTable
                columns={COLUMNS}
                data={subCategories}
                sortConfig={sortConfig}
                onSort={requestSort}
                getSortIndicator={getSortIndicator}
                isLoading={isInitialLoading}
                emptyMessage="Подкатегории не найдены"
                renderRow={(category) => (
                    <CategoryTableRow
                        key={category.id}
                        category={category}
                        getMainCategoryName={getMainCategoryName}
                        onInlineIndexCommit={handleInlineIndexCommit}
                        openEditModal={openEditModal}
                        handleDelete={handleDelete}
                    />
                )}
            />

            <CategoryModal
                isModalOpen={isModalOpen}
                isMinimized={categoryModalControl.isMinimized}
                onMinimize={categoryModalControl.minimize}
                portalTarget={categoryModalControl.portalTarget}
                confirmAndCloseModal={confirmAndCloseModal}
                editingCategory={editingCategory}
                formData={formData}
                handleInputChange={handleInputChange}
                handleSubmit={handleSubmit}
                handleSubmitWithoutClose={handleSubmitWithoutClose}
                mainCategories={mainCategories}
                getMainCategoryName={getMainCategoryName}
                triggerFileInput={triggerFileInput}
                fileInputRef={fileInputRef}
                handleFileChange={handleFileChange}
                seoAutoSync={seoAutoSync}
                existingAliases={existingCategoryAliases}
                urlPrefix={subcatUrlPrefix}
                onSeoFieldChange={handleSeoFieldChange}
                onGenerateSeoField={handleGenerateSeoField}
                onGenerateAllSeo={handleGenerateAllSeo}
            />

            <Loader isVisible={isSaving} text="Сохранение..." />
        </div>
    );
};

export default CategoryTable;
