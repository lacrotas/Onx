import React, { useState, useRef, useEffect, useMemo } from 'react';
import ReactDOM from 'react-dom';
import * as XLSX from 'xlsx';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import {
    FiX,
    FiMinus,
    FiArrowLeft,
    FiSearch,
    FiDownload,
    FiUpload,
    FiPlus,
    FiCopy,
    FiTrash2,
    FiImage,
    FiVideo,
    FiFileText,
    FiSliders,
    FiStar,
    FiChevronLeft,
    FiChevronRight,
    FiCheck,
    FiAlertCircle,
    FiRefreshCw
} from 'react-icons/fi';
import { fetchAllFiltersByCategoryId } from '../../../../../http/filterApi';
import { bulkCreateItems, createItemSilent } from '../../../../../http/itemApi';
import { generateUniqueAlias, generateProductSeo, stripHtmlToText } from '../../../shared/utils/seoGenerator';
import SeoFieldsSection from '../../../shared/components/SeoFieldsSection';
import { ModalWindowControls } from '../../../shared/components/ModalWindowControls';
import {
    isFileDragEvent,
    extractFilesFromDataTransfer,
    filterValidImageFiles
} from '../../utils/imageDropUtils';
import {
    buildProductCreationPayload,
    buildProductFormData,
    exportCategoryQuickAddExcel,
    parseCategoryQuickAddExcel,
    sortCategoryFilters
} from '../../utils/productImportHelpers';
import './ItemQuickAddModal.scss';

const createRowId = () => `qrow-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const createImgId = () => `qimg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const mapFilesToImageItems = (files) =>
    (files || []).map((file) => ({
        id: createImgId(),
        file,
        url: URL.createObjectURL(file),
        name: file.name
    }));

const revokeRowImages = (images) => {
    (images || []).forEach((img) => {
        if (img?.url && img.url.startsWith('blob:')) {
            URL.revokeObjectURL(img.url);
        }
    });
};

const createEmptyRow = () => ({
    id: createRowId(),
    name: '',
    price: '',
    barcode: '',
    isExist: true,
    isShowed: true,
    description: '',
    alias: '',
    seo_title: '',
    seo_desc: '',
    seoAutoSync: { alias: true, seo_title: true, seo_desc: true },
    specifications: {},
    images: [],
    video: null,
    videoName: '',
    error: ''
});

const isRowUntouched = (row) => {
    if (!row) return true;
    const hasSpecs = Object.values(row.specifications || {}).some(
        (v) => v !== undefined && v !== null && String(v).trim() !== ''
    );
    return (
        !String(row.name || '').trim() &&
        !String(row.price || '').trim() &&
        !String(row.barcode || '').trim() &&
        !String(row.description || '').trim() &&
        !String(row.alias || '').trim() &&
        !String(row.seo_title || '').trim() &&
        !String(row.seo_desc || '').trim() &&
        !hasSpecs &&
        (!row.images || row.images.length === 0) &&
        !row.video
    );
};

const parseFilterAttributeValues = (raw) => {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
        try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }
    return [];
};

const QUILL_MODULES = {
    toolbar: [
        [{ header: [1, 2, false] }],
        ['bold', 'italic', 'underline', 'strike'],
        [{ list: 'ordered' }, { list: 'bullet' }],
        ['clean']
    ]
};

const ItemQuickAddModal = ({
    isOpen,
    isMinimized = false,
    onMinimize,
    portalTarget,
    refreshToken = 0,
    closeRequestRef,
    onClose,
    categories = [],
    mainCategories = [],
    allCategories = [],
    existingAliases = [],
    onSuccess
}) => {
    const [selectedCategoryId, setSelectedCategoryId] = useState('');
    const [categorySearch, setCategorySearch] = useState('');
    const [filtersForCategory, setFiltersForCategory] = useState([]);
    const [isLoadingFilters, setIsLoadingFilters] = useState(false);

    const [rows, setRows] = useState(() => [createEmptyRow()]);
    const [photoEditorRowId, setPhotoEditorRowId] = useState(null);
    const [descEditorRowId, setDescEditorRowId] = useState(null);
    const [seoEditorRowId, setSeoEditorRowId] = useState(null);
    const [dragOverRowId, setDragOverRowId] = useState(null);

    const [isSaving, setIsSaving] = useState(false);
    const [saveProgress, setSaveProgress] = useState({ current: 0, total: 0 });
    const [notice, setNotice] = useState(null); // { type: 'error' | 'info', text: '' }

    const excelInputRef = useRef(null);
    const rowPhotoInputRef = useRef(null);
    const rowVideoInputRef = useRef(null);
    const activePhotoTargetRef = useRef(null);
    const activeVideoTargetRef = useRef(null);
    const categorySearchRef = useRef(null);
    const rowsRef = useRef(rows);
    rowsRef.current = rows;

    useEffect(() => {
        if (isOpen && !selectedCategoryId) {
            setTimeout(() => categorySearchRef.current?.focus(), 40);
        }
        if (!isOpen) {
            rowsRef.current.forEach((row) => revokeRowImages(row.images));
            setSelectedCategoryId('');
            setCategorySearch('');
            setFiltersForCategory([]);
            setIsLoadingFilters(false);
            setRows([createEmptyRow()]);
            setPhotoEditorRowId(null);
            setDescEditorRowId(null);
            setSeoEditorRowId(null);
            setDragOverRowId(null);
            setIsSaving(false);
            setSaveProgress({ current: 0, total: 0 });
            setNotice(null);
        }
    }, [isOpen, selectedCategoryId]);

    const mainCategoryMap = useMemo(() => {
        const map = new Map();
        (mainCategories || []).forEach((m) => map.set(String(m.id), (m.name || '').trim()));
        return map;
    }, [mainCategories]);

    const filteredCategories = useMemo(() => {
        const q = categorySearch.trim().toLowerCase();
        if (!q) return categories;
        return categories.filter((cat) => {
            const subName = String(cat.name || '').toLowerCase();
            const mainName = String(mainCategoryMap.get(String(cat.parentId)) || '').toLowerCase();
            return subName.includes(q) || mainName.includes(q);
        });
    }, [categories, categorySearch, mainCategoryMap]);

    const selectedCategory = useMemo(
        () => allCategories.find((c) => String(c.id) === String(selectedCategoryId)) || null,
        [allCategories, selectedCategoryId]
    );

    const selectedMainCategory = useMemo(() => {
        if (!selectedCategory || !Number(selectedCategory.parentId)) return null;
        return mainCategories.find((m) => String(m.id) === String(selectedCategory.parentId)) || null;
    }, [selectedCategory, mainCategories]);

    const urlPrefix = useMemo(() => {
        const parts = [selectedMainCategory?.alias, selectedCategory?.alias].filter(Boolean);
        return parts.length > 0 ? `onx.by/${parts.join('/')}/` : 'onx.by/';
    }, [selectedMainCategory, selectedCategory]);

    const datalistOptionsByFilter = useMemo(() => {
        const map = new Map();
        filtersForCategory.forEach((filter) => {
            const valSet = new Set(parseFilterAttributeValues(filter.attributeValues).map((v) => String(v).trim()).filter(Boolean));
            rows.forEach((row) => {
                const v = row.specifications?.[filter.name];
                if (v !== undefined && v !== null && String(v).trim() !== '') {
                    valSet.add(String(v).trim());
                }
            });
            map.set(filter.id, Array.from(valSet).sort((a, b) => a.localeCompare(b, 'ru', { numeric: true, sensitivity: 'base' })));
        });
        return map;
    }, [filtersForCategory, rows]);

    const filledRowsCount = useMemo(
        () => rows.filter((row) => !isRowUntouched(row)).length,
        [rows]
    );

    const activePhotoRow = useMemo(
        () => rows.find((r) => r.id === photoEditorRowId) || null,
        [rows, photoEditorRowId]
    );

    const activeDescRow = useMemo(
        () => rows.find((r) => r.id === descEditorRowId) || null,
        [rows, descEditorRowId]
    );

    const activeSeoRow = useMemo(
        () => rows.find((r) => r.id === seoEditorRowId) || null,
        [rows, seoEditorRowId]
    );

    const loadCategoryFilters = async (catId) => {
        setIsLoadingFilters(true);
        try {
            const data = await fetchAllFiltersByCategoryId(catId);
            setFiltersForCategory(sortCategoryFilters(Array.isArray(data) ? data : []));
        } catch (err) {
            console.error('Failed to load category filters:', err);
            setFiltersForCategory([]);
        } finally {
            setIsLoadingFilters(false);
        }
    };

    useEffect(() => {
        if (isOpen && !isMinimized && selectedCategoryId && refreshToken > 0) {
            loadCategoryFilters(selectedCategoryId);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshToken]);

    const handleRequestClose = () => {
        if (isSaving) return;
        if (rows.some((r) => !isRowUntouched(r))) {
            if (!window.confirm('Закрыть быстрое добавление? Несохранённые данные будут потеряны.')) {
                return;
            }
        }
        onClose();
    };

    if (closeRequestRef) {
        closeRequestRef.current = handleRequestClose;
    }

    if (!isOpen || isMinimized) return null;

    const handleSelectCategory = async (catId) => {
        if (!catId) return;
        const nextId = String(catId);
        if (nextId === String(selectedCategoryId)) return;

        if (selectedCategoryId && rows.some((r) => !isRowUntouched(r))) {
            if (!window.confirm('Сменить категорию? Текущие заполненные строки будут очищены.')) {
                return;
            }
            rows.forEach((r) => revokeRowImages(r.images));
            setRows([createEmptyRow()]);
        }

        setSelectedCategoryId(nextId);
        setPhotoEditorRowId(null);
        setDescEditorRowId(null);
        setSeoEditorRowId(null);
        setNotice(null);
        await loadCategoryFilters(nextId);
    };

    const handleFileDropGuard = (e) => {
        if (isFileDragEvent(e)) {
            e.preventDefault();
            e.stopPropagation();
        }
    };

    const applyAutoSeoToRow = (row, overrides = {}) => {
        const sync = row.seoAutoSync || { alias: true, seo_title: true, seo_desc: true };
        const shouldSyncAlias = overrides.alias !== undefined ? overrides.alias : sync.alias;
        const shouldSyncTitle = overrides.seo_title !== undefined ? overrides.seo_title : sync.seo_title;
        const shouldSyncDesc = overrides.seo_desc !== undefined ? overrides.seo_desc : sync.seo_desc;

        const takenElsewhere = [
            ...existingAliases,
            ...rows
                .filter((r) => r.id !== row.id && r.alias)
                .map((r) => r.alias)
        ];

        const next = { ...row };
        if (shouldSyncAlias) {
            next.alias = generateUniqueAlias(next.name, takenElsewhere, { reservedSuffix: 'item' });
        }
        if (shouldSyncTitle || shouldSyncDesc) {
            const generated = generateProductSeo({
                name: next.name,
                categoryName: selectedCategory?.name || '',
                description: next.description || ''
            });
            if (shouldSyncTitle) next.seo_title = generated.seo_title;
            if (shouldSyncDesc) next.seo_desc = generated.seo_desc;
        }
        return next;
    };

    const handleRowFieldChange = (rowId, field, value) => {
        setRows((prev) =>
            prev.map((row) => {
                if (row.id !== rowId) return row;
                const updated = { ...row, [field]: value, error: '' };
                if (field === 'name' || field === 'description') {
                    return applyAutoSeoToRow(updated);
                }
                return updated;
            })
        );
    };

    const handleRowSpecChange = (rowId, attrName, value) => {
        setRows((prev) =>
            prev.map((row) => {
                if (row.id !== rowId) return row;
                return {
                    ...row,
                    error: '',
                    specifications: {
                        ...(row.specifications || {}),
                        [attrName]: value
                    }
                };
            })
        );
    };

    const handleSeoFieldChange = (rowId, field, value) => {
        setRows((prev) =>
            prev.map((row) => {
                if (row.id !== rowId) return row;
                return {
                    ...row,
                    [field]: value,
                    seoAutoSync: {
                        ...(row.seoAutoSync || { alias: true, seo_title: true, seo_desc: true }),
                        [field]: false
                    }
                };
            })
        );
    };

    const handleGenerateRowSeoField = (rowId, field) => {
        setRows((prev) =>
            prev.map((row) => {
                if (row.id !== rowId) return row;
                const next = {
                    ...row,
                    seoAutoSync: {
                        ...(row.seoAutoSync || { alias: true, seo_title: true, seo_desc: true }),
                        [field]: true
                    }
                };
                return applyAutoSeoToRow(next, {
                    alias: field === 'alias',
                    seo_title: field === 'seo_title',
                    seo_desc: field === 'seo_desc'
                });
            })
        );
    };

    const handleGenerateRowAllSeo = (rowId) => {
        setRows((prev) =>
            prev.map((row) => {
                if (row.id !== rowId) return row;
                const next = {
                    ...row,
                    seoAutoSync: { alias: true, seo_title: true, seo_desc: true }
                };
                return applyAutoSeoToRow(next, { alias: true, seo_title: true, seo_desc: true });
            })
        );
    };

    const handleAddRows = (count = 1) => {
        setRows((prev) => [...prev, ...Array.from({ length: count }, () => createEmptyRow())]);
    };

    const handleDuplicateRow = (rowIndex) => {
        const source = rows[rowIndex];
        if (!source) return;
        const copy = {
            id: createRowId(),
            name: source.name || '',
            price: source.price || '',
            barcode: '',
            isExist: source.isExist,
            isShowed: source.isShowed,
            description: source.description || '',
            alias: '',
            seo_title: '',
            seo_desc: '',
            seoAutoSync: { alias: true, seo_title: true, seo_desc: true },
            specifications: { ...(source.specifications || {}) },
            images: [],
            video: null,
            videoName: '',
            error: ''
        };
        const withSeo = applyAutoSeoToRow(copy);
        setRows((prev) => {
            const next = [...prev];
            next.splice(rowIndex + 1, 0, withSeo);
            return next;
        });
    };

    const handleRemoveRow = (rowId) => {
        setRows((prev) => {
            const target = prev.find((r) => r.id === rowId);
            if (target) revokeRowImages(target.images);
            const remaining = prev.filter((r) => r.id !== rowId);
            return remaining.length > 0 ? remaining : [createEmptyRow()];
        });
        if (photoEditorRowId === rowId) setPhotoEditorRowId(null);
        if (descEditorRowId === rowId) setDescEditorRowId(null);
        if (seoEditorRowId === rowId) setSeoEditorRowId(null);
    };

    const handleClearEmptyRows = () => {
        setRows((prev) => {
            const filled = prev.filter((r) => !isRowUntouched(r));
            const empty = prev.filter((r) => isRowUntouched(r));
            empty.forEach((r) => revokeRowImages(r.images));
            return filled.length > 0 ? filled : [createEmptyRow()];
        });
    };

    const appendImagesToRow = (rowId, rawFiles) => {
        const { validFiles, skippedReasons } = filterValidImageFiles(rawFiles);
        if (skippedReasons.length > 0) {
            setNotice({
                type: 'error',
                text: `Пропущено файлов (${skippedReasons.length}): ${skippedReasons.slice(0, 2).join('; ')}`
            });
        } else {
            setNotice(null);
        }
        if (validFiles.length === 0) return;

        const mapped = mapFilesToImageItems(validFiles);
        setRows((prev) =>
            prev.map((row) =>
                row.id === rowId ? { ...row, images: [...row.images, ...mapped] } : row
            )
        );
    };

    const handleRowPhotoDrop = async (e, rowId) => {
        if (!isFileDragEvent(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setDragOverRowId(null);
        const extracted = await extractFilesFromDataTransfer(e.dataTransfer);
        appendImagesToRow(rowId, extracted);
    };

    const triggerRowPhotoPicker = (rowId) => {
        activePhotoTargetRef.current = rowId;
        rowPhotoInputRef.current?.click();
    };

    const handleRowPhotoInputChange = (e) => {
        const rowId = activePhotoTargetRef.current;
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (rowId && files.length > 0) {
            appendImagesToRow(rowId, files);
        }
    };

    const handleMoveRowImage = (rowId, fromIdx, toIdx) => {
        setRows((prev) =>
            prev.map((row) => {
                if (row.id !== rowId) return row;
                if (toIdx < 0 || toIdx >= row.images.length) return row;
                const next = [...row.images];
                const [moved] = next.splice(fromIdx, 1);
                next.splice(toIdx, 0, moved);
                return { ...row, images: next };
            })
        );
    };

    const handleMakeRowMainImage = (rowId, idx) => {
        handleMoveRowImage(rowId, idx, 0);
    };

    const handleRemoveRowImage = (rowId, idx) => {
        setRows((prev) =>
            prev.map((row) => {
                if (row.id !== rowId) return row;
                const target = row.images[idx];
                if (target?.url?.startsWith('blob:')) {
                    URL.revokeObjectURL(target.url);
                }
                return { ...row, images: row.images.filter((_, i) => i !== idx) };
            })
        );
    };

    const triggerRowVideoPicker = (rowId) => {
        activeVideoTargetRef.current = rowId;
        rowVideoInputRef.current?.click();
    };

    const handleRowVideoInputChange = (e) => {
        const rowId = activeVideoTargetRef.current;
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!rowId || !file) return;

        setRows((prev) =>
            prev.map((row) =>
                row.id === rowId ? { ...row, video: file, videoName: file.name } : row
            )
        );
    };

    const handleClearRowVideo = (rowId) => {
        setRows((prev) =>
            prev.map((row) =>
                row.id === rowId ? { ...row, video: null, videoName: '' } : row
            )
        );
    };

    const handleExportExcel = () => {
        exportCategoryQuickAddExcel({
            categoryName: selectedCategory?.name || 'Категория',
            filters: filtersForCategory,
            rows
        });
    };

    const handleImportExcelChange = (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = new Uint8Array(event.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                const sheetRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
                const parsedRows = parseCategoryQuickAddExcel({
                    sheetRows,
                    filters: filtersForCategory
                });

                if (parsedRows.length === 0) {
                    setNotice({ type: 'error', text: 'В файле не найдено строк с данными.' });
                    return;
                }

                const newTableRows = parsedRows.map((parsed) => {
                    const baseRow = {
                        ...createEmptyRow(),
                        name: parsed.name,
                        price: parsed.price,
                        barcode: parsed.barcode,
                        isExist: parsed.isExist,
                        isShowed: parsed.isShowed,
                        description: parsed.description,
                        alias: parsed.alias,
                        seo_title: parsed.seo_title,
                        seo_desc: parsed.seo_desc,
                        seoAutoSync: {
                            alias: !parsed.seoManual.alias,
                            seo_title: !parsed.seoManual.seo_title,
                            seo_desc: !parsed.seoManual.seo_desc
                        },
                        specifications: parsed.specifications
                    };
                    return applyAutoSeoToRow(baseRow);
                });

                setRows((prev) => {
                    if (prev.length === 1 && isRowUntouched(prev[0])) {
                        revokeRowImages(prev[0].images);
                        return newTableRows;
                    }
                    return [...prev, ...newTableRows];
                });
                setNotice({ type: 'info', text: `Загружено строк из Excel: ${newTableRows.length}` });
            } catch (err) {
                console.error('Excel parse error:', err);
                setNotice({ type: 'error', text: 'Не удалось прочитать файл Excel / CSV.' });
            }
        };
        reader.readAsArrayBuffer(file);
    };

    const handleSaveAll = async () => {
        if (isSaving || !selectedCategoryId) return;
        setNotice(null);

        const candidateRows = rows.filter((row) => !isRowUntouched(row));
        if (candidateRows.length === 0) {
            setNotice({ type: 'error', text: 'Заполните хотя бы один товар.' });
            return;
        }

        let hasValidationError = false;
        const validated = rows.map((row) => {
            if (isRowUntouched(row)) return { ...row, error: '' };
            const rowErrors = [];
            if (!String(row.name || '').trim()) rowErrors.push('название');
            const parsedPrice = parseFloat(String(row.price ?? '').replace(',', '.').trim());
            if (String(row.price ?? '').trim() === '' || isNaN(parsedPrice) || parsedPrice < 0) {
                rowErrors.push('цена');
            }
            if (rowErrors.length > 0) {
                hasValidationError = true;
                return { ...row, error: `Заполните: ${rowErrors.join(', ')}` };
            }
            return { ...row, error: '' };
        });

        setRows(validated);
        if (hasValidationError) {
            setNotice({ type: 'error', text: 'Заполните обязательные поля (Название и Цена).' });
            return;
        }

        setIsSaving(true);
        const takenAliases = [...existingAliases];
        const plainEntries = [];
        const mediaEntries = [];

        candidateRows.forEach((row, idx) => {
            const payload = buildProductCreationPayload({
                row: {
                    ...row,
                    categoryId: selectedCategoryId
                },
                allCategories,
                takenAliases,
                autoSeo: true
            });
            if (payload.alias) {
                takenAliases.push(payload.alias);
            }

            const hasMedia = (row.images && row.images.length > 0) || (row.video instanceof File);
            if (hasMedia) {
                mediaEntries.push({ row, payload });
            } else {
                plainEntries.push({ row, payload: { ...payload, rowNumber: idx + 1 } });
            }
        });

        let createdCount = 0;
        const failedRows = [];
        const totalToCreate = candidateRows.length;
        setSaveProgress({ current: 0, total: totalToCreate });

        // 1. Товары без медиа — одним быстрым запросом
        if (plainEntries.length > 0) {
            try {
                const bulkRes = await bulkCreateItems(plainEntries.map((e) => e.payload));
                createdCount += bulkRes?.createdCount || 0;
                if (Array.isArray(bulkRes?.errors) && bulkRes.errors.length > 0) {
                    const errorMap = new Map(bulkRes.errors.map((e) => [e.index, e.error]));
                    plainEntries.forEach((entry, i) => {
                        if (errorMap.has(i)) {
                            failedRows.push({ ...entry.row, error: errorMap.get(i) });
                        }
                    });
                }
            } catch (err) {
                plainEntries.forEach((entry) => {
                    failedRows.push({ ...entry.row, error: err.message || 'Ошибка сохранения' });
                });
            }
            setSaveProgress({ current: plainEntries.length, total: totalToCreate });
        }

        // 2. Товары с фото/видео — через FormData по одному
        for (let i = 0; i < mediaEntries.length; i++) {
            const { row, payload } = mediaEntries[i];
            setSaveProgress({ current: plainEntries.length + i + 1, total: totalToCreate });
            try {
                const formData = buildProductFormData(payload, row.images, row.video);
                await createItemSilent(formData);
                revokeRowImages(row.images);
                createdCount += 1;
            } catch (err) {
                failedRows.push({ ...row, error: err.message || 'Ошибка сохранения' });
            }
        }

        setIsSaving(false);

        if (createdCount > 0 && onSuccess) {
            await onSuccess();
        }

        if (failedRows.length === 0) {
            onClose();
            return;
        }

        setRows(failedRows);
        setNotice({
            type: 'error',
            text: `Создано: ${createdCount}. Ошибок: ${failedRows.length}. Исправьте отмеченные строки.`
        });
    };

    const getSeoStatusLabel = (row) => {
        const sync = row.seoAutoSync || { alias: true, seo_title: true, seo_desc: true };
        const isManual = !sync.alias || !sync.seo_title || !sync.seo_desc;
        return isManual ? 'Своё' : 'Авто';
    };

    const getDescriptionSnippet = (html) => {
        const plain = stripHtmlToText(html);
        if (!plain) return '';
        return plain.length > 24 ? `${plain.slice(0, 24)}…` : plain;
    };

    const modalContent = (
        <div
            className="quick-add-fullscreen"
            onDragOver={handleFileDropGuard}
            onDrop={handleFileDropGuard}
        >
            {/* Шаг 1: Минималистичный выбор категории */}
            {!selectedCategoryId ? (
                <div
                    className="qa-category-picker-stage"
                    onClick={onMinimize || handleRequestClose}
                >
                    <div className="qa-picker-card" onClick={(e) => e.stopPropagation()}>
                        <div className="qa-picker-header">
                            <h2>Выберите категорию</h2>
                            <ModalWindowControls
                                onMinimize={onMinimize}
                                onClose={handleRequestClose}
                            />
                        </div>

                        <div className="qa-picker-search">
                            <FiSearch className="search-ico" />
                            <input
                                ref={categorySearchRef}
                                type="text"
                                placeholder="Поиск категории..."
                                value={categorySearch}
                                onChange={(e) => setCategorySearch(e.target.value)}
                            />
                            {categorySearch && (
                                <button
                                    type="button"
                                    className="clear-search"
                                    onClick={() => setCategorySearch('')}
                                    aria-label="Очистить поиск"
                                >
                                    <FiX />
                                </button>
                            )}
                        </div>

                        <div className="qa-picker-list">
                            {filteredCategories.length === 0 ? (
                                <div className="qa-picker-empty">Категории не найдены</div>
                            ) : (
                                filteredCategories.map((cat) => {
                                    const mainName = mainCategoryMap.get(String(cat.parentId)) || '';
                                    return (
                                        <button
                                            key={cat.id}
                                            type="button"
                                            className="qa-picker-item"
                                            onClick={() => handleSelectCategory(cat.id)}
                                        >
                                            <span className="sub-name">{(cat.name || '').trim()}</span>
                                            {mainName && <span className="main-name">{mainName}</span>}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            ) : (
                /* Шаг 2: Полноэкранная минималистичная таблица */
                <div className="qa-workspace">
                    <header className="qa-topbar">
                        <div className="qa-topbar-left">
                            <button
                                type="button"
                                className="qa-back-btn"
                                onClick={handleRequestClose}
                                disabled={isSaving}
                                title="Вернуться к списку товаров"
                            >
                                <FiArrowLeft />
                                <span>Назад</span>
                            </button>

                            <select
                                value={selectedCategoryId}
                                onChange={(e) => handleSelectCategory(e.target.value)}
                                className="qa-category-select"
                                disabled={isSaving}
                                aria-label="Выбранная категория"
                            >
                                {categories.map((cat) => (
                                    <option key={cat.id} value={cat.id}>
                                        {(cat.name || '').trim()}
                                    </option>
                                ))}
                            </select>

                            <span className="qa-rows-count">{filledRowsCount} / {rows.length}</span>

                            {notice && (
                                <span className={`qa-inline-notice ${notice.type}`} role="status">
                                    <FiAlertCircle />
                                    <span>{notice.text}</span>
                                    <button type="button" onClick={() => setNotice(null)} aria-label="Скрыть">
                                        <FiX />
                                    </button>
                                </span>
                            )}
                        </div>

                        <div className="qa-topbar-right">
                            <button
                                type="button"
                                className="qa-btn-excel"
                                onClick={handleExportExcel}
                                disabled={isSaving || isLoadingFilters}
                                title="Выгрузить шаблон или текущие строки в Excel"
                            >
                                <FiDownload />
                                <span>Выгрузить Excel</span>
                            </button>

                            <button
                                type="button"
                                className="qa-btn-excel"
                                onClick={() => excelInputRef.current?.click()}
                                disabled={isSaving || isLoadingFilters}
                                title="Загрузить строки из Excel в таблицу"
                            >
                                <FiUpload />
                                <span>Загрузить Excel</span>
                            </button>

                            <input
                                ref={excelInputRef}
                                type="file"
                                accept=".xlsx,.xls,.csv"
                                onChange={handleImportExcelChange}
                                style={{ display: 'none' }}
                            />

                            <button
                                type="button"
                                className="qa-btn-create"
                                onClick={handleSaveAll}
                                disabled={isSaving || filledRowsCount === 0}
                            >
                                {isSaving ? (
                                    <>
                                        <FiRefreshCw className="spin" />
                                        <span>{saveProgress.current}/{saveProgress.total}</span>
                                    </>
                                ) : (
                                    <>
                                        <FiCheck />
                                        <span>Создать ({filledRowsCount})</span>
                                    </>
                                )}
                            </button>

                            {onMinimize && (
                                <button
                                    type="button"
                                    className="qa-minimize-btn"
                                    onClick={onMinimize}
                                    disabled={isSaving}
                                    title="Свернуть окно"
                                    aria-label="Свернуть окно"
                                >
                                    <FiMinus />
                                    <span>Свернуть</span>
                                </button>
                            )}
                        </div>
                    </header>

                    {/* Скрытые инпуты для фото и видео ячеек */}
                    <input
                        ref={rowPhotoInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleRowPhotoInputChange}
                        style={{ display: 'none' }}
                    />
                    <input
                        ref={rowVideoInputRef}
                        type="file"
                        accept="video/*"
                        onChange={handleRowVideoInputChange}
                        style={{ display: 'none' }}
                    />

                    {/* Datalist для select-характеристик */}
                    {filtersForCategory
                        .filter((f) => f.buttonType === 'select')
                        .map((filter) => (
                            <datalist key={`dl-${filter.id}`} id={`qa-datalist-${filter.id}`}>
                                {(datalistOptionsByFilter.get(filter.id) || []).map((val, idx) => (
                                    <option key={idx} value={val} />
                                ))}
                            </datalist>
                        ))}

                    <div className="qa-sheet-scroll">
                        <table className="qa-sheet-table">
                            <thead>
                                <tr>
                                    <th className="sticky-left col-idx">#</th>
                                    <th className="sticky-left col-photo">Фото</th>
                                    <th className="sticky-left col-name sticky-left-edge">Название *</th>
                                    <th className="col-price">Цена *</th>
                                    <th className="col-barcode">Артикул</th>
                                    <th className="col-flag">Наличие</th>
                                    <th className="col-flag">Показ</th>
                                    {filtersForCategory.map((filter) => (
                                        <th key={filter.id} className={filter.buttonType === 'check' ? 'col-attr-check' : 'col-attr'}>
                                            {filter.name}
                                            {filter.addition ? <span className="th-unit">, {filter.addition}</span> : null}
                                        </th>
                                    ))}
                                    <th className="col-desc">Описание</th>
                                    <th className="col-video">Видео</th>
                                    <th className="col-seo">SEO</th>
                                    <th className="sticky-right col-actions"></th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row, rowIndex) => {
                                    const mainThumb = row.images[0]?.url;
                                    const descSnippet = getDescriptionSnippet(row.description);
                                    const seoLabel = getSeoStatusLabel(row);

                                    return (
                                        <tr key={row.id} className={row.error ? 'has-error' : ''}>
                                            <td className="sticky-left col-idx">{rowIndex + 1}</td>

                                            <td
                                                className={`sticky-left col-photo ${dragOverRowId === row.id ? 'is-drag-over' : ''}`}
                                                onDragEnter={(e) => {
                                                    if (!isFileDragEvent(e)) return;
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    setDragOverRowId(row.id);
                                                }}
                                                onDragOver={(e) => {
                                                    if (!isFileDragEvent(e)) return;
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                }}
                                                onDragLeave={(e) => {
                                                    if (!isFileDragEvent(e)) return;
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    if (!e.currentTarget.contains(e.relatedTarget)) {
                                                        setDragOverRowId(null);
                                                    }
                                                }}
                                                onDrop={(e) => handleRowPhotoDrop(e, row.id)}
                                            >
                                                {mainThumb ? (
                                                    <div className="qa-photo-filled">
                                                        <button
                                                            type="button"
                                                            className="qa-thumb-btn"
                                                            onClick={() => setPhotoEditorRowId(row.id)}
                                                            disabled={isSaving}
                                                            title="Управлять фото"
                                                        >
                                                            <img src={mainThumb} alt="" />
                                                            <span>{row.images.length}</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="qa-photo-plus"
                                                            onClick={() => triggerRowPhotoPicker(row.id)}
                                                            disabled={isSaving}
                                                            title="Добавить фото"
                                                        >
                                                            +
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="qa-cell-trigger"
                                                        onClick={() => triggerRowPhotoPicker(row.id)}
                                                        disabled={isSaving}
                                                        title="Перетащите или выберите фото"
                                                    >
                                                        <FiImage />
                                                        <span>+</span>
                                                    </button>
                                                )}
                                            </td>

                                            <td className="sticky-left col-name sticky-left-edge">
                                                <input
                                                    type="text"
                                                    value={row.name}
                                                    onChange={(e) => handleRowFieldChange(row.id, 'name', e.target.value)}
                                                    placeholder="Название товара"
                                                    className="qa-input"
                                                    disabled={isSaving}
                                                />
                                                {row.error && <span className="qa-row-err">{row.error}</span>}
                                            </td>

                                            <td className="col-price">
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    value={row.price}
                                                    onChange={(e) => handleRowFieldChange(row.id, 'price', e.target.value)}
                                                    placeholder="0.00"
                                                    className="qa-input num"
                                                    disabled={isSaving}
                                                />
                                            </td>

                                            <td className="col-barcode">
                                                <input
                                                    type="text"
                                                    value={row.barcode}
                                                    onChange={(e) => handleRowFieldChange(row.id, 'barcode', e.target.value)}
                                                    placeholder="—"
                                                    className="qa-input"
                                                    disabled={isSaving}
                                                />
                                            </td>

                                            <td className="col-flag">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(row.isExist)}
                                                    onChange={(e) => handleRowFieldChange(row.id, 'isExist', e.target.checked)}
                                                    className="qa-check"
                                                    disabled={isSaving}
                                                />
                                            </td>

                                            <td className="col-flag">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(row.isShowed)}
                                                    onChange={(e) => handleRowFieldChange(row.id, 'isShowed', e.target.checked)}
                                                    className="qa-check"
                                                    disabled={isSaving}
                                                />
                                            </td>

                                            {filtersForCategory.map((filter) => {
                                                const val = row.specifications?.[filter.name] ?? '';

                                                if (filter.buttonType === 'check') {
                                                    return (
                                                        <td key={filter.id} className="col-attr-check">
                                                            <input
                                                                type="checkbox"
                                                                checked={val === 'true' || val === true}
                                                                onChange={(e) =>
                                                                    handleRowSpecChange(
                                                                        row.id,
                                                                        filter.name,
                                                                        e.target.checked ? 'true' : 'false'
                                                                    )
                                                                }
                                                                className="qa-check"
                                                                disabled={isSaving}
                                                            />
                                                        </td>
                                                    );
                                                }

                                                if (filter.buttonType === 'select') {
                                                    return (
                                                        <td key={filter.id} className="col-attr">
                                                            <input
                                                                type="text"
                                                                list={`qa-datalist-${filter.id}`}
                                                                value={val}
                                                                onChange={(e) =>
                                                                    handleRowSpecChange(row.id, filter.name, e.target.value)
                                                                }
                                                                placeholder="Выбор / ввод"
                                                                className="qa-input"
                                                                disabled={isSaving}
                                                            />
                                                        </td>
                                                    );
                                                }

                                                if (filter.buttonType === 'number') {
                                                    return (
                                                        <td key={filter.id} className="col-attr">
                                                            <input
                                                                type="number"
                                                                step="any"
                                                                value={val}
                                                                onChange={(e) =>
                                                                    handleRowSpecChange(row.id, filter.name, e.target.value)
                                                                }
                                                                placeholder="0"
                                                                className="qa-input num"
                                                                disabled={isSaving}
                                                            />
                                                        </td>
                                                    );
                                                }

                                                return (
                                                    <td key={filter.id} className="col-attr">
                                                        <input
                                                            type="text"
                                                            value={val}
                                                            onChange={(e) =>
                                                                handleRowSpecChange(row.id, filter.name, e.target.value)
                                                            }
                                                            placeholder="—"
                                                            className="qa-input"
                                                            disabled={isSaving}
                                                        />
                                                    </td>
                                                );
                                            })}

                                            <td className="col-desc">
                                                <button
                                                    type="button"
                                                    className={`qa-cell-trigger ${descSnippet ? 'filled' : ''}`}
                                                    onClick={() => setDescEditorRowId(row.id)}
                                                    disabled={isSaving}
                                                    title={descSnippet || 'Добавить описание'}
                                                >
                                                    <FiFileText />
                                                    <span>{descSnippet || '+'}</span>
                                                </button>
                                            </td>

                                            <td className="col-video">
                                                {row.video ? (
                                                    <div className="qa-video-chip">
                                                        <span title={row.videoName}>{row.videoName}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleClearRowVideo(row.id)}
                                                            disabled={isSaving}
                                                            title="Удалить видео"
                                                        >
                                                            <FiX />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="qa-cell-trigger"
                                                        onClick={() => triggerRowVideoPicker(row.id)}
                                                        disabled={isSaving}
                                                        title="Прикрепить видео"
                                                    >
                                                        <FiVideo />
                                                        <span>+</span>
                                                    </button>
                                                )}
                                            </td>

                                            <td className="col-seo">
                                                <button
                                                    type="button"
                                                    className={`qa-seo-pill ${seoLabel === 'Своё' ? 'custom' : 'auto'}`}
                                                    onClick={() => setSeoEditorRowId(row.id)}
                                                    disabled={isSaving}
                                                    title="Настроить URL и SEO"
                                                >
                                                    <FiSliders />
                                                    <span>{seoLabel}</span>
                                                </button>
                                            </td>

                                            <td className="sticky-right col-actions">
                                                <div className="qa-row-actions">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDuplicateRow(rowIndex)}
                                                        disabled={isSaving}
                                                        title="Дублировать строку"
                                                    >
                                                        <FiCopy />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="danger"
                                                        onClick={() => handleRemoveRow(row.id)}
                                                        disabled={isSaving}
                                                        title="Удалить строку"
                                                    >
                                                        <FiTrash2 />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>

                        <div className="qa-sheet-footer-bar">
                            <button type="button" onClick={() => handleAddRows(1)} disabled={isSaving}>
                                <FiPlus /> Добавить строку
                            </button>
                            <button type="button" onClick={() => handleAddRows(5)} disabled={isSaving}>
                                +5 строк
                            </button>
                            <button type="button" onClick={handleClearEmptyRows} disabled={isSaving}>
                                Очистить пустые
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Мини-редактор фотографий строки */}
            {activePhotoRow && (
                <div className="qa-submodal-backdrop" onClick={() => setPhotoEditorRowId(null)}>
                    <div className="qa-submodal photo-submodal" onClick={(e) => e.stopPropagation()}>
                        <div className="qa-submodal-header">
                            <h3>Фото: {activePhotoRow.name || 'Товар'}</h3>
                            <button type="button" onClick={() => setPhotoEditorRowId(null)}>
                                <FiX />
                            </button>
                        </div>
                        <div className="qa-submodal-body">
                            <div className="qa-photo-grid">
                                {activePhotoRow.images.map((img, idx) => (
                                    <div key={img.id} className={`qa-photo-card ${idx === 0 ? 'is-main' : ''}`}>
                                        <span className="pos">{idx === 0 ? '#1 Главное' : `#${idx + 1}`}</span>
                                        <img src={img.url} alt={img.name} />
                                        <div className="controls">
                                            <button
                                                type="button"
                                                onClick={() => handleMoveRowImage(activePhotoRow.id, idx, idx - 1)}
                                                disabled={idx === 0}
                                                title="Левее"
                                            >
                                                <FiChevronLeft />
                                            </button>
                                            {idx !== 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleMakeRowMainImage(activePhotoRow.id, idx)}
                                                    title="Сделать главным"
                                                >
                                                    <FiStar />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => handleMoveRowImage(activePhotoRow.id, idx, idx + 1)}
                                                disabled={idx === activePhotoRow.images.length - 1}
                                                title="Правее"
                                            >
                                                <FiChevronRight />
                                            </button>
                                            <button
                                                type="button"
                                                className="danger"
                                                onClick={() => handleRemoveRowImage(activePhotoRow.id, idx)}
                                                title="Удалить"
                                            >
                                                <FiTrash2 />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                                <button
                                    type="button"
                                    className="qa-photo-add-tile"
                                    onClick={() => triggerRowPhotoPicker(activePhotoRow.id)}
                                >
                                    <FiPlus />
                                    <span>Добавить</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Мини-редактор описания */}
            {activeDescRow && (
                <div className="qa-submodal-backdrop" onClick={() => setDescEditorRowId(null)}>
                    <div className="qa-submodal desc-submodal" onClick={(e) => e.stopPropagation()}>
                        <div className="qa-submodal-header">
                            <h3>Описание: {activeDescRow.name || 'Товар'}</h3>
                            <button type="button" onClick={() => setDescEditorRowId(null)}>
                                <FiX />
                            </button>
                        </div>
                        <div className="qa-submodal-body">
                            <ReactQuill
                                theme="snow"
                                value={activeDescRow.description || ''}
                                onChange={(val) => handleRowFieldChange(activeDescRow.id, 'description', val)}
                                modules={QUILL_MODULES}
                            />
                        </div>
                        <div className="qa-submodal-footer">
                            <button type="button" className="btn-done" onClick={() => setDescEditorRowId(null)}>
                                Готово
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Мини-редактор URL и SEO */}
            {activeSeoRow && (
                <div className="qa-submodal-backdrop" onClick={() => setSeoEditorRowId(null)}>
                    <div className="qa-submodal seo-submodal" onClick={(e) => e.stopPropagation()}>
                        <div className="qa-submodal-header">
                            <h3>URL и SEO: {activeSeoRow.name || 'Товар'}</h3>
                            <button type="button" onClick={() => setSeoEditorRowId(null)}>
                                <FiX />
                            </button>
                        </div>
                        <div className="qa-submodal-body">
                            <SeoFieldsSection
                                alias={activeSeoRow.alias}
                                seoTitle={activeSeoRow.seo_title}
                                seoDesc={activeSeoRow.seo_desc}
                                onFieldChange={(field, val) => handleSeoFieldChange(activeSeoRow.id, field, val)}
                                onGenerateField={(field) => handleGenerateRowSeoField(activeSeoRow.id, field)}
                                onGenerateAll={() => handleGenerateRowAllSeo(activeSeoRow.id)}
                                autoSync={activeSeoRow.seoAutoSync}
                                isEditing={false}
                                existingAliases={[
                                    ...existingAliases,
                                    ...rows.filter((r) => r.id !== activeSeoRow.id && r.alias).map((r) => r.alias)
                                ]}
                                urlPrefix={urlPrefix}
                                aliasLabel="URL (alias)"
                                aliasPlaceholder="naprimer-tovar"
                            />
                        </div>
                        <div className="qa-submodal-footer">
                            <button type="button" className="btn-done" onClick={() => setSeoEditorRowId(null)}>
                                Готово
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );

    return ReactDOM.createPortal(modalContent, portalTarget || document.body);
};

export default ItemQuickAddModal;
