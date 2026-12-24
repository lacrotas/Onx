import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import {
    FiDownload,
    FiUpload,
    FiDollarSign,
    FiX,
    FiZap,
    FiMoreHorizontal,
    FiCheck,
    FiSlash,
    FiEye,
    FiEyeOff,
    FiTag
} from 'react-icons/fi';
import { fetchAllMainCategory, fetchAllKategory } from '../../../http/KategoryApi';
import { fetchAllItem, postItem, deleteItemById, updateItemById, bulkUpdateItems } from '../../../http/itemApi';
import { fetchAllBadges } from '../../../http/badgeApi';
import { fetchAllFiltersByCategoryId, updateFilter } from '../../../http/filterApi';
import AdminPageHeader from '../shared/components/AdminPageHeader';
import { AdminTable } from '../shared/components/AdminTable';
import { updateSiteItemAutoSettings } from '../../../http/priceListApi';
import ItemTableRow from './components/itemTableRow/ItemTableRow';
import ItemModal from './components/itemModal/ItemModal';
import ItemExportModal from './components/itemExportModal/ItemExportModal';
import ItemImportModal from './components/itemImportModal/ItemImportModal';
import ItemBulkPriceModal from './components/itemBulkPriceModal/ItemBulkPriceModal';
import ItemBulkBadgeModal from './components/itemBulkBadgeModal/ItemBulkBadgeModal';
import BadgeManagerModal from './components/badgeManagerModal/BadgeManagerModal';
import ItemQuickAddModal from './components/itemQuickAddModal/ItemQuickAddModal';
import Loader from '../../../components/loader/Loader';
import { generateUniqueAlias, generateProductSeo } from '../shared/utils/seoGenerator';
import { toSortNumber, compareByName, compareItemsAdminDefault, compareItemsDefault } from '../../../utils/defaultSort';
import { normalizeBadgeIds, createBadgeMap, sortBadgesList } from '../../../utils/badges';
import { useMinimizableModal } from '../shared/context/AdminMinimizedModalsContext';
import { useAdminFeedback } from '../shared/context/AdminFeedbackContext';
import { useAdminShell } from '../shared/context/AdminShellContext';
import './ItemTable.scss';

const compareRu = (a, b) =>
    String(a ?? '').trim().localeCompare(String(b ?? '').trim(), 'ru', {
        sensitivity: 'base',
        numeric: true
    });

const serializeFormSnapshot = (data) => JSON.stringify({
    name: data.name || '',
    alias: data.alias || '',
    seo_title: data.seo_title || '',
    seo_desc: data.seo_desc || '',
    barcode: data.barcode || '',
    kategoryId: String(data.kategoryId || data.categoryId || ''),
    price: String(data.price ?? ''),
    description: data.description || '',
    videoUrl: data.videoUrl || '',
    isExist: Boolean(data.isExist),
    isShowed: Boolean(data.isShowed),
    autoStock: data.autoStock !== false,
    autoRrc: data.autoRrc !== false,
    sortOrder: String(data.sortOrder ?? 0),
    badgeIds: normalizeBadgeIds(data.badgeIds),
    specifications: data.specifications || {},
    images: (data.images || []).map((img) => (img?.file ? img.id : img?.url))
});

const ItemTable = () => {
    const { showToast, confirm } = useAdminFeedback();
    const { navIntent, clearNavIntent } = useAdminShell();

    const [items, setItems] = useState([]);
    const [filteredItems, setFilteredItems] = useState([]);
    const [mainCategories, setMainCategories] = useState([]);
    const [allCategories, setAllCategories] = useState([]);
    const [badges, setBadges] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedFilterCategory, setSelectedFilterCategory] = useState('');
    const [selectedFilterBadge, setSelectedFilterBadge] = useState(''); // '' | 'any' | 'none' | '<id>'
    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'outOfStock' | 'hidden'

    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'ascending' });

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);

    const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
    const moreMenuRef = useRef(null);

    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isBulkPriceModalOpen, setIsBulkPriceModalOpen] = useState(false);
    const [isBulkBadgeModalOpen, setIsBulkBadgeModalOpen] = useState(false);
    const [isBadgeManagerOpen, setIsBadgeManagerOpen] = useState(false);
    const [isQuickAddModalOpen, setIsQuickAddModalOpen] = useState(false);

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
        autoStock: true,
        autoRrc: true,
        wholesalePrice: null,
        sortOrder: 0,
        badgeIds: [],
        specifications: {}
    });

    const [seoAutoSync, setSeoAutoSync] = useState({
        alias: true,
        seo_title: true,
        seo_desc: true
    });

    const [filtersForCategory, setFiltersForCategory] = useState([]);
    const [quickAddRefreshToken, setQuickAddRefreshToken] = useState(0);
    const imageInputRef = useRef(null);
    const videoInputRef = useRef(null);
    const quickAddCloseRef = useRef(null);
    const formDataRef = useRef(formData);
    formDataRef.current = formData;
    const initialSnapshotRef = useRef('');
    const itemModalGuardRef = useRef(null);

    const [isSaving, setIsSaving] = useState(false);
    const [isInitialLoading, setIsInitialLoading] = useState(true);

    useEffect(() => {
        Promise.all([
            loadItems(),
            loadMainCategories(),
            loadAllCategories(),
            loadBadges()
        ]).finally(() => setIsInitialLoading(false));
    }, []);

    useEffect(() => {
        if (!isMoreMenuOpen) return;
        const handleClickOutside = (e) => {
            if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
                setIsMoreMenuOpen(false);
            }
        };
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setIsMoreMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isMoreMenuOpen]);

    const sortedSubCategories = useMemo(() => (
        allCategories
            .filter((cat) => Number(cat.parentId) > 0)
            .sort((a, b) => compareRu(a.name, b.name))
    ), [allCategories]);

    const modalCategories = useMemo(() => {
        const currentCategoryId = formData.kategoryId || formData.categoryId;
        if (!currentCategoryId) return sortedSubCategories;

        const alreadyIncluded = sortedSubCategories.some(
            (cat) => String(cat.id) === String(currentCategoryId)
        );
        if (alreadyIncluded) return sortedSubCategories;

        const legacyCategory = allCategories.find(
            (cat) => String(cat.id) === String(currentCategoryId)
        );
        if (!legacyCategory) return sortedSubCategories;

        return [...sortedSubCategories, legacyCategory].sort((a, b) => compareRu(a.name, b.name));
    }, [sortedSubCategories, allCategories, formData.kategoryId, formData.categoryId]);

    const getMainCategoryName = useCallback((mainKategoryId) => {
        if (!mainKategoryId && mainKategoryId !== 0) return 'Неизвестно';
        const mainCat = mainCategories.find((cat) => String(cat.id) === String(mainKategoryId));
        return mainCat ? (mainCat.name || '').trim() : 'Неизвестно';
    }, [mainCategories]);

    const getCategoryName = useCallback((kategoryId) => {
        if (!kategoryId && kategoryId !== 0) return 'Неизвестно';
        const category = allCategories.find((cat) => String(cat.id) === String(kategoryId));
        return category ? (category.name || '').trim() : 'Неизвестно';
    }, [allCategories]);

    const badgeMap = useMemo(() => createBadgeMap(badges), [badges]);

    const badgeUsageCounts = useMemo(() => {
        const counts = {};
        for (const item of items) {
            const ids = normalizeBadgeIds(item.badgeIds);
            for (const id of ids) {
                counts[id] = (counts[id] || 0) + 1;
            }
        }
        return counts;
    }, [items]);

    useEffect(() => {
        const query = searchTerm.trim().toLowerCase();
        let result = items.filter((item) => {
            const matchesName = (item.name || '').toLowerCase().includes(query);
            const matchesBarcode = (item.barcode || '').toLowerCase().includes(query);
            const matchesSearch = !query || matchesName || matchesBarcode;

            const itemCatId = item.categoryId || item.kategoryId;
            const matchesCategory = selectedFilterCategory === '' || String(itemCatId) === String(selectedFilterCategory);

            const itemBadgeIds = normalizeBadgeIds(item.badgeIds).filter((id) => badgeMap.has(id));
            const matchesBadge = selectedFilterBadge === ''
                || (selectedFilterBadge === 'any' && itemBadgeIds.length > 0)
                || (selectedFilterBadge === 'none' && itemBadgeIds.length === 0)
                || itemBadgeIds.includes(Number(selectedFilterBadge));

            const matchesStatus = statusFilter === 'all'
                || (statusFilter === 'outOfStock' && !item.isExist)
                || (statusFilter === 'hidden' && !item.isShowed);

            return matchesSearch && matchesCategory && matchesBadge && matchesStatus;
        });

        const savedOrder = (item) => toSortNumber(item.sortOrder);

        if (sortConfig.key) {
            result = [...result].sort((a, b) => {
                if (sortConfig.key === 'price') {
                    const diff = (parseFloat(a.price) || 0) - (parseFloat(b.price) || 0);
                    if (diff !== 0) return sortConfig.direction === 'ascending' ? diff : -diff;
                    return compareItemsDefault(a, b);
                }

                if (sortConfig.key === 'sortOrder') {
                    const diff = savedOrder(a) - savedOrder(b);
                    if (diff !== 0) return sortConfig.direction === 'ascending' ? diff : -diff;
                    return compareByName(a, b);
                }

                if (sortConfig.key === 'kategoryId' || sortConfig.key === 'categoryId') {
                    const aCatId = a.categoryId || a.kategoryId || 0;
                    const bCatId = b.categoryId || b.kategoryId || 0;
                    const diff = compareRu(getCategoryName(aCatId), getCategoryName(bCatId));
                    if (diff !== 0) return sortConfig.direction === 'ascending' ? diff : -diff;
                    const idDiff = Number(aCatId) - Number(bCatId);
                    if (idDiff !== 0) return sortConfig.direction === 'ascending' ? idDiff : -idDiff;
                    return compareItemsDefault(a, b);
                }

                let aValue = a[sortConfig.key];
                let bValue = b[sortConfig.key];

                if (sortConfig.key === 'mainKategoryId') {
                    aValue = getMainCategoryName(a.mainKategoryId);
                    bValue = getMainCategoryName(b.mainKategoryId);
                }

                const diff = compareRu(aValue, bValue);
                if (diff !== 0) return sortConfig.direction === 'ascending' ? diff : -diff;
                return compareItemsDefault(a, b);
            });
        } else {
            result = [...result].sort((a, b) => compareItemsAdminDefault(a, b, getCategoryName));
        }

        setFilteredItems(result);
    }, [searchTerm, selectedFilterCategory, selectedFilterBadge, statusFilter, items, sortConfig, getMainCategoryName, getCategoryName, badgeMap]);

    const loadBadges = async () => {
        try {
            const data = await fetchAllBadges({ force: true });
            setBadges(sortBadgesList(data));
        } catch (error) {
            console.error('Error loading badges:', error);
        }
    };

    const loadItems = async () => {
        try {
            const data = await fetchAllItem();
            setItems(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Error loading items:', error);
        }
    };

    const loadMainCategories = async () => {
        try {
            const data = await fetchAllMainCategory();
            setMainCategories(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Error loading main categories:', error);
        }
    };

    const loadAllCategories = async () => {
        try {
            const data = await fetchAllKategory();
            setAllCategories(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Error loading categories:', error);
        }
    };

    const loadFiltersForCategory = async (kategoryId, existingSpecifications = {}, options = {}) => {
        if (!kategoryId) {
            setFiltersForCategory([]);
            return;
        }

        try {
            const data = await fetchAllFiltersByCategoryId(kategoryId);
            setFiltersForCategory(data);

            if (options.preserveExisting) {
                setFormData((prev) => {
                    const newSpecs = {};
                    data.forEach((filter) => {
                        newSpecs[filter.name] = prev.specifications?.[filter.name] ?? '';
                    });
                    return { ...prev, specifications: newSpecs };
                });
                return;
            }

            const newSpecs = {};
            data.forEach((filter) => {
                newSpecs[filter.name] = existingSpecifications[filter.name] || '';
            });

            setFormData((prev) => {
                const updated = { ...prev, specifications: newSpecs };
                if (initialSnapshotRef.current !== '') {
                    initialSnapshotRef.current = serializeFormSnapshot(updated);
                }
                return updated;
            });
        } catch (error) {
            console.error('Error loading filters for category:', error);
            setFiltersForCategory([]);
        }
    };

    const requestSort = (key) => {
        if (sortConfig.key !== key) {
            setSortConfig({ key, direction: 'ascending' });
        } else if (sortConfig.direction === 'ascending') {
            setSortConfig({ key, direction: 'descending' });
        } else {
            setSortConfig({ key: null, direction: 'ascending' });
        }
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

    // Мгновенное оптимистичное сохранение переключателей и цены
    const handleInlineToggle = async (item, field, nextVal) => {
        const prevValue = item[field];
        setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, [field]: nextVal } : i)));

        try {
            const fd = new FormData();
            fd.append(field, nextVal);
            await updateItemById(item.id, fd);

            const msg = field === 'isExist'
                ? (nextVal ? 'Товар отмечен как в наличии' : 'Товар снят с наличия')
                : (nextVal ? 'Товар отображается на сайте' : 'Товар скрыт с сайта');
            showToast({ message: msg, type: 'success', duration: 2200 });
        } catch (error) {
            console.error(error);
            setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, [field]: prevValue } : i)));
            showToast({ message: 'Не удалось сохранить изменение', type: 'error' });
        }
    };

    const handleInlineAutoSettingToggle = async (item, field, nextVal) => {
        const prevSnapshot = { ...item };
        setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, [field]: nextVal } : i)));

        try {
            const updated = await updateSiteItemAutoSettings(item.id, {
                [field]: nextVal,
                recalculate: true
            });
            setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, ...updated, priceSummary: i.priceSummary } : i)));
            const label = field === 'autoRrc' ? 'Авто-РРЦ' : 'Авто-остаток';
            showToast({
                message: `${label}: ${nextVal ? 'включено' : 'выключено'}`,
                type: 'success',
                duration: 2200
            });
        } catch (error) {
            console.error(error);
            setItems((prev) => prev.map((i) => (i.id === item.id ? prevSnapshot : i)));
            showToast({ message: error.message || 'Не удалось обновить автонастройку', type: 'error' });
        }
    };

    const handleInlinePriceCommit = async (item, nextPrice) => {
        const prevPrice = item.price;
        setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, price: nextPrice } : i)));

        try {
            const fd = new FormData();
            fd.append('price', nextPrice);
            await updateItemById(item.id, fd);
            showToast({ message: `Цена обновлена: ${nextPrice} BYN`, type: 'success', duration: 2200 });
        } catch (error) {
            console.error(error);
            setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, price: prevPrice } : i)));
            showToast({ message: 'Не удалось обновить цену', type: 'error' });
        }
    };

    const handleInlineSortOrderCommit = async (item, nextSortOrder) => {
        const prevValue = toSortNumber(item.sortOrder);
        const parsed = parseInt(nextSortOrder, 10);
        const safeNext = Number.isNaN(parsed) ? 0 : parsed;
        setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, sortOrder: safeNext } : i)));

        try {
            const fd = new FormData();
            fd.append('sortOrder', String(safeNext));
            const res = await updateItemById(item.id, fd);
            if (!res) throw new Error('Update failed');
            showToast({ message: `Индекс обновлён: ${safeNext}`, type: 'success', duration: 2200 });
        } catch (error) {
            console.error(error);
            setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, sortOrder: prevValue } : i)));
            showToast({ message: 'Не удалось обновить индекс', type: 'error' });
        }
    };

    // Массовый выбор элементов таблицы
    const handleToggleSelect = (id) => {
        setSelectedItemIds((prev) => {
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
            filteredItems.forEach((item) => next.add(item.id));
            setSelectedItemIds(next);
        }
    };

    const handleDeselectAll = () => {
        setSelectedItemIds(new Set());
    };

    const applyBulkFieldUpdate = async (ids, field, value, successText) => {
        if (!ids.length) return;
        const previousSnapshot = items;
        const idSet = new Set(ids);

        setItems((prev) => prev.map((item) => (idSet.has(item.id) ? { ...item, [field]: value } : item)));

        try {
            await Promise.all(
                ids.map((id) => {
                    const fd = new FormData();
                    fd.append(field, value);
                    return updateItemById(id, fd);
                })
            );
            setSelectedItemIds(new Set());
            showToast({ message: `${successText} (${ids.length})`, type: 'success' });
        } catch (error) {
            console.error(error);
            setItems(previousSnapshot);
            showToast({ message: 'Ошибка при массовом обновлении', type: 'error' });
        }
    };

    const handleBulkSetStock = (isExist) => {
        applyBulkFieldUpdate(
            Array.from(selectedItemIds),
            'isExist',
            isExist,
            isExist ? 'Отмечены как в наличии' : 'Сняты с наличия'
        );
    };

    const handleBulkSetVisibility = (isShowed) => {
        applyBulkFieldUpdate(
            Array.from(selectedItemIds),
            'isShowed',
            isShowed,
            isShowed ? 'Показаны на сайте' : 'Скрыты с сайта'
        );
    };

    const handleApplyBulkPrices = async (updates) => {
        const entries = Object.entries(updates);
        if (entries.length === 0) return;

        const previousSnapshot = items;
        setItems((prev) => prev.map((item) => {
            const upd = updates[item.id];
            return upd ? { ...item, price: upd.price } : item;
        }));

        try {
            await Promise.all(
                entries.map(([idStr, { price }]) => {
                    const fd = new FormData();
                    fd.append('price', price);
                    return updateItemById(Number(idStr), fd);
                })
            );
            setSelectedItemIds(new Set());
            showToast({ message: `Цены обновлены у ${entries.length} товаров`, type: 'success' });
        } catch (error) {
            console.error(error);
            setItems(previousSnapshot);
            showToast({ message: 'Ошибка при обновлении цен', type: 'error' });
        }
    };

    const handleApplyBulkBadges = async (updates, successText) => {
        if (!Array.isArray(updates) || updates.length === 0) return;

        const previousSnapshot = items;
        const updatesMap = new Map(updates.map((u) => [u.id, u.badgeIds]));

        setItems((prev) => prev.map((item) => (
            updatesMap.has(item.id)
                ? { ...item, badgeIds: updatesMap.get(item.id) }
                : item
        )));

        try {
            const response = await bulkUpdateItems(updates);
            if (!response) {
                throw new Error('Не удалось обновить бейджи');
            }
            setSelectedItemIds(new Set());
            showToast({ message: successText || `Бейджи обновлены (${updates.length})`, type: 'success' });
        } catch (error) {
            console.error(error);
            setItems(previousSnapshot);
            showToast({ message: 'Ошибка при массовом обновлении бейджей', type: 'error' });
        }
    };

    const handleToggleFormBadge = (badgeId) => {
        const numId = Number(badgeId);
        setFormData((prev) => {
            const current = normalizeBadgeIds(prev.badgeIds);
            const next = current.includes(numId)
                ? current.filter((id) => id !== numId)
                : [...current, numId];
            return { ...prev, badgeIds: next };
        });
    };

    const handleBadgesChange = (nextBadges) => {
        setBadges(sortBadgesList(nextBadges));
    };

    const handleBadgeDeleted = (deletedId) => {
        const numId = Number(deletedId);
        setBadges((prev) => prev.filter((b) => Number(b.id) !== numId));
        setItems((prev) => prev.map((item) => {
            const current = normalizeBadgeIds(item.badgeIds);
            if (!current.includes(numId)) return item;
            return { ...item, badgeIds: current.filter((id) => id !== numId) };
        }));
        setFormData((prev) => {
            const current = normalizeBadgeIds(prev.badgeIds);
            if (!current.includes(numId)) return prev;
            return { ...prev, badgeIds: current.filter((id) => id !== numId) };
        });
        if (String(selectedFilterBadge) === String(numId)) {
            setSelectedFilterBadge('');
        }
    };

    const existingItemAliases = useMemo(() => (
        items
            .filter((i) => !editingItem || i.id !== editingItem.id)
            .map((i) => i.alias)
            .filter(Boolean)
    ), [items, editingItem]);

    const getCategoryNameForSeo = (catId) => {
        if (!catId && catId !== 0) return '';
        const found = allCategories.find((c) => String(c.id) === String(catId));
        return found ? (found.name || '').trim() : '';
    };

    const getMainCategoryIdForCategory = (catId, fallbackMainId = '') => {
        if (!catId && catId !== 0) return '';
        const category = allCategories.find((c) => String(c.id) === String(catId));
        if (category) {
            return Number(category.parentId) > 0 ? category.parentId : '';
        }
        return fallbackMainId;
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

    const createImageId = () => `img-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    const mapExistingImages = (rawImages) => (
        Array.isArray(rawImages)
            ? rawImages.map((img) => ({ id: createImageId(), url: img, file: null, name: img }))
            : []
    );

    const revokeImageBlobUrls = (imagesList) => {
        if (!Array.isArray(imagesList)) return;
        imagesList.forEach((imgObj) => {
            if (imgObj?.file && imgObj.url?.startsWith('blob:')) {
                URL.revokeObjectURL(imgObj.url);
            }
        });
    };

    const openAddModal = useCallback(() => {
        if (itemModalGuardRef.current && !itemModalGuardRef.current()) return;
        setEditingItem(null);

        const blankData = {
            name: '',
            alias: '',
            seo_title: '',
            seo_desc: '',
            barcode: '',
            mainKategoryId: '',
            kategoryId: '',
            categoryId: '',
            price: '',
            description: '',
            video: null,
            videoUrl: '',
            images: [],
            isExist: true,
            isShowed: true,
            autoStock: true,
            autoRrc: true,
            wholesalePrice: null,
            sortOrder: 0,
            badgeIds: [],
            specifications: {}
        };
        setFormData(blankData);
        initialSnapshotRef.current = serializeFormSnapshot(blankData);
        setFiltersForCategory([]);
        setSeoAutoSync({ alias: true, seo_title: true, seo_desc: true });
        setIsModalOpen(true);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (navIntent?.tab === 'products' && navIntent.payload?.openAdd) {
            openAddModal();
            clearNavIntent();
        }
    }, [navIntent, clearNavIntent, openAddModal]);

    const openEditModal = (item) => {
        if (!itemModalControl.guardOpen()) return;
        setEditingItem(item);

        const itemImages = mapExistingImages(item.images);
        const itemVideo = item.video || '';
        const itemSpecifications = item.specificationsJSONB || {};
        const currentCategoryId = item.categoryId || item.kategoryId || '';
        const currentMainCategoryId = getMainCategoryIdForCategory(currentCategoryId, item.mainKategoryId || '');

        const initialFormData = {
            name: item.name || '',
            alias: item.alias || '',
            seo_title: item.seo_title || '',
            seo_desc: item.seo_desc || '',
            barcode: item.barcode || '',
            mainKategoryId: currentMainCategoryId,
            kategoryId: currentCategoryId,
            categoryId: currentCategoryId,
            price: item.price ?? '',
            description: item.description || '',
            video: null,
            videoUrl: itemVideo,
            images: itemImages,
            isExist: item.isExist ?? true,
            isShowed: item.isShowed ?? true,
            autoStock: item.autoStock !== false,
            autoRrc: item.autoRrc !== false,
            wholesalePrice: item.wholesalePrice ?? null,
            sortOrder: item.sortOrder ?? 0,
            badgeIds: normalizeBadgeIds(item.badgeIds),
            specifications: itemSpecifications
        };

        setFormData(initialFormData);
        initialSnapshotRef.current = serializeFormSnapshot(initialFormData);
        setSeoAutoSync({ alias: false, seo_title: false, seo_desc: false });
        setIsModalOpen(true);

        if (currentCategoryId) {
            loadFiltersForCategory(currentCategoryId, itemSpecifications);
        } else {
            setFiltersForCategory([]);
        }
    };

    const openDuplicateModal = (item) => {
        if (!itemModalControl.guardOpen()) return;
        setEditingItem(null);

        const itemImages = mapExistingImages(item.images);
        const itemVideo = item.video || '';
        const itemSpecifications = item.specificationsJSONB || {};
        const currentCategoryId = item.categoryId || item.kategoryId || '';
        const currentMainCategoryId = getMainCategoryIdForCategory(currentCategoryId, item.mainKategoryId || '');

        const copyName = item.name + ' (Копия)';
        const allAliases = items.map((i) => i.alias).filter(Boolean);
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
            sortOrder: item.sortOrder ?? 0,
            badgeIds: normalizeBadgeIds(item.badgeIds),
            specifications: itemSpecifications
        }, fullSync, allAliases);

        setFormData(initialFormData);
        initialSnapshotRef.current = ''; // копия всегда считается несохранённым черновиком
        setSeoAutoSync(fullSync);
        setIsModalOpen(true);

        if (currentCategoryId) {
            loadFiltersForCategory(currentCategoryId, itemSpecifications);
        } else {
            setFiltersForCategory([]);
        }
    };

    const closeModal = () => {
        revokeImageBlobUrls(formDataRef.current.images);
        setIsModalOpen(false);
        setEditingItem(null);
        setFiltersForCategory([]);
    };

    const confirmAndCloseModal = async () => {
        const currentSnapshot = serializeFormSnapshot(formDataRef.current);
        if (currentSnapshot === initialSnapshotRef.current) {
            closeModal();
            return;
        }
        const ok = await confirm({
            title: 'Закрыть без сохранения?',
            message: 'Несохранённые изменения в карточке товара будут потеряны.',
            confirmText: 'Закрыть',
            cancelText: 'Остаться',
            variant: 'danger'
        });
        if (ok) {
            closeModal();
        }
    };

    const itemModalTitle = editingItem
        ? `Редактирование: ${formData.name || editingItem.name || 'Товар'}`
        : (formData.name ? `Новый товар: ${formData.name}` : 'Добавление товара');

    const itemModalControl = useMinimizableModal({
        id: 'products-item',
        sectionId: 'products',
        sectionLabel: 'Товары',
        title: itemModalTitle,
        isOpen: isModalOpen,
        onClose: confirmAndCloseModal,
        onRestore: () => {
            loadMainCategories();
            loadAllCategories();
            const currentCatId = formDataRef.current.categoryId || formDataRef.current.kategoryId;
            if (currentCatId) {
                loadFiltersForCategory(currentCatId, {}, { preserveExisting: true });
            }
        }
    });
    itemModalGuardRef.current = itemModalControl.guardOpen;

    const quickAddModalControl = useMinimizableModal({
        id: 'products-quick-add',
        sectionId: 'products',
        sectionLabel: 'Быстрое добавление',
        title: 'Быстрое добавление товаров',
        isOpen: isQuickAddModalOpen,
        onClose: () => {
            if (quickAddCloseRef.current) {
                quickAddCloseRef.current();
            } else {
                setIsQuickAddModalOpen(false);
            }
        },
        onRestore: () => {
            loadMainCategories();
            loadAllCategories();
            setQuickAddRefreshToken((prev) => prev + 1);
        }
    });

    const openQuickAddModal = () => {
        if (!quickAddModalControl.guardOpen()) return;
        setIsQuickAddModalOpen(true);
    };

    const handleInputChange = (e) => {
        const { name, value, type, checked } = e.target;
        const val = type === 'checkbox' ? checked : value;
        setFormData((prev) => {
            const next = { ...prev, [name]: val };
            if (name === 'name' && !editingItem) {
                return applyProductAutoSeo(next, seoAutoSync);
            }
            return next;
        });
    };

    const handleDescriptionChange = (value) => {
        setFormData((prev) => {
            const next = { ...prev, description: value };
            if (!editingItem && seoAutoSync.seo_desc) {
                return applyProductAutoSeo(next, { alias: false, seo_title: false, seo_desc: true });
            }
            return next;
        });
    };

    const handleSeoFieldChange = (field, value) => {
        setSeoAutoSync((prev) => ({ ...prev, [field]: false }));
        setFormData((prev) => ({ ...prev, [field]: value }));
    };

    const handleGenerateSeoField = (field) => {
        if (!editingItem) {
            setSeoAutoSync((prev) => ({ ...prev, [field]: true }));
        }
        setFormData((prev) => applyProductAutoSeo(prev, {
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
        setFormData((prev) => applyProductAutoSeo(prev, {
            alias: shouldGenerateAlias,
            seo_title: true,
            seo_desc: true
        }));
    };

    const handleSpecificationChange = (filterNameOrFilter, value) => {
        const filterName = typeof filterNameOrFilter === 'string'
            ? filterNameOrFilter
            : filterNameOrFilter.name;

        setFormData((prev) => ({
            ...prev,
            specifications: {
                ...prev.specifications,
                [filterName]: value
            }
        }));
    };

    const handleCategoryChange = (e) => {
        const value = e.target.value;
        const derivedMainCategoryId = getMainCategoryIdForCategory(value, '');
        const currentSpecs = formData.specifications;

        setFormData((prev) => {
            const next = {
                ...prev,
                kategoryId: value,
                categoryId: value,
                mainKategoryId: derivedMainCategoryId
            };
            if (!editingItem && (seoAutoSync.seo_title || seoAutoSync.seo_desc)) {
                return applyProductAutoSeo(next, {
                    alias: false,
                    seo_title: seoAutoSync.seo_title,
                    seo_desc: seoAutoSync.seo_desc
                });
            }
            return next;
        });

        if (value) {
            loadFiltersForCategory(value, currentSpecs);
        } else {
            setFiltersForCategory([]);
            setFormData((prev) => ({ ...prev, specifications: {} }));
        }
    };

    const handleAddImages = (files) => {
        const fileList = Array.from(files || []);
        if (fileList.length === 0) return;

        const newImageObjects = fileList.map((file) => ({
            id: createImageId(),
            url: URL.createObjectURL(file),
            file: file,
            name: file.name
        }));

        setFormData((prev) => ({
            ...prev,
            images: [...prev.images, ...newImageObjects]
        }));
    };

    const reorderImages = (oldIndex, newIndex) => {
        setFormData((prev) => ({
            ...prev,
            images: arrayMove(prev.images, oldIndex, newIndex)
        }));
    };

    const setMainImage = (index) => {
        if (index === 0) return;
        setFormData((prev) => {
            const newImages = [...prev.images];
            const [selectedImage] = newImages.splice(index, 1);
            newImages.unshift(selectedImage);
            return { ...prev, images: newImages };
        });
    };

    const handleVideoChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            const videoUrl = URL.createObjectURL(file);
            setFormData((prev) => ({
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
        setFormData((prev) => {
            const imageToRemove = prev.images[index];
            if (imageToRemove?.file && imageToRemove.url?.startsWith('blob:')) {
                URL.revokeObjectURL(imageToRemove.url);
            }
            const newImages = [...prev.images];
            newImages.splice(index, 1);
            return { ...prev, images: newImages };
        });
    };

    const getImageSource = (imageObj) => {
        if (imageObj.file) return imageObj.url;
        return `${process.env.REACT_APP_API_URL}static/images/${imageObj.url}`;
    };

    const fillFormData = (myFormData) => {
        const catId = formData.kategoryId || formData.categoryId || '';
        myFormData.append('mainKategoryId', formData.mainKategoryId);
        myFormData.append('kategoryId', catId);
        myFormData.append('categoryId', catId);
        myFormData.append('name', formData.name);
        myFormData.append('alias', (formData.alias || '').trim());
        myFormData.append('seo_title', (formData.seo_title || '').trim());
        myFormData.append('seo_desc', (formData.seo_desc || '').trim());
        myFormData.append('barcode', (formData.barcode || '').trim());

        const imageOrder = formData.images.map((imgObj) =>
            imgObj.file ? { type: 'new' } : { type: 'existing', url: imgObj.url }
        );
        myFormData.append('imageOrder', JSON.stringify(imageOrder));

        formData.images.forEach((imgObj) => {
            myFormData.append('imageStrings', imgObj.url);
            if (imgObj.file) {
                myFormData.append('images', imgObj.file);
            }
        });

        myFormData.append('video', formData.video);
        myFormData.append('price', formData.price);
        myFormData.append('description', formData.description);
        myFormData.append('specificationsJSONB', JSON.stringify(formData.specifications));
        myFormData.append('isExist', formData.isExist);
        myFormData.append('isShowed', formData.isShowed);
        myFormData.append('autoStock', formData.autoStock !== false);
        myFormData.append('autoRrc', formData.autoRrc !== false);
        const rawSort = formData.sortOrder;
        myFormData.append('sortOrder', rawSort === '' || rawSort === undefined || rawSort === null ? '0' : String(rawSort));
        myFormData.append('badgeIds', JSON.stringify(normalizeBadgeIds(formData.badgeIds)));
    };

    const updateFilterAttributeValues = async (newSpecifications) => {
        try {
            const currentCatId = formData.kategoryId || formData.categoryId;
            if (!currentCatId || !newSpecifications) return;

            const allFilters = await fetchAllFiltersByCategoryId(currentCatId);
            if (!allFilters || !Array.isArray(allFilters)) return;

            const updatePromises = [];
            for (const filter of allFilters) {
                if (filter.buttonType !== 'select' && filter.buttonType !== 'color') {
                    continue;
                }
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
                    const targetCatId = filter.categoryId !== undefined && filter.categoryId !== null
                        ? filter.categoryId
                        : (filter.kategoryId || currentCatId);

                    updatePromises.push(updateFilter(filter.id, {
                        name: filter.name,
                        buttonType: filter.buttonType,
                        categoryId: Number(targetCatId),
                        kategoryId: Number(targetCatId),
                        addition: filter.addition || '',
                        attributeValues: Array.from(allValues),
                        filterIndex: filter.filterIndex
                    }));
                }
            }

            if (updatePromises.length > 0) {
                await Promise.all(updatePromises);
            }
        } catch (error) {
            console.error('Ошибка при обновлении значений фильтров:', error);
        }
    };

    const handleQuickAddFilterValue = async (filter, rawNewValue) => {
        const trimmed = String(rawNewValue || '').trim();
        if (!trimmed || !filter) return false;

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

        if (currentValues.includes(trimmed)) {
            handleSpecificationChange(filter.name, trimmed);
            return true;
        }

        const nextValues = [...currentValues, trimmed];
        const targetCatId = filter.categoryId !== undefined && filter.categoryId !== null
            ? filter.categoryId
            : (filter.kategoryId || formData.kategoryId || formData.categoryId);

        try {
            await updateFilter(filter.id, {
                name: filter.name,
                buttonType: filter.buttonType,
                categoryId: Number(targetCatId),
                kategoryId: Number(targetCatId),
                addition: filter.addition || '',
                attributeValues: nextValues,
                filterIndex: filter.filterIndex
            });

            setFiltersForCategory((prev) => prev.map((f) => (
                f.id === filter.id ? { ...f, attributeValues: nextValues } : f
            )));
            handleSpecificationChange(filter.name, trimmed);
            showToast({ message: `Значение «${trimmed}» добавлено в «${filter.name}»`, type: 'success' });
            return true;
        } catch (error) {
            console.error(error);
            showToast({ message: error?.message || 'Не удалось добавить значение фильтра', type: 'error' });
            return false;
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

            await updateFilterAttributeValues(formData.specifications);
            closeModal();
            await loadItems();
            showToast({
                message: editingItem ? 'Товар обновлён' : 'Товар добавлен',
                type: 'success'
            });
        } catch (error) {
            console.error(error);
            showToast({ message: 'Ошибка при сохранении товара', type: 'error' });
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
            initialSnapshotRef.current = serializeFormSnapshot(formDataRef.current);
            showToast({ message: 'Товар добавлен, можно продолжать', type: 'success' });
        } catch (error) {
            console.error(error);
            showToast({ message: 'Ошибка при сохранении товара', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (id) => {
        const itemToDelete = items.find((item) => item.id === id);
        const ok = await confirm({
            title: 'Удалить товар?',
            message: itemToDelete?.name
                ? `«${itemToDelete.name}» будет удалён из каталога без возможности восстановления.`
                : 'Товар будет удалён без возможности восстановления.',
            confirmText: 'Удалить',
            cancelText: 'Отмена',
            variant: 'danger'
        });
        if (!ok) return;

        setIsSaving(true);
        try {
            await deleteItemById(id);

            setSelectedItemIds((prev) => {
                if (!prev.has(id)) return prev;
                const next = new Set(prev);
                next.delete(id);
                return next;
            });
            await loadItems();
            showToast({ message: 'Товар удалён', type: 'success' });
        } catch (error) {
            console.error(error);
            showToast({ message: 'Ошибка при удалении товара', type: 'error' });
        } finally {
            setIsSaving(false);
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
                    ref={(el) => { if (el) el.indeterminate = isPartiallySelected; }}
                    onChange={handleToggleSelectAll}
                    title="Выбрать все"
                    aria-label="Выбрать все товары"
                />
            ),
            width: '42px',
            align: 'center'
        },
        { label: 'Категория', sortKey: 'categoryId', width: '170px' },
        { label: 'Фото', width: '74px' },
        { label: 'Название и артикул', sortKey: 'name' },
        { label: 'Прайс', width: '164px' },
        { label: 'Цена', sortKey: 'price', width: '150px' },
        { label: 'Индекс', sortKey: 'sortOrder', width: '96px', title: 'Чем меньше число, тем выше товар. При совпадении — по названию' },
        { label: 'Наличие', width: '96px' },
        { label: 'Показан', width: '96px' },
        { label: 'Действия', align: 'right', width: '124px' }
    ];

    const selectedItemsList = items.filter((i) => selectedItemIds.has(i.id));

    const selectedSubCat = allCategories.find(
        (c) => String(c.id) === String(formData.kategoryId || formData.categoryId)
    );
    const resolvedMainCatId = getMainCategoryIdForCategory(selectedSubCat?.id, formData.mainKategoryId);
    const selectedMainCat = mainCategories.find(
        (m) => String(m.id) === String(resolvedMainCatId)
    );
    const productPathParts = [selectedMainCat?.alias, selectedSubCat?.alias].filter(Boolean);
    const productUrlPrefix = productPathParts.length > 0
        ? `onx.by/${productPathParts.join('/')}/`
        : 'onx.by/';

    return (
        <div className="admin-page-container admin-item-editor">
            <AdminPageHeader
                title="Товары"
                count={filteredItems.length}
                searchTerm={searchTerm}
                onSearch={handleSearch}
                searchPlaceholder="Поиск по названию или артикулу..."
                onAdd={openAddModal}
                addButtonText="Добавить товар"
                extraActions={
                    <div className="header-extra-group">
                        <button
                            type="button"
                            className="btn-manage-badges"
                            onClick={() => setIsBadgeManagerOpen(true)}
                            title="Создать и настроить бейджи (стикеры) для товаров"
                        >
                            <FiTag />
                            <span>Бейджи</span>
                            {badges.length > 0 && (
                                <span className="badges-count-chip">{badges.length}</span>
                            )}
                        </button>

                        <div className="more-actions-dropdown" ref={moreMenuRef}>
                        <button
                            type="button"
                            className={`btn-more-actions ${isMoreMenuOpen ? 'open' : ''}`}
                            onClick={() => setIsMoreMenuOpen((prev) => !prev)}
                            aria-expanded={isMoreMenuOpen}
                            aria-haspopup="menu"
                            title="Дополнительные инструменты"
                        >
                            <FiMoreHorizontal />
                            <span>Ещё</span>
                        </button>

                        {isMoreMenuOpen && (
                            <div className="more-actions-menu" role="menu">
                                <button
                                    type="button"
                                    role="menuitem"
                                    className="more-menu-item"
                                    onClick={() => {
                                        setIsMoreMenuOpen(false);
                                        openQuickAddModal();
                                    }}
                                >
                                    <FiZap className="menu-item-icon" />
                                    <div className="menu-item-text">
                                        <span className="item-title">Быстрое добавление</span>
                                        <span className="item-hint">Табличный ввод и загрузка из папок</span>
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    role="menuitem"
                                    className="more-menu-item"
                                    onClick={() => {
                                        setIsMoreMenuOpen(false);
                                        setIsImportModalOpen(true);
                                    }}
                                >
                                    <FiUpload className="menu-item-icon" />
                                    <div className="menu-item-text">
                                        <span className="item-title">Импорт из Excel</span>
                                        <span className="item-hint">Загрузка товаров и цен из .xlsx</span>
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    role="menuitem"
                                    className="more-menu-item"
                                    onClick={() => {
                                        setIsMoreMenuOpen(false);
                                        setIsExportModalOpen(true);
                                    }}
                                >
                                    <FiDownload className="menu-item-icon" />
                                    <div className="menu-item-text">
                                        <span className="item-title">Экспорт в Excel</span>
                                        <span className="item-hint">Выгрузка по выбранным категориям</span>
                                    </div>
                                </button>
                            </div>
                        )}
                        </div>
                    </div>
                }
            >
                <div className="status-segmented" role="tablist" aria-label="Фильтр по статусу">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={statusFilter === 'all'}
                        className={`segmented-item ${statusFilter === 'all' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('all')}
                    >
                        Все
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={statusFilter === 'outOfStock'}
                        className={`segmented-item ${statusFilter === 'outOfStock' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('outOfStock')}
                    >
                        Нет в наличии
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={statusFilter === 'hidden'}
                        className={`segmented-item ${statusFilter === 'hidden' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('hidden')}
                    >
                        Скрытые
                    </button>
                </div>

                <select
                    value={selectedFilterCategory}
                    onChange={handleFilterCategoryChange}
                    className="admin-form-select"
                    aria-label="Фильтр по категории"
                >
                    <option value="">Все категории</option>
                    {sortedSubCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>{(cat.name || '').trim()}</option>
                    ))}
                </select>

                <select
                    value={selectedFilterBadge}
                    onChange={(e) => setSelectedFilterBadge(e.target.value)}
                    className="admin-form-select admin-badge-filter-select"
                    aria-label="Фильтр по бейджу"
                >
                    <option value="">Все бейджи</option>
                    <option value="any">С любым бейджем</option>
                    <option value="none">Без бейджей</option>
                    {badges.map((badge) => (
                        <option key={badge.id} value={badge.id}>
                            {badge.name} ({badgeUsageCounts[badge.id] || 0})
                        </option>
                    ))}
                </select>
            </AdminPageHeader>

            <AdminTable
                columns={COLUMNS}
                data={filteredItems}
                sortConfig={sortConfig}
                onSort={requestSort}
                getSortIndicator={getSortIndicator}
                isLoading={isInitialLoading}
                emptyMessage="Товары не найдены"
                renderRow={(item) => (
                    <ItemTableRow
                        key={item.id}
                        item={item}
                        badgeMap={badgeMap}
                        isSelected={selectedItemIds.has(item.id)}
                        onToggleSelect={handleToggleSelect}
                        getCategoryName={getCategoryName}
                        onInlineToggle={handleInlineToggle}
                        onInlineAutoSettingToggle={handleInlineAutoSettingToggle}
                        onInlinePriceCommit={handleInlinePriceCommit}
                        onInlineSortOrderCommit={handleInlineSortOrderCommit}
                        openEditModal={openEditModal}
                        openDuplicateModal={openDuplicateModal}
                        handleDelete={handleDelete}
                    />
                )}
            />

            {selectedItemIds.size > 0 && (
                <div className="admin-bulk-dock" role="region" aria-label="Массовые действия">
                    <span className="bulk-selection-count">
                        Выбрано: <strong>{selectedItemIds.size}</strong>
                    </span>

                    <div className="bulk-divider" />

                    <div className="bulk-actions-row">
                        <button
                            type="button"
                            className="btn-bulk-pill"
                            onClick={() => handleBulkSetStock(true)}
                            title="Отметить выбранные товары как «В наличии»"
                        >
                            <FiCheck />
                            <span>В наличии</span>
                        </button>
                        <button
                            type="button"
                            className="btn-bulk-pill"
                            onClick={() => handleBulkSetStock(false)}
                            title="Снять выбранные товары с наличия"
                        >
                            <FiSlash />
                            <span>Нет в наличии</span>
                        </button>
                        <button
                            type="button"
                            className="btn-bulk-pill"
                            onClick={() => handleBulkSetVisibility(true)}
                            title="Показывать выбранные товары на сайте"
                        >
                            <FiEye />
                            <span>Показать</span>
                        </button>
                        <button
                            type="button"
                            className="btn-bulk-pill"
                            onClick={() => handleBulkSetVisibility(false)}
                            title="Скрыть выбранные товары с сайта"
                        >
                            <FiEyeOff />
                            <span>Скрыть</span>
                        </button>
                        <button
                            type="button"
                            className="btn-bulk-pill"
                            onClick={() => setIsBulkBadgeModalOpen(true)}
                            title="Добавить или убрать бейджи у выбранных товаров"
                        >
                            <FiTag />
                            <span>Бейджи…</span>
                        </button>
                        <button
                            type="button"
                            className="btn-bulk-pill is-accent"
                            onClick={() => setIsBulkPriceModalOpen(true)}
                        >
                            <FiDollarSign />
                            <span>Цены…</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        className="btn-bulk-clear"
                        onClick={handleDeselectAll}
                        title="Снять выделение"
                        aria-label="Снять выделение"
                    >
                        <FiX />
                    </button>
                </div>
            )}

            <ItemModal
                isModalOpen={isModalOpen}
                isMinimized={itemModalControl.isMinimized}
                onMinimize={itemModalControl.minimize}
                portalTarget={itemModalControl.portalTarget}
                confirmAndCloseModal={confirmAndCloseModal}
                editingItem={editingItem}
                formData={formData}
                handleInputChange={handleInputChange}
                handleSubmit={handleSubmit}
                categories={modalCategories}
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
                onQuickAddFilterValue={handleQuickAddFilterValue}
                handleSubmitWithoutClose={handleSubmitWithoutClose}
                seoAutoSync={seoAutoSync}
                existingAliases={existingItemAliases}
                urlPrefix={productUrlPrefix}
                onSeoFieldChange={handleSeoFieldChange}
                onGenerateSeoField={handleGenerateSeoField}
                onGenerateAllSeo={handleGenerateAllSeo}
                badges={badges}
                onToggleBadge={handleToggleFormBadge}
                onOpenBadgeManager={() => setIsBadgeManagerOpen(true)}
            />

            <ItemExportModal
                isOpen={isExportModalOpen}
                onClose={() => setIsExportModalOpen(false)}
                items={items}
                mainCategories={mainCategories}
                allCategories={allCategories}
                currentFilteredItems={filteredItems}
            />

            <ItemImportModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                catalogItems={items}
                onImportSuccess={loadItems}
            />

            <ItemQuickAddModal
                isOpen={isQuickAddModalOpen}
                isMinimized={quickAddModalControl.isMinimized}
                onMinimize={quickAddModalControl.minimize}
                portalTarget={quickAddModalControl.portalTarget}
                refreshToken={quickAddRefreshToken}
                closeRequestRef={quickAddCloseRef}
                onClose={() => setIsQuickAddModalOpen(false)}
                categories={sortedSubCategories}
                mainCategories={mainCategories}
                allCategories={allCategories}
                existingAliases={items.map((i) => i.alias).filter(Boolean)}
                onSuccess={loadItems}
            />

            <ItemBulkPriceModal
                isOpen={isBulkPriceModalOpen}
                onClose={() => setIsBulkPriceModalOpen(false)}
                selectedItems={selectedItemsList}
                onApplyPrices={handleApplyBulkPrices}
            />

            <ItemBulkBadgeModal
                isOpen={isBulkBadgeModalOpen}
                onClose={() => setIsBulkBadgeModalOpen(false)}
                selectedItems={selectedItemsList}
                badges={badges}
                onApplyBadges={handleApplyBulkBadges}
                onOpenBadgeManager={() => setIsBadgeManagerOpen(true)}
            />

            <BadgeManagerModal
                isOpen={isBadgeManagerOpen}
                onClose={() => setIsBadgeManagerOpen(false)}
                badges={badges}
                badgeUsageCounts={badgeUsageCounts}
                onBadgesChange={handleBadgesChange}
                onBadgeDeleted={handleBadgeDeleted}
            />

            <Loader isVisible={isSaving} text="Сохранение..." />
        </div>
    );
};

export default ItemTable;
