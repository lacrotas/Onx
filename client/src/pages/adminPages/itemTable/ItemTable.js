import React, { useState, useEffect, useRef, useMemo } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import { FiDownload, FiUpload, FiDollarSign, FiX } from 'react-icons/fi';
import { fetchAllMainCategory, fetchAllKategory, fetchAllKategoryByMainKategoryId } from '../../../http/KategoryApi';
import { fetchAllItem, postItem, deleteItemById, updateItemById } from '../../../http/itemApi';
import { fetchAllFiltersByCategoryId, updateFilter } from '../../../http/filterApi';
import AdminPageHeader from '../shared/components/AdminPageHeader';
import { AdminTable } from '../shared/components/AdminTable';
import ItemTableRow from './components/itemTableRow/ItemTableRow';
import ItemModal from './components/itemModal/ItemModal';
import ItemExportModal from './components/itemExportModal/ItemExportModal';
import ItemImportModal from './components/itemImportModal/ItemImportModal';
import ItemBulkPriceModal from './components/itemBulkPriceModal/ItemBulkPriceModal';
import Loader from '../../../components/loader/Loader';
import { generateUniqueAlias, generateProductSeo } from '../shared/utils/seoGenerator';
import "./ItemTable.scss";

const ItemTable = () => {
    const [items, setItems] = useState([]);
    const [filteredItems, setFilteredItems] = useState([]);
    const [mainCategories, setMainCategories] = useState([]);
    const [allCategories, setAllCategories] = useState([]);
    const [categoriesByMain, setCategoriesByMain] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedFilterCategory, setSelectedFilterCategory] = useState('');

    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'ascending' });

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);

    // Модальные окна импорта/экспорта и массового изменения цен
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isBulkPriceModalOpen, setIsBulkPriceModalOpen] = useState(false);

    // Выбранные чекбоксами товары для массовых операций
    const [selectedItemIds, setSelectedItemIds] = useState(new Set());

    const [formData, setFormData] = useState({
        name: '',
        alias: '',
        seo_title: '',
        seo_desc: '',
        barcode: '',
        mainKategoryId: '',
        kategoryId: '',
        price: '',
        description: '',
        video: null,
        videoUrl: '',
        images: [],
        isExist: true,
        isShowed: true,
        specifications: {}
    });

    const [seoAutoSync, setSeoAutoSync] = useState({
        alias: true,
        seo_title: true,
        seo_desc: true
    });

    const [filtersForCategory, setFiltersForCategory] = useState([]);
    const imageInputRef = useRef(null);
    const videoInputRef = useRef(null);

    const [modifiedItems, setModifiedItems] = useState({});
    const [isSaving, setIsSaving] = useState(false);
    const hasChanges = Object.keys(modifiedItems).length > 0;

    useEffect(() => {
        loadItems();
        loadMainCategories();
        loadAllCategories();
    }, []);

    useEffect(() => {
        let result = items.filter(item => {
            const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
            const itemCatId = item.categoryId || item.kategoryId;
            const matchesCategory = selectedFilterCategory === '' || String(itemCatId) === String(selectedFilterCategory);
            return matchesSearch && matchesCategory;
        });

        result = result.map(item => {
            if (modifiedItems[item.id]) {
                return { ...item, ...modifiedItems[item.id] };
            }
            return item;
        });

        if (sortConfig.key) {
            result.sort((a, b) => {
                let aValue = a[sortConfig.key];
                let bValue = b[sortConfig.key];

                if (sortConfig.key === 'mainKategoryId') {
                    aValue = getMainCategoryName(a.mainKategoryId);
                    bValue = getMainCategoryName(b.mainKategoryId);
                } else if (sortConfig.key === 'kategoryId' || sortConfig.key === 'categoryId') {
                    aValue = getCategoryName(a.categoryId || a.kategoryId);
                    bValue = getCategoryName(b.categoryId || b.kategoryId);
                } else if (sortConfig.key === 'price') {
                    aValue = parseFloat(a.price) || 0;
                    bValue = parseFloat(b.price) || 0;
                }

                if (aValue === null || aValue === undefined) aValue = '';
                if (bValue === null || bValue === undefined) bValue = '';

                if (aValue < bValue) {
                    return sortConfig.direction === 'ascending' ? -1 : 1;
                }
                if (aValue > bValue) {
                    return sortConfig.direction === 'ascending' ? 1 : -1;
                }
                return 0;
            });
        }

        setFilteredItems(result);
    }, [searchTerm, selectedFilterCategory, items, sortConfig, mainCategories, allCategories, modifiedItems]);

    // загрузка данных с сервера
    const loadItems = async () => {
        try {
            const data = await fetchAllItem();
            setItems(data);
            setModifiedItems({});
        } catch (error) {
            console.error('Error loading items:', error);
        }
    };

    const loadMainCategories = async () => {
        try {
            const data = await fetchAllMainCategory();
            setMainCategories(data);
        } catch (error) {
            console.error('Error loading main categories:', error);
        }
    };

    const loadAllCategories = async () => {
        try {
            const data = await fetchAllKategory();
            setAllCategories(data);
        } catch (error) {
            console.error('Error loading categories:', error);
        }
    };

    const loadCategoriesByMainCategory = async (mainCategoryId) => {
        try {
            const data = await fetchAllKategoryByMainKategoryId(mainCategoryId);
            setCategoriesByMain(data);

            if (formData.kategoryId && !data.some(cat => cat.id === formData.kategoryId)) {
                setFormData(prev => ({
                    ...prev,
                    kategoryId: data.length > 0 ? data[0].id : ''
                }));

                if (data.length > 0) {
                    loadFiltersForCategory(data[0].id);
                } else {
                    setFiltersForCategory([]);
                    setFormData(prev => ({ ...prev, specifications: {} }));
                }
            }
        } catch (error) {
            console.error('Error loading categories by main category:', error);
            setCategoriesByMain([]);
        }
    };

    const loadFiltersForCategory = async (kategoryId, existingSpecifications = {}) => {
        if (!kategoryId) {
            setFiltersForCategory([]);
            return;
        }

        try {
            const data = await fetchAllFiltersByCategoryId(kategoryId);
            setFiltersForCategory(data);

            const newSpecs = {};
            data.forEach(filter => {
                newSpecs[filter.name] = existingSpecifications[filter.name] || '';
            });

            setFormData(prev => ({
                ...prev,
                specifications: newSpecs
            }));
        } catch (error) {
            console.error('Error loading filters for category:', error);
            setFiltersForCategory([]);
        }
    };

    // внутренняя логика компонента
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

    const handleFilterCategoryChange = (e) => {
        setSelectedFilterCategory(e.target.value);
    };
    const getMainCategoryName = (mainKategoryId) => {
        if (!mainKategoryId && mainKategoryId !== 0) return 'Неизвестно';
        const mainCat = mainCategories.find(cat => String(cat.id) === String(mainKategoryId));
        return mainCat ? (mainCat.name || '').trim() : 'Неизвестно';
    };

    const getCategoryName = (kategoryId) => {
        if (!kategoryId && kategoryId !== 0) return 'Неизвестно';
        const category = allCategories.find(cat => String(cat.id) === String(kategoryId));
        return category ? (category.name || '').trim() : 'Неизвестно';
    };

    // обновление данных без отправки на сервак
    const handleQuickEdit = (itemId, field, newValue) => {
        setModifiedItems(prev => {
            const itemChanges = prev[itemId] || {};
            const originalItem = items.find(i => i.id === itemId);
            const newChanges = { ...itemChanges, [field]: newValue };

            if (originalItem && String(originalItem[field]) === String(newValue)) {
                delete newChanges[field];
            }

            if (Object.keys(newChanges).length === 0) {
                const newState = { ...prev };
                delete newState[itemId];
                return newState;
            }

            return { ...prev, [itemId]: newChanges };
        });
    };

    const cancelChanges = () => {
        if (window.confirm('Отменить все несохраненные изменения в таблице?')) {
            setModifiedItems({});
            setSelectedItemIds(new Set());
        }
    };

    // Массовый выбор элементов таблицы
    const handleToggleSelect = (id) => {
        setSelectedItemIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const handleToggleSelectAll = () => {
        if (selectedItemIds.size === filteredItems.length && filteredItems.length > 0) {
            setSelectedItemIds(new Set());
        } else {
            const next = new Set();
            filteredItems.forEach(item => next.add(item.id));
            setSelectedItemIds(next);
        }
    };

    const handleDeselectAll = () => {
        setSelectedItemIds(new Set());
    };

    // Массовое изменение статуса «В наличии» для выбранных чекбоксами товаров
    const handleBulkSetStock = (isExist) => {
        setModifiedItems(prev => {
            const next = { ...prev };
            selectedItemIds.forEach(id => {
                const item = items.find(i => i.id === id);
                const currentChanges = next[id] || {};
                const newChanges = { ...currentChanges, isExist };
                if (item && Boolean(item.isExist) === Boolean(isExist)) {
                    delete newChanges.isExist;
                }
                if (Object.keys(newChanges).length === 0) {
                    delete next[id];
                } else {
                    next[id] = newChanges;
                }
            });
            return next;
        });
    };

    // Массовое изменение видимости для выбранных чекбоксами товаров
    const handleBulkSetVisibility = (isShowed) => {
        setModifiedItems(prev => {
            const next = { ...prev };
            selectedItemIds.forEach(id => {
                const item = items.find(i => i.id === id);
                const currentChanges = next[id] || {};
                const newChanges = { ...currentChanges, isShowed };
                if (item && Boolean(item.isShowed) === Boolean(isShowed)) {
                    delete newChanges.isShowed;
                }
                if (Object.keys(newChanges).length === 0) {
                    delete next[id];
                } else {
                    next[id] = newChanges;
                }
            });
            return next;
        });
    };

    // Массовое изменение цен для выбранных чекбоксами товаров
    const handleApplyBulkPrices = (updates) => {
        setModifiedItems(prev => {
            const next = { ...prev };
            Object.entries(updates).forEach(([idStr, { price }]) => {
                const id = Number(idStr);
                const item = items.find(i => i.id === id);
                const currentChanges = next[id] || {};
                const newChanges = { ...currentChanges, price };
                if (item && String(item.price) === String(price)) {
                    delete newChanges.price;
                }
                if (Object.keys(newChanges).length === 0) {
                    delete next[id];
                } else {
                    next[id] = newChanges;
                }
            });
            return next;
        });
    };

    // редактирование цены/наличия/показа и отправка на сервер
    const handleApplyChanges = async () => {
        setIsSaving(true);
        try {
            const updatePromises = Object.keys(modifiedItems).map(itemId => {
                const changes = modifiedItems[itemId];
                const myFormData = new FormData();

                if (changes.isExist !== undefined) myFormData.append("isExist", changes.isExist);
                if (changes.isShowed !== undefined) myFormData.append("isShowed", changes.isShowed);
                if (changes.price !== undefined) myFormData.append("price", changes.price);
                if (changes.barcode !== undefined) myFormData.append("barcode", changes.barcode);

                return updateItemById(itemId, myFormData);
            });

            await Promise.all(updatePromises);
            setModifiedItems({});
            setSelectedItemIds(new Set());
            await loadItems();
            setTimeout(() => { alert("Изменения успешно сохранены!") }, 200);
        } catch (error) {
            console.error(error);
            alert("Ошибка при сохранении изменений");
        } finally {
            setIsSaving(false);
        }
    };

    const existingItemAliases = useMemo(() => (
        items
            .filter(i => !editingItem || i.id !== editingItem.id)
            .map(i => i.alias)
            .filter(Boolean)
    ), [items, editingItem]);

    const getCategoryNameForSeo = (catId) => {
        if (!catId && catId !== 0) return '';
        const found = allCategories.find(c => String(c.id) === String(catId))
            || categoriesByMain.find(c => String(c.id) === String(catId));
        return found ? (found.name || '').trim() : '';
    };

    const applyProductAutoSeo = (draftData, syncFlags, aliasesList = existingItemAliases) => {
        const next = { ...draftData };
        if (syncFlags.alias) {
            next.alias = generateUniqueAlias(next.name, aliasesList, { reservedSuffix: 'item' });
        }
        if (syncFlags.seo_title || syncFlags.seo_desc) {
            const generated = generateProductSeo({
                name: next.name,
                categoryName: getCategoryNameForSeo(next.kategoryId || next.categoryId),
                description: next.description
            });
            if (syncFlags.seo_title) next.seo_title = generated.seo_title;
            if (syncFlags.seo_desc) next.seo_desc = generated.seo_desc;
        }
        return next;
    };

    // модалка по добавлению/редактированию товара
    const openAddModal = () => {
        setEditingItem(null);
        const initialMainCategoryId = mainCategories.length > 0 ? mainCategories[0].id : '';

        setFormData({
            name: '',
            alias: '',
            seo_title: '',
            seo_desc: '',
            barcode: '',
            mainKategoryId: initialMainCategoryId,
            kategoryId: '',
            price: '',
            description: '',
            video: null,
            videoUrl: '',
            images: [],
            isExist: true,
            isShowed: true,
            specifications: {}
        });
        setSeoAutoSync({ alias: true, seo_title: true, seo_desc: true });
        setIsModalOpen(true);

        if (initialMainCategoryId) {
            loadCategoriesByMainCategory(initialMainCategoryId);
        }
    };

    const createImageId = () => `img-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    const mapExistingImages = (rawImages) => (
        Array.isArray(rawImages)
            ? rawImages.map(img => ({ id: createImageId(), url: img, file: null, name: img }))
            : []
    );

    const revokeImageBlobUrls = (imagesList) => {
        if (!Array.isArray(imagesList)) return;
        imagesList.forEach(imgObj => {
            if (imgObj?.file && imgObj.url?.startsWith('blob:')) {
                URL.revokeObjectURL(imgObj.url);
            }
        });
    };

    const openEditModal = (item) => {
        setEditingItem(item);

        const itemImages = mapExistingImages(item.images);

        const itemVideo = item.video || '';
        const localChanges = modifiedItems[item.id] || {};
        const itemSpecifications = item.specificationsJSONB || {};

        const currentCategoryId = item.categoryId || item.kategoryId || '';
        const currentCategory = allCategories.find(c => String(c.id) === String(currentCategoryId));
        const currentMainCategoryId = item.mainKategoryId || currentCategory?.parentId || '';

        const initialFormData = {
            name: item.name || '',
            alias: item.alias || '',
            seo_title: item.seo_title || '',
            seo_desc: item.seo_desc || '',
            barcode: item.barcode || '',
            mainKategoryId: currentMainCategoryId,
            kategoryId: currentCategoryId,
            categoryId: currentCategoryId,
            price: localChanges.price !== undefined ? localChanges.price : (item.price || ''),
            description: item.description || '',
            video: null,
            videoUrl: itemVideo,
            images: itemImages,
            isExist: localChanges.isExist !== undefined ? localChanges.isExist : (item.isExist ?? true),
            isShowed: localChanges.isShowed !== undefined ? localChanges.isShowed : (item.isShowed ?? true),
            specifications: itemSpecifications
        };

        setFormData(initialFormData);
        setSeoAutoSync({ alias: false, seo_title: false, seo_desc: false });
        setIsModalOpen(true);

        if (currentMainCategoryId) {
            loadCategoriesByMainCategory(currentMainCategoryId);
        }

        if (currentCategoryId) {
            loadFiltersForCategory(currentCategoryId, itemSpecifications);
        }
    };

    const openDuplicateModal = (item) => {
        setEditingItem(null);

        const itemImages = mapExistingImages(item.images);

        const itemVideo = item.video || '';
        const itemSpecifications = item.specificationsJSONB || {};
        const currentCategoryId = item.categoryId || item.kategoryId || '';
        const currentCategory = allCategories.find(c => String(c.id) === String(currentCategoryId));
        const currentMainCategoryId = item.mainKategoryId || currentCategory?.parentId || '';

        const copyName = item.name + ' (Копия)';
        const allAliases = items.map(i => i.alias).filter(Boolean);
        const fullSync = { alias: true, seo_title: true, seo_desc: true };

        const initialFormData = applyProductAutoSeo({
            name: copyName,
            alias: '',
            seo_title: '',
            seo_desc: '',
            barcode: '',
            mainKategoryId: currentMainCategoryId,
            kategoryId: currentCategoryId,
            categoryId: currentCategoryId,
            price: item.price || '',
            description: item.description || '',
            video: null,
            videoUrl: itemVideo,
            images: itemImages,
            isExist: item.isExist ?? true,
            isShowed: item.isShowed ?? true,
            specifications: itemSpecifications
        }, fullSync, allAliases);

        setFormData(initialFormData);
        setSeoAutoSync(fullSync);
        setIsModalOpen(true);

        if (currentMainCategoryId) {
            loadCategoriesByMainCategory(currentMainCategoryId);
        }
        if (currentCategoryId) {
            loadFiltersForCategory(currentCategoryId, itemSpecifications);
        }
    };

    const closeModal = () => {
        revokeImageBlobUrls(formData.images);
        setIsModalOpen(false);
        setEditingItem(null);
        setFiltersForCategory([]);
        setCategoriesByMain([]);
    };

    const confirmAndCloseModal = () => {
        if (window.confirm('Хотите ли вы закрыть форму? Несохраненные данные будут потеряны.')) {
            closeModal();
        }
    };

    const handleInputChange = (e) => {
        const { name, value, type, checked } = e.target;
        const val = type === 'checkbox' ? checked : value;
        setFormData(prev => {
            const next = { ...prev, [name]: val };
            if (name === 'name' && !editingItem) {
                return applyProductAutoSeo(next, seoAutoSync);
            }
            return next;
        });
    };

    const handleDescriptionChange = (value) => {
        setFormData(prev => {
            const next = { ...prev, description: value };
            if (!editingItem && seoAutoSync.seo_desc) {
                return applyProductAutoSeo(next, { alias: false, seo_title: false, seo_desc: true });
            }
            return next;
        });
    };

    const handleSeoFieldChange = (field, value) => {
        setSeoAutoSync(prev => ({ ...prev, [field]: false }));
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleGenerateSeoField = (field) => {
        if (!editingItem) {
            setSeoAutoSync(prev => ({ ...prev, [field]: true }));
        }
        setFormData(prev => applyProductAutoSeo(prev, {
            alias: field === 'alias',
            seo_title: field === 'seo_title',
            seo_desc: field === 'seo_desc'
        }));
    };

    const handleGenerateAllSeo = () => {
        const shouldGenerateAlias = !editingItem || !String(editingItem?.alias || formData.alias || '').trim();
        if (!editingItem) {
            setSeoAutoSync({ alias: true, seo_title: true, seo_desc: true });
        }
        setFormData(prev => applyProductAutoSeo(prev, {
            alias: shouldGenerateAlias,
            seo_title: true,
            seo_desc: true
        }));
    };

    const handleSpecificationChange = (filterNameOrFilter, value) => {
        let filterName;
        if (typeof filterNameOrFilter === 'string') {
            filterName = filterNameOrFilter;
        } else {
            filterName = filterNameOrFilter.name;
        }

        setFormData(prev => ({
            ...prev,
            specifications: {
                ...prev.specifications,
                [filterName]: value
            }
        }));
    };

    const handleMainCategoryChange = (e) => {
        const value = e.target.value;
        setFormData(prev => ({
            ...prev,
            mainKategoryId: value,
            kategoryId: ''
        }));
        loadCategoriesByMainCategory(value);
    };

    const handleCategoryChange = (e) => {
        const value = e.target.value;
        const currentSpecs = formData.specifications;

        setFormData(prev => {
            const next = { ...prev, kategoryId: value };
            if (!editingItem && (seoAutoSync.seo_title || seoAutoSync.seo_desc)) {
                return applyProductAutoSeo(next, {
                    alias: false,
                    seo_title: seoAutoSync.seo_title,
                    seo_desc: seoAutoSync.seo_desc
                });
            }
            return next;
        });

        loadFiltersForCategory(value, currentSpecs);
    };

    const handleAddImages = (files) => {
        const fileList = Array.from(files || []);
        if (fileList.length === 0) return;

        const newImageObjects = fileList.map(file => ({
            id: createImageId(),
            url: URL.createObjectURL(file),
            file: file,
            name: file.name
        }));

        setFormData(prev => ({
            ...prev,
            images: [...prev.images, ...newImageObjects]
        }));
    };

    const reorderImages = (oldIndex, newIndex) => {
        setFormData(prev => ({
            ...prev,
            images: arrayMove(prev.images, oldIndex, newIndex)
        }));
    };

    const setMainImage = (index) => {
        if (index === 0) return;

        setFormData(prev => {
            const newImages = [...prev.images];
            const [selectedImage] = newImages.splice(index, 1);
            newImages.unshift(selectedImage);
            return {
                ...prev,
                images: newImages
            };
        });
    };

    const handleVideoChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            const videoUrl = URL.createObjectURL(file);
            setFormData(prev => ({
                ...prev,
                video: file,
                videoUrl: videoUrl
            }));
        }
    };

    const triggerImageInput = () => {
        imageInputRef.current?.click();
    };

    const triggerVideoInput = () => {
        videoInputRef.current?.click();
    };

    const removeImage = (index) => {
        setFormData(prev => {
            const imageToRemove = prev.images[index];
            if (imageToRemove?.file && imageToRemove.url?.startsWith('blob:')) {
                URL.revokeObjectURL(imageToRemove.url);
            }

            const newImages = [...prev.images];
            newImages.splice(index, 1);

            return {
                ...prev,
                images: newImages
            };
        });
    };

    const getImageSource = (imageObj) => {
        if (imageObj.file) {
            return imageObj.url;
        }
        return `${process.env.REACT_APP_API_URL}static/images/${imageObj.url}`;
    };

    const fillFormData = (myFormData) => {
        const catId = formData.kategoryId || formData.categoryId || '';
        myFormData.append("mainKategoryId", formData.mainKategoryId);
        myFormData.append("kategoryId", catId);
        myFormData.append("categoryId", catId);
        myFormData.append("name", formData.name);
        myFormData.append("alias", (formData.alias || '').trim());
        myFormData.append("seo_title", (formData.seo_title || '').trim());
        myFormData.append("seo_desc", (formData.seo_desc || '').trim());
        myFormData.append("barcode", (formData.barcode || '').trim());

        const imageOrder = formData.images.map(imgObj =>
            imgObj.file ? { type: 'new' } : { type: 'existing', url: imgObj.url }
        );
        myFormData.append('imageOrder', JSON.stringify(imageOrder));

        formData.images.forEach(imgObj => {
            myFormData.append('imageStrings', imgObj.url);
            if (imgObj.file) {
                myFormData.append("images", imgObj.file);
            }
        });

        myFormData.append("video", formData.video);
        myFormData.append("price", formData.price);
        myFormData.append("description", formData.description);
        myFormData.append("specificationsJSONB", JSON.stringify(formData.specifications));
        myFormData.append("isExist", formData.isExist);
        myFormData.append("isShowed", formData.isShowed);
    };

    const updateFilterAttributeValues = async (newSpecifications) => {
        try {
            const currentCatId = formData.kategoryId || formData.categoryId;
            if (!currentCatId || !newSpecifications) return;

            const allFilters = await fetchAllFiltersByCategoryId(currentCatId);
            if (!allFilters || !Array.isArray(allFilters)) return;

            const updatePromises = [];

            for (const filter of allFilters) {
                let currentValues = [];
                if (Array.isArray(filter.attributeValues)) {
                    currentValues = filter.attributeValues;
                } else if (typeof filter.attributeValues === 'string') {
                    try {
                        currentValues = JSON.parse(filter.attributeValues);
                    } catch (e) {
                        currentValues = [];
                    }
                }

                const allValues = new Set(currentValues);
                const initialSize = allValues.size;

                const newValue = newSpecifications[filter.name];
                if (newValue !== undefined && newValue !== null && String(newValue).trim() !== '') {
                    allValues.add(String(newValue).trim());
                }

                if (allValues.size > initialSize) {
                    const attributeValues = Array.from(allValues);
                    const targetCatId = filter.categoryId !== undefined && filter.categoryId !== null 
                        ? filter.categoryId 
                        : (filter.kategoryId || currentCatId);

                    const payload = {
                        name: filter.name,
                        buttonType: filter.buttonType,
                        categoryId: Number(targetCatId),
                        kategoryId: Number(targetCatId),
                        addition: filter.addition || '',
                        attributeValues: attributeValues,
                        filterIndex: filter.filterIndex
                    };

                    updatePromises.push(updateFilter(filter.id, payload));
                }
            }

            if (updatePromises.length > 0) {
                await Promise.all(updatePromises);
            }
        } catch (error) {
            console.error('Ошибка при обновлении значений фильтров:', error);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const myFormData = new FormData();
            fillFormData(myFormData);

            const result = editingItem
                ? await updateItemById(editingItem.id, myFormData)
                : await postItem(myFormData);

            if (!result) return;

            if (editingItem) {
                setModifiedItems(prev => {
                    const newState = { ...prev };
                    delete newState[editingItem.id];
                    return newState;
                });
            }

            await updateFilterAttributeValues(formData.specifications);
            closeModal();
            await loadItems();
        } catch (error) {
            console.error(error);
            alert("Ошибка при сохранении");
        } finally {
            setIsSaving(false);
        }
    };

    const handleSubmitWithoutClose = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const myFormData = new FormData();
            fillFormData(myFormData);

            const result = editingItem
                ? await updateItemById(editingItem.id, myFormData)
                : await postItem(myFormData);

            if (!result) return;

            await updateFilterAttributeValues(formData.specifications);
            await loadItems();
        } catch (error) {
            console.error(error);
            alert("Ошибка при сохранении");
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (id) => {
        if (window.confirm('Вы действительно хотите удалить данный товар?')) {
            setIsSaving(true);
            try {
                const itemToDelete = items.find(item => item.id === id);
                await deleteItemById(id);

                const itemCatId = itemToDelete ? (itemToDelete.categoryId || itemToDelete.kategoryId) : null;
                if (itemToDelete && itemToDelete.specificationsJSONB && itemCatId) {
                    const categoryItems = items.filter(item => item.id !== id && (item.categoryId === itemCatId || item.kategoryId === itemCatId));
                    const allFilters = await fetchAllFiltersByCategoryId(itemCatId);

                    if (allFilters && Array.isArray(allFilters)) {
                        for (const filter of allFilters) {
                            const allValues = new Set();
                            categoryItems.forEach(item => {
                                if (item.specificationsJSONB && item.specificationsJSONB[filter.name]) {
                                    allValues.add(item.specificationsJSONB[filter.name]);
                                }
                            });
                            const attributeValues = Array.from(allValues);
                            const targetCatId = filter.categoryId !== undefined && filter.categoryId !== null 
                                ? filter.categoryId 
                                : (filter.kategoryId || itemCatId);

                            const payload = {
                                name: filter.name,
                                buttonType: filter.buttonType,
                                categoryId: Number(targetCatId),
                                kategoryId: Number(targetCatId),
                                addition: filter.addition || '',
                                attributeValues: attributeValues,
                                filterIndex: filter.filterIndex
                            };
                            await updateFilter(filter.id, payload);
                        }
                    }
                }
                await loadItems();
            } catch (error) {
                console.error(error);
                alert("Ошибка при удалении");
            } finally {
                setIsSaving(false);
            }
        }
    };

    const isAllSelected = filteredItems.length > 0 && selectedItemIds.size === filteredItems.length;
    const isPartiallySelected = selectedItemIds.size > 0 && !isAllSelected;

    const COLUMNS = [
        {
            key: 'checkbox',
            label: (
                <input
                    type="checkbox"
                    className="row-checkbox"
                    checked={isAllSelected}
                    ref={el => { if (el) el.indeterminate = isPartiallySelected; }}
                    onChange={handleToggleSelectAll}
                    title="Выбрать все"
                />
            ),
            width: '45px',
            align: 'center'
        },
        { label: 'Категория', sortKey: 'categoryId' },
        { label: 'Фото', width: '100px' },
        { label: 'Название / Артикул', sortKey: 'name' },
        { label: 'Цена', sortKey: 'price', width: '145px' },
        { label: 'Наличие', width: '110px' },
        { label: 'Показан', width: '110px' },
        { label: 'Действия', align: 'right', width: '250px' }
    ];

    const selectedItemsList = items.filter(i => selectedItemIds.has(i.id));

    const selectedMainCatAlias = mainCategories.find(
        m => String(m.id) === String(formData.mainKategoryId)
    )?.alias;
    const selectedSubCatAlias = (
        allCategories.find(c => String(c.id) === String(formData.kategoryId)) ||
        categoriesByMain.find(c => String(c.id) === String(formData.kategoryId))
    )?.alias;
    const productPathParts = [selectedMainCatAlias, selectedSubCatAlias].filter(Boolean);
    const productUrlPrefix = productPathParts.length > 0
        ? `onx.by/${productPathParts.join('/')}/`
        : 'onx.by/';

    return (
        <div className="admin-page-container admin-item-editor">
            <AdminPageHeader
                title="Товары каталога"
                count={filteredItems.length}
                searchTerm={searchTerm}
                onSearch={handleSearch}
                searchPlaceholder="Поиск товара по названию..."
                onAdd={openAddModal}
                addButtonText="Добавить товар"
                hasChanges={hasChanges}
                isSaving={isSaving}
                onApplyChanges={handleApplyChanges}
                onCancelChanges={cancelChanges}
                extraActions={
                    <div className="table-header-extra-buttons">
                        <button
                            type="button"
                            className="btn-export-excel"
                            onClick={() => setIsExportModalOpen(true)}
                            title="Выгрузить товары в Excel (.xlsx)"
                        >
                            <FiDownload />
                            <span>Экспорт в Excel</span>
                        </button>
                        <button
                            type="button"
                            className="btn-import-excel"
                            onClick={() => setIsImportModalOpen(true)}
                            title="Импорт товаров и обновление цен/наличия из Excel (.xlsx, .csv)"
                        >
                            <FiUpload />
                            <span>Импорт из Excel</span>
                        </button>
                    </div>
                }
            >
                <select
                    value={selectedFilterCategory}
                    onChange={handleFilterCategoryChange}
                    className="admin-form-select"
                >
                    <option value="">Все категории</option>
                    {allCategories.map(cat => (
                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                </select>
            </AdminPageHeader>

            {/* Плавающая панель массовых действий с выбранными товарами */}
            {selectedItemIds.size > 0 && (
                <div className="admin-bulk-toolbar">
                    <div className="bulk-selection-info">
                        Выбрано: <strong>{selectedItemIds.size}</strong> из {filteredItems.length} товаров
                    </div>
                    <div className="bulk-toolbar-actions">
                        <div className="bulk-group">
                            <span className="bulk-group-label">В наличии:</span>
                            <button
                                type="button"
                                className="btn-bulk-action in-stock"
                                onClick={() => handleBulkSetStock(true)}
                                title="Сделать все выбранные товары «В наличии»"
                            >
                                ✓ В наличии
                            </button>
                            <button
                                type="button"
                                className="btn-bulk-action out-stock"
                                onClick={() => handleBulkSetStock(false)}
                                title="Снять все выбранные товары с наличия"
                            >
                                ✕ Нет в наличии
                            </button>
                        </div>

                        <div className="bulk-group">
                            <span className="bulk-group-label">Видимость:</span>
                            <button
                                type="button"
                                className="btn-bulk-action show"
                                onClick={() => handleBulkSetVisibility(true)}
                                title="Отображать все выбранные товары на сайте"
                            >
                                👁 Отображать
                            </button>
                            <button
                                type="button"
                                className="btn-bulk-action hide"
                                onClick={() => handleBulkSetVisibility(false)}
                                title="Скрыть все выбранные товары с сайта"
                            >
                                👁‍🗨 Скрыть
                            </button>
                        </div>

                        <button
                            type="button"
                            className="btn-bulk-action price"
                            onClick={() => setIsBulkPriceModalOpen(true)}
                        >
                            <FiDollarSign />
                            <span>Изменить цены...</span>
                        </button>

                        <button
                            type="button"
                            className="btn-bulk-clear"
                            onClick={handleDeselectAll}
                            title="Снять выбор"
                        >
                            <FiX />
                            <span>Снять выбор</span>
                        </button>
                    </div>
                </div>
            )}

            <AdminTable
                columns={COLUMNS}
                data={filteredItems}
                sortConfig={sortConfig}
                onSort={requestSort}
                getSortIndicator={getSortIndicator}
                isLoading={isSaving}
                emptyMessage="Товары не найдены"
                renderRow={(item) => (
                    <ItemTableRow
                        key={item.id}
                        item={item}
                        modifiedItem={modifiedItems[item.id]}
                        isSelected={selectedItemIds.has(item.id)}
                        onToggleSelect={handleToggleSelect}
                        getMainCategoryName={getMainCategoryName}
                        getCategoryName={getCategoryName}
                        handleQuickEdit={handleQuickEdit}
                        openEditModal={openEditModal}
                        openDuplicateModal={openDuplicateModal}
                        handleDelete={handleDelete}
                    />
                )}
            />

            <ItemModal
                isModalOpen={isModalOpen}
                confirmAndCloseModal={confirmAndCloseModal}
                editingItem={editingItem}
                formData={formData}
                handleInputChange={handleInputChange}
                handleSubmit={handleSubmit}
                mainCategories={mainCategories}
                handleMainCategoryChange={handleMainCategoryChange}
                categoriesByMain={categoriesByMain}
                handleCategoryChange={handleCategoryChange}
                handleDescriptionChange={handleDescriptionChange}
                setMainImage={setMainImage}
                reorderImages={reorderImages}
                getImageSource={getImageSource}
                removeImage={removeImage}
                triggerImageInput={triggerImageInput}
                imageInputRef={imageInputRef}
                handleAddImages={handleAddImages}
                videoInputRef={videoInputRef}
                triggerVideoInput={triggerVideoInput}
                handleVideoChange={handleVideoChange}
                filtersForCategory={filtersForCategory}
                handleSpecificationChange={handleSpecificationChange}
                handleSubmitWithoutClose={handleSubmitWithoutClose}
                seoAutoSync={seoAutoSync}
                existingAliases={existingItemAliases}
                urlPrefix={productUrlPrefix}
                onSeoFieldChange={handleSeoFieldChange}
                onGenerateSeoField={handleGenerateSeoField}
                onGenerateAllSeo={handleGenerateAllSeo}
            />

            {/* Модальное окно гибкого экспорта по категориям */}
            <ItemExportModal
                isOpen={isExportModalOpen}
                onClose={() => setIsExportModalOpen(false)}
                items={items}
                mainCategories={mainCategories}
                allCategories={allCategories}
                currentFilteredItems={filteredItems}
            />

            {/* Модальное окно импорта товаров и обновления данных */}
            <ItemImportModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                catalogItems={items}
                onImportSuccess={loadItems}
            />

            {/* Модальное окно массового изменения цен */}
            <ItemBulkPriceModal
                isOpen={isBulkPriceModalOpen}
                onClose={() => setIsBulkPriceModalOpen(false)}
                selectedItems={selectedItemsList}
                onApplyPrices={handleApplyBulkPrices}
            />

            {/* Глобальный лоадер */}
            <Loader isVisible={isSaving} text="Синхронизация с сервером..." />
        </div>
    );
};

export default ItemTable;