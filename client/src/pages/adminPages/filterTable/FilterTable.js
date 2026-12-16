import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
    DndContext,
    closestCenter,
    PointerSensor,
    KeyboardSensor,
    useSensor,
    useSensors
} from '@dnd-kit/core';
import {
    SortableContext,
    rectSortingStrategy,
    sortableKeyboardCoordinates,
    arrayMove
} from '@dnd-kit/sortable';
import { FiChevronDown, FiChevronRight, FiPlus, FiEye } from 'react-icons/fi';
import {
    fetchAllFiltersWithStats,
    postFilterForKategory,
    updateFilter,
    deleteFilter,
    reorderFilters
} from '../../../http/filterApi';
import { fetchAllKategory } from '../../../http/KategoryApi';
import AdminPageHeader from '../shared/components/AdminPageHeader';
import FilterCard from './components/filterCard/FilterCard';
import FilterModal from './components/filterModal/FilterModal';
import FilterPreview from './components/filterPreview/FilterPreview';
import Loader from '../../../components/loader/Loader';
import { useMinimizableModal } from '../shared/context/AdminMinimizedModalsContext';
import { useAdminFeedback } from '../shared/context/AdminFeedbackContext';
import './FilterTable.scss';

const compareRu = (a, b) => String(a || '').trim().localeCompare(String(b || '').trim(), 'ru', { sensitivity: 'base' });

const serializeFilterSnapshot = (data) => JSON.stringify({
    name: data.name || '',
    categoryId: String(data.categoryId || data.kategoryId || ''),
    buttonType: data.buttonType || 'check',
    addition: data.addition || '',
    filterIndex: String(data.filterIndex ?? '')
});

const STORAGE_KEY_SELECTED_CAT = 'onx_admin_selected_filter_category';
const ALL_CATEGORIES_VALUE = '__all__';

const readStoredCategory = () => {
    try {
        return localStorage.getItem(STORAGE_KEY_SELECTED_CAT) || '';
    } catch {
        return '';
    }
};

const writeStoredCategory = (value) => {
    try {
        if (value) {
            localStorage.setItem(STORAGE_KEY_SELECTED_CAT, String(value));
        }
    } catch {
        // Ignore storage errors
    }
};

const getFilterCatId = (filter) => (
    filter.categoryId !== undefined && filter.categoryId !== null
        ? filter.categoryId
        : filter.kategoryId
);

const FilterTable = () => {
    const { showToast, confirm } = useAdminFeedback();

    const [filters, setFilters] = useState([]);
    const [categories, setCategories] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedFilterCategory, setSelectedFilterCategory] = useState(() => readStoredCategory());
    const [collapsedCategories, setCollapsedCategories] = useState({});
    const [draftValuesById, setDraftValuesById] = useState({});
    const [draftColorMapsById, setDraftColorMapsById] = useState({});

    const [isSaving, setIsSaving] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingFilter, setEditingFilter] = useState(null);
    const [formData, setFormData] = useState({
        name: '',
        categoryId: '',
        kategoryId: '',
        buttonType: 'check',
        addition: '',
        filterIndex: ''
    });
    const formDataRef = useRef(formData);
    formDataRef.current = formData;
    const initialSnapshotRef = useRef('');

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    useEffect(() => {
        const init = async () => {
            const loadedFilters = await loadFilters();
            await loadCategories({ loadedFilters });
        };
        init();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const loadFilters = async ({ silent = false } = {}) => {
        try {
            const data = await fetchAllFiltersWithStats();
            const sortedData = (Array.isArray(data) ? data : []).sort(
                (a, b) => (Number(a.filterIndex) || 0) - (Number(b.filterIndex) || 0) || (a.id - b.id)
            );
            setFilters(sortedData);
            return sortedData;
        } catch (error) {
            console.error('Error loading filters:', error);
            if (!silent) {
                showToast({ message: 'Не удалось загрузить фильтры', type: 'error' });
            }
            return [];
        }
    };

    const loadCategories = async (options = {}) => {
        try {
            const data = await fetchAllKategory();
            const safeData = Array.isArray(data) ? data : [];
            setCategories(safeData);

            const subs = safeData
                .filter((cat) => Number(cat.parentId) > 0)
                .sort((a, b) => compareRu(a.name, b.name));

            const firstSubCategory = subs[0];

            if (!options.preserveForm && subs.length > 0) {
                setSelectedFilterCategory((prev) => {
                    if (prev === ALL_CATEGORIES_VALUE) return prev;
                    if (prev && subs.some((s) => String(s.id) === String(prev))) {
                        return String(prev);
                    }
                    const currentFilters = options.loadedFilters || filters;
                    const subWithFilters = subs.find((s) =>
                        currentFilters.some((f) => String(getFilterCatId(f)) === String(s.id))
                    );
                    const initial = String((subWithFilters || firstSubCategory).id);
                    writeStoredCategory(initial);
                    return initial;
                });
            }

            if (!options.preserveForm && firstSubCategory && !editingFilter) {
                setFormData((prev) => {
                    if (prev.categoryId || prev.kategoryId) return prev;
                    return {
                        ...prev,
                        categoryId: firstSubCategory.id,
                        kategoryId: firstSubCategory.id
                    };
                });
            }
        } catch (error) {
            console.error('Error loading categories:', error);
        }
    };

    const { groupedCategories, subCategoriesFlat, legacyEditingCategory } = useMemo(() => {
        const mains = categories
            .filter((cat) => !cat.parentId || Number(cat.parentId) === 0)
            .sort((a, b) => compareRu(a.name, b.name));

        const subs = categories
            .filter((cat) => Number(cat.parentId) > 0)
            .sort((a, b) => compareRu(a.name, b.name));

        const subsByParent = new Map();
        const orphanSubs = [];
        const mainIds = new Set(mains.map((m) => String(m.id)));

        subs.forEach((sub) => {
            const pKey = String(sub.parentId);
            if (mainIds.has(pKey)) {
                if (!subsByParent.has(pKey)) subsByParent.set(pKey, []);
                subsByParent.get(pKey).push(sub);
            } else {
                orphanSubs.push(sub);
            }
        });

        const groups = [];
        mains.forEach((main) => {
            const children = subsByParent.get(String(main.id)) || [];
            if (children.length > 0) {
                groups.push({
                    id: main.id,
                    label: (main.name || '').trim(),
                    items: children
                });
            }
        });
        if (orphanSubs.length > 0) {
            groups.push({
                id: 'other',
                label: 'Прочие подкатегории',
                items: orphanSubs
            });
        }

        const editingCatId = formData.categoryId || formData.kategoryId;
        const legacyCat = editingFilter && editingCatId
            ? categories.find((c) => String(c.id) === String(editingCatId) && (!c.parentId || Number(c.parentId) === 0))
            : null;

        return {
            groupedCategories: groups,
            subCategoriesFlat: subs,
            legacyEditingCategory: legacyCat
        };
    }, [categories, editingFilter, formData.categoryId, formData.kategoryId]);

    const handleSearch = (e) => {
        setSearchTerm(e.target.value);
    };

    const selectFilterCategory = (nextValue) => {
        const strVal = String(nextValue || '');
        setSelectedFilterCategory(strVal);
        setDraftValuesById({});
        setDraftColorMapsById({});
        writeStoredCategory(strVal);
    };

    const handleFilterCategoryChange = (e) => {
        selectFilterCategory(e.target.value);
    };

    const handleDraftValuesChange = useMemo(() => (filterId, values) => {
        setDraftValuesById((prev) => {
            if (values === null) {
                if (!(filterId in prev)) return prev;
                const next = { ...prev };
                delete next[filterId];
                return next;
            }
            if (JSON.stringify(prev[filterId]) === JSON.stringify(values)) {
                return prev;
            }
            return { ...prev, [filterId]: values };
        });
    }, []);

    const handleDraftColorMapChange = useMemo(() => (filterId, colorMap) => {
        setDraftColorMapsById((prev) => {
            if (colorMap === null) {
                if (!(filterId in prev)) return prev;
                const next = { ...prev };
                delete next[filterId];
                return next;
            }
            if (JSON.stringify(prev[filterId]) === JSON.stringify(colorMap)) {
                return prev;
            }
            return { ...prev, [filterId]: colorMap };
        });
    }, []);

    const getNextIndexForCategory = (catId) => {
        const catFilters = filters.filter((f) => String(getFilterCatId(f)) === String(catId));
        if (catFilters.length === 0) return 0;
        const maxIdx = catFilters.reduce((max, f) => Math.max(max, Number(f.filterIndex) || 0), -1);
        return maxIdx + 1;
    };

    const saveFilterValues = async (filterObj, newValuesArray, extras = {}) => {
        try {
            const targetCatId = getFilterCatId(filterObj);
            const payload = {
                name: filterObj.name,
                buttonType: filterObj.buttonType,
                categoryId: Number(targetCatId),
                kategoryId: Number(targetCatId),
                addition: filterObj.addition || '',
                attributeValues: newValuesArray,
                colorMap: extras.colorMap !== undefined ? extras.colorMap : (filterObj.colorMap || {}),
                filterIndex: filterObj.filterIndex,
                valueRenames: extras.valueRenames,
                removedValues: extras.removedValues
            };

            const res = await updateFilter(filterObj.id, payload);
            const updatedRow = res?.updatedRows;
            if (updatedRow) {
                setFilters((prev) => prev.map((f) => (
                    f.id === filterObj.id ? { ...f, ...updatedRow } : f
                )));
            }
            handleDraftValuesChange(filterObj.id, null);
            handleDraftColorMapChange(filterObj.id, null);
            loadFilters({ silent: true });

            const affected = Number(res?.affectedItemsCount) || 0;
            const suffix = affected > 0 ? ` (обновлено товаров: ${affected})` : '';
            showToast({ message: `Значения «${filterObj.name}» сохранены${suffix}`, type: 'success' });
        } catch (error) {
            console.error(error);
            showToast({ message: error?.message || 'Ошибка при сохранении значений', type: 'error' });
            throw error;
        }
    };

    const openAddModal = (presetCategoryId = null) => {
        if (!filterModalControl.guardOpen()) return;
        setEditingFilter(null);
        const hasSpecificCategory = selectedFilterCategory !== '' && selectedFilterCategory !== ALL_CATEGORIES_VALUE;
        const defaultCatId = presetCategoryId !== null && presetCategoryId !== ''
            ? presetCategoryId
            : (hasSpecificCategory
                ? selectedFilterCategory
                : (subCategoriesFlat.length > 0 ? subCategoriesFlat[0].id : ''));

        const blank = {
            name: '',
            categoryId: defaultCatId,
            kategoryId: defaultCatId,
            buttonType: 'check',
            addition: '',
            filterIndex: defaultCatId ? getNextIndexForCategory(defaultCatId) : 0
        };
        setFormData(blank);
        initialSnapshotRef.current = serializeFilterSnapshot(blank);
        setIsModalOpen(true);
    };

    const openEditModal = (filter) => {
        if (!filterModalControl.guardOpen()) return;
        setEditingFilter(filter);
        const currentCatId = getFilterCatId(filter) ?? (subCategoriesFlat.length > 0 ? subCategoriesFlat[0].id : '');
        const filled = {
            name: filter.name || '',
            categoryId: currentCatId,
            kategoryId: currentCatId,
            buttonType: filter.buttonType || 'check',
            addition: filter.addition || '',
            filterIndex: filter.filterIndex !== undefined && filter.filterIndex !== null ? filter.filterIndex : 0
        };
        setFormData(filled);
        initialSnapshotRef.current = serializeFilterSnapshot(filled);
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingFilter(null);
    };

    const confirmAndCloseModal = async () => {
        if (serializeFilterSnapshot(formDataRef.current) === initialSnapshotRef.current) {
            closeModal();
            return;
        }
        const ok = await confirm({
            title: 'Закрыть без сохранения?',
            message: 'Несохранённые изменения в настройках фильтра будут потеряны.',
            confirmText: 'Закрыть',
            cancelText: 'Остаться',
            variant: 'danger'
        });
        if (ok) closeModal();
    };

    const filterModalTitle = editingFilter
        ? `Редактирование: ${formData.name || editingFilter.name || 'Фильтр'}`
        : (formData.name ? `Новый фильтр: ${formData.name}` : 'Создание фильтра');

    const filterModalControl = useMinimizableModal({
        id: 'filters',
        sectionId: 'filters',
        sectionLabel: 'Фильтры',
        title: filterModalTitle,
        isOpen: isModalOpen,
        onClose: confirmAndCloseModal,
        onRestore: () => loadCategories({ preserveForm: true })
    });

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        if (name === 'categoryId' || name === 'kategoryId') {
            setFormData((prev) => ({
                ...prev,
                categoryId: value,
                kategoryId: value,
                filterIndex: !editingFilter ? getNextIndexForCategory(value) : prev.filterIndex
            }));
        } else {
            setFormData((prev) => ({ ...prev, [name]: value }));
        }
    };

    const buildFormPayload = () => {
        const targetCatId = formData.categoryId !== undefined && formData.categoryId !== ''
            ? formData.categoryId
            : formData.kategoryId;
        const trimmedName = String(formData.name || '').trim();
        if (!trimmedName) {
            throw new Error('Укажите название фильтра');
        }
        if (!targetCatId) {
            throw new Error('Выберите категорию');
        }

        const catIdNum = Number(targetCatId);
        return {
            name: trimmedName,
            buttonType: formData.buttonType,
            categoryId: catIdNum,
            kategoryId: catIdNum,
            addition: formData.buttonType === 'number' ? String(formData.addition || '').trim() : '',
            attributeValues: editingFilter ? (editingFilter.attributeValues || []) : [],
            colorMap: editingFilter && formData.buttonType === 'color' ? (editingFilter.colorMap || {}) : {},
            filterIndex: formData.filterIndex !== '' && formData.filterIndex !== null
                ? Number(formData.filterIndex)
                : getNextIndexForCategory(catIdNum)
        };
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const payload = buildFormPayload();
            if (editingFilter) {
                const res = await updateFilter(editingFilter.id, payload);
                await loadFilters({ silent: true });
                closeModal();
                const affected = Number(res?.affectedItemsCount) || 0;
                const suffix = affected > 0 ? ` (обновлено товаров: ${affected})` : '';
                showToast({ message: `Фильтр обновлён${suffix}`, type: 'success' });
            } else {
                await postFilterForKategory(payload);
                await loadFilters({ silent: true });
                closeModal();
                showToast({ message: 'Фильтр создан', type: 'success' });
            }
        } catch (error) {
            console.error(error);
            showToast({ message: error?.message || 'Ошибка при сохранении фильтра', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleSubmitWithoutClose = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const payload = buildFormPayload();
            await postFilterForKategory(payload);
            await loadFilters({ silent: true });

            const nextForm = {
                ...formDataRef.current,
                name: '',
                addition: '',
                filterIndex: payload.filterIndex + 1
            };
            setFormData(nextForm);
            initialSnapshotRef.current = serializeFilterSnapshot(nextForm);
            showToast({ message: `Фильтр «${payload.name}» создан`, type: 'success' });
        } catch (error) {
            console.error(error);
            showToast({ message: error?.message || 'Ошибка при создании фильтра', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (filter) => {
        const usedCount = Number(filter?.stats?.itemsCount) || 0;
        const message = usedCount > 0
            ? `Фильтр «${filter.name}» используется в ${usedCount} товар(ах). После удаления характеристика будет очищена у этих товаров.`
            : (filter?.name
                ? `Фильтр «${filter.name}» будет удалён из категории.`
                : 'Вы действительно хотите удалить данный фильтр?');

        const ok = await confirm({
            title: 'Удалить фильтр?',
            message,
            confirmText: 'Удалить',
            cancelText: 'Отмена',
            variant: 'danger'
        });
        if (!ok) return;

        setIsSaving(true);
        try {
            const res = await deleteFilter(filter.id);
            setFilters((prev) => prev.filter((f) => f.id !== filter.id));
            loadFilters({ silent: true });
            const affected = Number(res?.affectedItemsCount) || 0;
            const suffix = affected > 0 ? ` (очищено у товаров: ${affected})` : '';
            showToast({ message: `Фильтр удалён${suffix}`, type: 'success' });
        } catch (error) {
            console.error(error);
            showToast({ message: error?.message || 'Ошибка при удалении фильтра', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    const isAllCategoriesView = selectedFilterCategory === '' || selectedFilterCategory === ALL_CATEGORIES_VALUE;

    const groupedData = useMemo(() => {
        const lowerSearch = searchTerm.trim().toLowerCase();
        const result = filters.filter((filter) => {
            const filterCatId = getFilterCatId(filter);
            const matchesCategory = isAllCategoriesView || String(filterCatId) === String(selectedFilterCategory);
            if (!matchesCategory) return false;
            if (!lowerSearch) return true;

            const nameMatch = (filter.name || '').toLowerCase().includes(lowerSearch);
            const valuesMatch = Array.isArray(filter.attributeValues)
                && filter.attributeValues.some((v) => String(v).toLowerCase().includes(lowerSearch));
            return nameMatch || valuesMatch;
        });

        const groupedMap = new Map();
        result.forEach((filter) => {
            const filterCatId = getFilterCatId(filter);
            const cat = categories.find((c) => String(c.id) === String(filterCatId)) || filter.category;
            const catKey = filterCatId !== undefined && filterCatId !== null ? String(filterCatId) : 'none';
            const catName = cat && cat.name ? cat.name.trim() : 'Без категории';

            if (!groupedMap.has(catKey)) {
                groupedMap.set(catKey, {
                    categoryId: filterCatId,
                    categoryKey: catKey,
                    categoryName: catName,
                    filters: []
                });
            }
            groupedMap.get(catKey).filters.push(filter);
        });

        return Array.from(groupedMap.values())
            .sort((a, b) => compareRu(a.categoryName, b.categoryName))
            .map((group) => ({
                ...group,
                filters: group.filters.sort(
                    (a, b) => (Number(a.filterIndex) || 0) - (Number(b.filterIndex) || 0) || (a.id - b.id)
                )
            }));
    }, [filters, categories, searchTerm, selectedFilterCategory, isAllCategoriesView]);

    const activeCategoryMeta = useMemo(() => {
        if (isAllCategoriesView) return null;

        const subCat = categories.find((c) => String(c.id) === String(selectedFilterCategory));
        const allCatFilters = filters
            .filter((f) => String(getFilterCatId(f)) === String(selectedFilterCategory))
            .sort((a, b) => (Number(a.filterIndex) || 0) - (Number(b.filterIndex) || 0) || (a.id - b.id));

        const lowerSearch = searchTerm.trim().toLowerCase();
        const visibleFilters = lowerSearch
            ? allCatFilters.filter((filter) => {
                const nameMatch = (filter.name || '').toLowerCase().includes(lowerSearch);
                const valuesMatch = Array.isArray(filter.attributeValues)
                    && filter.attributeValues.some((v) => String(v).toLowerCase().includes(lowerSearch));
                return nameMatch || valuesMatch;
            })
            : allCatFilters;

        return {
            categoryId: subCat ? subCat.id : Number(selectedFilterCategory),
            categoryName: subCat?.name?.trim() || 'Подкатегория',
            allFilters: allCatFilters,
            visibleFilters
        };
    }, [isAllCategoriesView, categories, selectedFilterCategory, filters, searchTerm]);

    const isSearchActive = searchTerm.trim().length > 0;

    const handleGroupDragEnd = async (categoryId, groupFilters, event) => {
        const { active, over } = event;
        if (!over || active.id === over.id || !categoryId) return;

        const oldIndex = groupFilters.findIndex((f) => f.id === active.id);
        const newIndex = groupFilters.findIndex((f) => f.id === over.id);
        if (oldIndex === -1 || newIndex === -1) return;

        const reordered = arrayMove(groupFilters, oldIndex, newIndex);
        const orderedIds = reordered.map((f) => f.id);
        const indexById = new Map(orderedIds.map((id, idx) => [id, idx]));

        const previousFilters = filters;
        setFilters((prev) => prev.map((f) => (
            indexById.has(f.id) ? { ...f, filterIndex: indexById.get(f.id) } : f
        )));

        try {
            await reorderFilters(categoryId, orderedIds);
            showToast({ message: 'Порядок фильтров сохранён', type: 'success' });
        } catch (error) {
            console.error(error);
            setFilters(previousFilters);
            showToast({ message: error?.message || 'Не удалось сохранить порядок', type: 'error' });
        }
    };

    const toggleCategoryCollapse = (catKey) => {
        setCollapsedCategories((prev) => ({
            ...prev,
            [catKey]: !prev[catKey]
        }));
    };

    const allCollapsed = groupedData.length > 1 && groupedData.every((g) => Boolean(collapsedCategories[g.categoryKey]));

    const handleToggleAllCollapse = () => {
        if (allCollapsed) {
            setCollapsedCategories({});
        } else {
            const next = {};
            groupedData.forEach((g) => {
                next[g.categoryKey] = true;
            });
            setCollapsedCategories(next);
        }
    };

    const buttonTypeOptions = [
        { value: 'check', label: 'Переключатель (Да / Нет)' },
        { value: 'select', label: 'Чекбоксы (список значений)' },
        { value: 'color', label: 'Цвет (круглые свотчи)' },
        { value: 'number', label: 'Числовой диапазон (от / до + ползунок)' }
    ];

    const hasAdjacentCheck = (list, idx) => {
        const current = list[idx];
        if (!current || current.buttonType !== 'check') return false;
        const prev = list[idx - 1];
        const next = list[idx + 1];
        return (prev && prev.buttonType === 'check') || (next && next.buttonType === 'check');
    };

    return (
        <div className="admin-page-container admin-filter-editor">
            <AdminPageHeader
                title="Фильтры характеристик"
                count={activeCategoryMeta ? activeCategoryMeta.allFilters.length : filters.length}
                searchTerm={searchTerm}
                onSearch={handleSearch}
                searchPlaceholder="Поиск фильтра или значения..."
                onAdd={() => openAddModal(null)}
                addButtonText="Добавить фильтр"
                extraActions={isAllCategoriesView && groupedData.length > 1 ? (
                    <button
                        type="button"
                        className="btn-collapse-all"
                        onClick={handleToggleAllCollapse}
                    >
                        {allCollapsed ? 'Развернуть все' : 'Свернуть все'}
                    </button>
                ) : null}
            >
                <select
                    value={selectedFilterCategory || ALL_CATEGORIES_VALUE}
                    onChange={handleFilterCategoryChange}
                    className="admin-form-select"
                    aria-label="Фильтр по категории"
                >
                    <option value={ALL_CATEGORIES_VALUE}>Все подкатегории (сводка)</option>
                    {groupedCategories.map((group) => (
                        <optgroup key={group.id} label={group.label}>
                            {group.items.map((cat) => (
                                <option key={cat.id} value={cat.id}>{(cat.name || '').trim()}</option>
                            ))}
                        </optgroup>
                    ))}
                </select>
            </AdminPageHeader>

            <main className="content-container">
                {!isAllCategoriesView && activeCategoryMeta ? (
                    <div className="filter-split-layout">
                        <div className="filter-editor-column">
                            <div className="split-category-bar">
                                <div className="split-category-title-wrap">
                                    <h2 className="split-category-title">{activeCategoryMeta.categoryName}</h2>
                                    <span className="split-category-count">{activeCategoryMeta.allFilters.length}</span>
                                </div>
                                <button
                                    type="button"
                                    className="btn-add-in-group"
                                    onClick={() => openAddModal(activeCategoryMeta.categoryId)}
                                >
                                    <FiPlus />
                                    <span>Добавить в категорию</span>
                                </button>
                            </div>

                            {activeCategoryMeta.visibleFilters.length === 0 ? (
                                <div className="empty-state">
                                    {isSearchActive
                                        ? 'По вашему запросу фильтры не найдены.'
                                        : 'В этой подкатегории пока нет фильтров.'}
                                </div>
                            ) : (
                                <DndContext
                                    sensors={sensors}
                                    collisionDetection={closestCenter}
                                    onDragEnd={(event) => handleGroupDragEnd(
                                        activeCategoryMeta.categoryId,
                                        activeCategoryMeta.allFilters,
                                        event
                                    )}
                                >
                                    <SortableContext
                                        items={activeCategoryMeta.visibleFilters.map((f) => f.id)}
                                        strategy={rectSortingStrategy}
                                    >
                                        <div className="filter-grid">
                                            {activeCategoryMeta.visibleFilters.map((filter, idx) => (
                                                <FilterCard
                                                    key={filter.id}
                                                    filter={filter}
                                                    positionIndex={idx + 1}
                                                    isMergedCheck={!isSearchActive && hasAdjacentCheck(activeCategoryMeta.visibleFilters, idx)}
                                                    dragDisabled={isSearchActive || activeCategoryMeta.allFilters.length < 2}
                                                    onDraftValuesChange={handleDraftValuesChange}
                                                    onDraftColorMapChange={handleDraftColorMapChange}
                                                    saveFilterValues={saveFilterValues}
                                                    openEditModal={openEditModal}
                                                    handleDelete={handleDelete}
                                                />
                                            ))}
                                        </div>
                                    </SortableContext>
                                </DndContext>
                            )}
                        </div>

                        <div className="filter-preview-column">
                            <FilterPreview
                                categoryName={activeCategoryMeta.categoryName}
                                filters={activeCategoryMeta.allFilters}
                                draftValuesById={draftValuesById}
                                draftColorMapsById={draftColorMapsById}
                            />
                        </div>
                    </div>
                ) : groupedData.length === 0 ? (
                    <div className="empty-state">Ничего не найдено.</div>
                ) : (
                    groupedData.map((group) => {
                        const isCollapsed = Boolean(collapsedCategories[group.categoryKey]);
                        const dragDisabled = isSearchActive || group.filters.length < 2 || !group.categoryId;

                        return (
                            <section key={group.categoryKey} className={`category-group ${isCollapsed ? 'collapsed' : ''}`}>
                                <div className="group-header">
                                    <button
                                        type="button"
                                        className="group-toggle-btn"
                                        onClick={() => toggleCategoryCollapse(group.categoryKey)}
                                        aria-expanded={!isCollapsed}
                                    >
                                        <span className="group-chevron">
                                            {isCollapsed ? <FiChevronRight /> : <FiChevronDown />}
                                        </span>
                                        <h2 className="group-title">{group.categoryName}</h2>
                                        <span className="group-count">{group.filters.length}</span>
                                    </button>

                                    <div className="group-header-actions">
                                        {group.categoryId && (
                                            <button
                                                type="button"
                                                className="btn-open-split"
                                                onClick={() => selectFilterCategory(group.categoryId)}
                                                title={`Открыть «${group.categoryName}» в режиме редактора с превью`}
                                            >
                                                <FiEye size={13} />
                                                <span>Открыть с превью</span>
                                            </button>
                                        )}

                                        {group.categoryId && (
                                            <button
                                                type="button"
                                                className="btn-add-in-group"
                                                onClick={() => openAddModal(group.categoryId)}
                                                title={`Добавить фильтр в «${group.categoryName}»`}
                                            >
                                                <FiPlus />
                                                <span>Фильтр</span>
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {!isCollapsed && (
                                    <DndContext
                                        sensors={sensors}
                                        collisionDetection={closestCenter}
                                        onDragEnd={(event) => handleGroupDragEnd(group.categoryId, group.filters, event)}
                                    >
                                        <SortableContext
                                            items={group.filters.map((f) => f.id)}
                                            strategy={rectSortingStrategy}
                                        >
                                            <div className="filter-grid">
                                                {group.filters.map((filter, idx) => (
                                                    <FilterCard
                                                        key={filter.id}
                                                        filter={filter}
                                                        positionIndex={idx + 1}
                                                        isMergedCheck={!isSearchActive && hasAdjacentCheck(group.filters, idx)}
                                                        dragDisabled={dragDisabled}
                                                        saveFilterValues={saveFilterValues}
                                                        openEditModal={openEditModal}
                                                        handleDelete={handleDelete}
                                                    />
                                                ))}
                                            </div>
                                        </SortableContext>
                                    </DndContext>
                                )}
                            </section>
                        );
                    })
                )}
            </main>

            <FilterModal
                isModalOpen={isModalOpen}
                isMinimized={filterModalControl.isMinimized}
                onMinimize={filterModalControl.minimize}
                portalTarget={filterModalControl.portalTarget}
                confirmAndCloseModal={confirmAndCloseModal}
                editingFilter={editingFilter}
                formData={formData}
                handleInputChange={handleInputChange}
                handleSubmit={handleSubmit}
                handleSubmitWithoutClose={handleSubmitWithoutClose}
                groupedCategories={groupedCategories}
                legacyEditingCategory={legacyEditingCategory}
                buttonTypeOptions={buttonTypeOptions}
                isSaving={isSaving}
            />

            <Loader isVisible={isSaving} text="Обновление фильтров..." />
        </div>
    );
};

export default FilterTable;
