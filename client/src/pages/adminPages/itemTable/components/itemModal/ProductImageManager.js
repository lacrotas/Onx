import React, { useState, useRef, useMemo } from 'react';
import {
    DndContext,
    DragOverlay,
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
    useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
    FiUploadCloud,
    FiChevronLeft,
    FiChevronRight,
    FiStar,
    FiTrash2,
    FiMove,
    FiAlertCircle,
    FiX
} from 'react-icons/fi';

const MAX_IMAGE_SIZE_BYTES = 20 * 1024 * 1024;
const IMAGE_EXTENSIONS_RE = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;

function isFileDragEvent(event) {
    const types = Array.from(event?.dataTransfer?.types || []);
    return types.includes('Files');
}

function readAllDirectoryEntries(dirReader) {
    return new Promise((resolve) => {
        const entries = [];
        const readBatch = () => {
            dirReader.readEntries(
                (batch) => {
                    if (!batch || batch.length === 0) {
                        resolve(entries);
                    } else {
                        entries.push(...batch);
                        readBatch();
                    }
                },
                () => resolve(entries)
            );
        };
        readBatch();
    });
}

async function collectFilesFromEntry(entry) {
    if (!entry) return [];
    if (entry.isFile) {
        return new Promise((resolve) => {
            entry.file(
                (file) => resolve([file]),
                () => resolve([])
            );
        });
    }
    if (entry.isDirectory) {
        const subEntries = await readAllDirectoryEntries(entry.createReader());
        const nested = await Promise.all(subEntries.map(collectFilesFromEntry));
        return nested.flat();
    }
    return [];
}

async function extractFilesFromDataTransfer(dataTransfer) {
    const items = Array.from(dataTransfer?.items || []);
    if (items.length > 0 && items.some((item) => typeof item.webkitGetAsEntry === 'function')) {
        const fileGroups = await Promise.all(
            items.map((item) => {
                if (item.kind !== 'file') return Promise.resolve([]);
                const entry = item.webkitGetAsEntry();
                if (entry) {
                    return collectFilesFromEntry(entry);
                }
                const fallbackFile = item.getAsFile?.();
                return Promise.resolve(fallbackFile ? [fallbackFile] : []);
            })
        );
        const collected = fileGroups.flat();
        return collected.sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
        );
    }

    return Array.from(dataTransfer?.files || []);
}

function filterValidImageFiles(files) {
    const validFiles = [];
    const skippedReasons = [];

    for (const file of files) {
        const isImageType = Boolean(file.type && file.type.startsWith('image/'));
        const isImageExt = IMAGE_EXTENSIONS_RE.test(file.name || '');

        if (!isImageType && !isImageExt) {
            skippedReasons.push(`${file.name}: неподдерживаемый формат`);
            continue;
        }
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
            skippedReasons.push(`${file.name}: больше 20 МБ`);
            continue;
        }
        validFiles.push(file);
    }

    return { validFiles, skippedReasons };
}

function SortableImageCard({
    imageObj,
    index,
    totalCount,
    src,
    onMakeMain,
    onMoveLeft,
    onMoveRight,
    onRemove
}) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id: imageObj.id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition
    };

    const isMain = index === 0;

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`sortable-image-card ${isMain ? 'main-image' : ''} ${isDragging ? 'is-dragging' : ''}`}
        >
            <div className="card-top-bar">
                <span className={`pos-badge ${isMain ? 'is-main' : ''}`}>
                    {isMain ? '#1 Главное' : `#${index + 1}`}
                </span>
                <div className="card-top-right">
                    {imageObj.file && <span className="new-badge">Новое</span>}
                    <button
                        type="button"
                        className="remove-img-btn"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.stopPropagation();
                            onRemove(index);
                        }}
                        title="Удалить фото"
                        aria-label={`Удалить фото ${index + 1}`}
                    >
                        <FiTrash2 />
                    </button>
                </div>
            </div>

            <div
                className="card-drag-surface"
                title="Перетащите для изменения порядка показа"
                {...attributes}
                {...listeners}
            >
                <span className="drag-grip-indicator" aria-hidden="true">
                    <FiMove />
                </span>
                <img
                    src={src}
                    alt={imageObj.name || `Фото товара ${index + 1}`}
                    draggable={false}
                />
            </div>

            <div
                className="card-controls-bar"
                onPointerDown={(e) => e.stopPropagation()}
            >
                <button
                    type="button"
                    className="card-ctrl-btn"
                    onClick={() => onMoveLeft(index)}
                    disabled={index === 0}
                    title="Переместить левее"
                    aria-label={`Переместить фото ${index + 1} левее`}
                >
                    <FiChevronLeft />
                </button>

                {isMain ? (
                    <span className="cover-label">Обложка</span>
                ) : (
                    <button
                        type="button"
                        className="card-ctrl-btn make-main-btn"
                        onClick={() => onMakeMain(index)}
                        title="Сделать главным фото"
                        aria-label={`Сделать фото ${index + 1} главным`}
                    >
                        <FiStar />
                    </button>
                )}

                <button
                    type="button"
                    className="card-ctrl-btn"
                    onClick={() => onMoveRight(index)}
                    disabled={index === totalCount - 1}
                    title="Переместить правее"
                    aria-label={`Переместить фото ${index + 1} правее`}
                >
                    <FiChevronRight />
                </button>
            </div>
        </div>
    );
}

const ProductImageManager = ({
    images,
    getImageSource,
    onAddImages,
    onReorderImages,
    onSetMainImage,
    onRemoveImage,
    imageInputRef,
    triggerImageInput
}) => {
    const [activeId, setActiveId] = useState(null);
    const [isDragOver, setIsDragOver] = useState(false);
    const [uploadWarning, setUploadWarning] = useState('');
    const [statusMessage, setStatusMessage] = useState('');
    const dragCounterRef = useRef(0);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const activeImage = useMemo(
        () => images.find((img) => img.id === activeId) || null,
        [images, activeId]
    );
    const activeIndex = useMemo(
        () => images.findIndex((img) => img.id === activeId),
        [images, activeId]
    );

    const handleIncomingFiles = (rawFiles) => {
        if (!rawFiles || rawFiles.length === 0) return;
        const { validFiles, skippedReasons } = filterValidImageFiles(rawFiles);

        if (skippedReasons.length > 0) {
            const preview = skippedReasons.slice(0, 3).join('; ');
            const rest = skippedReasons.length > 3 ? ` и ещё ${skippedReasons.length - 3}` : '';
            setUploadWarning(`Пропущено файлов (${skippedReasons.length}): ${preview}${rest}`);
        } else {
            setUploadWarning('');
        }

        if (validFiles.length > 0) {
            onAddImages(validFiles);
            setStatusMessage(`Добавлено фотографий: ${validFiles.length}`);
        }
    };

    const handleInputChange = (e) => {
        const files = Array.from(e.target.files || []);
        handleIncomingFiles(files);
        e.target.value = '';
    };

    const handleContainerDragEnter = (e) => {
        if (!isFileDragEvent(e)) return;
        e.preventDefault();
        e.stopPropagation();
        dragCounterRef.current += 1;
        setIsDragOver(true);
    };

    const handleContainerDragOver = (e) => {
        if (!isFileDragEvent(e)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) {
            e.dataTransfer.dropEffect = 'copy';
        }
    };

    const handleContainerDragLeave = (e) => {
        if (!isFileDragEvent(e)) return;
        e.preventDefault();
        e.stopPropagation();
        dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
        if (dragCounterRef.current === 0) {
            setIsDragOver(false);
        }
    };

    const handleContainerDrop = async (e) => {
        if (!isFileDragEvent(e)) return;
        e.preventDefault();
        e.stopPropagation();
        dragCounterRef.current = 0;
        setIsDragOver(false);

        const extracted = await extractFilesFromDataTransfer(e.dataTransfer);
        handleIncomingFiles(extracted);
    };

    const handleDropzoneKeyDown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            triggerImageInput();
        }
    };

    const handleDragStart = (event) => {
        setActiveId(event.active?.id ?? null);
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        setActiveId(null);
        if (!over || active.id === over.id) return;

        const oldIndex = images.findIndex((img) => img.id === active.id);
        const newIndex = images.findIndex((img) => img.id === over.id);
        if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
            onReorderImages(oldIndex, newIndex);
            setStatusMessage(`Фото перемещено на позицию ${newIndex + 1} из ${images.length}`);
        }
    };

    const handleDragCancel = () => {
        setActiveId(null);
    };

    const handleMoveLeft = (index) => {
        if (index <= 0) return;
        onReorderImages(index, index - 1);
        setStatusMessage(`Фото перемещено на позицию ${index} из ${images.length}`);
    };

    const handleMoveRight = (index) => {
        if (index >= images.length - 1) return;
        onReorderImages(index, index + 1);
        setStatusMessage(`Фото перемещено на позицию ${index + 2} из ${images.length}`);
    };

    const handleMakeMain = (index) => {
        if (index <= 0) return;
        onSetMainImage(index);
        setStatusMessage(`Фото выбрано главным (#1 из ${images.length})`);
    };

    const handleRemove = (index) => {
        onRemoveImage(index);
        setStatusMessage(`Фото удалено, осталось ${Math.max(0, images.length - 1)}`);
    };

    return (
        <div
            className={`product-image-manager ${isDragOver ? 'is-drag-over' : ''}`}
            onDragEnter={handleContainerDragEnter}
            onDragOver={handleContainerDragOver}
            onDragLeave={handleContainerDragLeave}
            onDrop={handleContainerDrop}
        >
            <div className="image-manager-header">
                <label className="my_p">
                    Изображения товара {images.length > 0 ? `(${images.length})` : ''}
                </label>
                <span className="image-manager-hint">
                    Перетаскивайте фото для изменения порядка показа. Первое фото — главное.
                </span>
            </div>

            <div
                className={`image-dropzone ${isDragOver ? 'is-drag-over' : ''}`}
                onClick={triggerImageInput}
                onKeyDown={handleDropzoneKeyDown}
                role="button"
                tabIndex={0}
                aria-label="Загрузить фотографии перетаскиванием или выбором файлов"
            >
                <FiUploadCloud className="dropzone-icon" />
                <div className="dropzone-text">
                    <span className="dropzone-title">
                        {isDragOver
                            ? 'Отпустите файлы или папку для загрузки'
                            : 'Перетащите фото или папку из проводника сюда'}
                    </span>
                    <span className="dropzone-subtitle">
                        или <strong>нажмите для выбора файлов</strong> (JPG, PNG, WEBP, до 20 МБ)
                    </span>
                </div>
            </div>

            <input
                type="file"
                ref={imageInputRef}
                onChange={handleInputChange}
                accept="image/*"
                multiple
                style={{ display: 'none' }}
            />

            {uploadWarning && (
                <div className="image-upload-warning" role="alert">
                    <FiAlertCircle className="warning-icon" />
                    <span>{uploadWarning}</span>
                    <button
                        type="button"
                        className="dismiss-warning-btn"
                        onClick={() => setUploadWarning('')}
                        aria-label="Скрыть предупреждение"
                    >
                        <FiX />
                    </button>
                </div>
            )}

            {images.length > 0 && (
                <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                    onDragCancel={handleDragCancel}
                >
                    <SortableContext
                        items={images.map((img) => img.id)}
                        strategy={rectSortingStrategy}
                    >
                        <div className="sortable-images-grid">
                            {images.map((imageObj, index) => (
                                <SortableImageCard
                                    key={imageObj.id}
                                    imageObj={imageObj}
                                    index={index}
                                    totalCount={images.length}
                                    src={getImageSource(imageObj)}
                                    onMakeMain={handleMakeMain}
                                    onMoveLeft={handleMoveLeft}
                                    onMoveRight={handleMoveRight}
                                    onRemove={handleRemove}
                                />
                            ))}
                        </div>
                    </SortableContext>

                    <DragOverlay adjustScale={false}>
                        {activeImage ? (
                            <div className={`sortable-image-card is-overlay ${activeIndex === 0 ? 'main-image' : ''}`}>
                                <div className="card-top-bar">
                                    <span className={`pos-badge ${activeIndex === 0 ? 'is-main' : ''}`}>
                                        {activeIndex === 0 ? '#1 Главное' : `#${activeIndex + 1}`}
                                    </span>
                                    {activeImage.file && <span className="new-badge">Новое</span>}
                                </div>
                                <div className="card-drag-surface">
                                    <img
                                        src={getImageSource(activeImage)}
                                        alt={activeImage.name || 'Перетаскиваемое фото'}
                                        draggable={false}
                                    />
                                </div>
                            </div>
                        ) : null}
                    </DragOverlay>
                </DndContext>
            )}

            <p className="visually-hidden" role="status" aria-live="polite">
                {statusMessage}
            </p>
        </div>
    );
};

export default ProductImageManager;
