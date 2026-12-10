import React, { useState, useEffect, useCallback } from 'react';
import { FiEdit2, FiTrash2, FiExternalLink } from 'react-icons/fi';
import { fetchAllSliders, postSlider, updateSlider, deleteSlider } from '../../../http/SliderApi';
import { useAdminTable } from '../shared/hooks/useAdminTable';
import AdminPageHeader from '../shared/components/AdminPageHeader';
import { AdminTable } from '../shared/components/AdminTable';
import { AdminModal } from '../shared/components/AdminModal';
import { ImageUploader } from '../shared/components/ImageUploader';
import { useMinimizableModal } from '../shared/context/AdminMinimizedModalsContext';
import { useAdminFeedback } from '../shared/context/AdminFeedbackContext';

const COLUMNS = [
    { label: 'ID', sortKey: 'id', width: '68px' },
    { label: 'Баннер', width: '132px' },
    { label: 'Название', sortKey: 'label' },
    { label: 'Описание' },
    { label: 'Ссылка' },
    { label: 'Действия', align: 'right', width: '96px' }
];

export default function SliderTable() {
    const { showToast, confirm } = useAdminFeedback();

    const [sliders, setSliders] = useState([]);
    const [formData, setFormData] = useState({
        label: '',
        image: null,
        description: '',
        link: ''
    });

    const {
        searchTerm,
        handleSearch,
        sortConfig,
        requestSort,
        getSortIndicator,
        filteredItems,
        isModalOpen,
        editingItem,
        openAddModal,
        openEditModal,
        closeModal,
        isLoading,
        setIsLoading,
        isSaving,
        setIsSaving
    } = useAdminTable({
        items: sliders,
        searchFields: ['label', 'description', 'link'],
        initialSort: { key: 'id', direction: 'ascending' }
    });

    const loadSliders = useCallback(async () => {
        setIsLoading(true);
        try {
            const data = await fetchAllSliders();
            setSliders(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Ошибка загрузки слайдеров:', error);
        } finally {
            setIsLoading(false);
        }
    }, [setIsLoading]);

    useEffect(() => {
        loadSliders();
    }, [loadSliders]);

    const sliderModalTitle = editingItem
        ? `Редактирование: ${formData.label || editingItem.label || 'Слайд'}`
        : (formData.label ? `Новый слайд: ${formData.label}` : 'Новый слайд');

    const sliderModalControl = useMinimizableModal({
        id: 'sliders',
        sectionId: 'sliders',
        sectionLabel: 'Слайдеры',
        title: sliderModalTitle,
        isOpen: isModalOpen,
        onClose: closeModal
    });

    const handleOpenAdd = () => {
        if (!sliderModalControl.guardOpen()) return;
        setFormData({ label: '', image: null, description: '', link: '' });
        openAddModal();
    };

    const handleOpenEdit = (slider) => {
        if (!sliderModalControl.guardOpen()) return;
        setFormData({
            label: slider.label || '',
            image: slider.image || null,
            description: slider.description || '',
            link: slider.link || ''
        });
        openEditModal(slider);
    };

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const fd = new FormData();
            fd.append('label', formData.label || '');
            fd.append('description', formData.description || '');
            fd.append('link', formData.link || '');

            if (formData.image instanceof File) {
                fd.append('image', formData.image);
            }

            if (editingItem) {
                await updateSlider(editingItem.id, fd);
            } else {
                await postSlider(fd);
            }

            await loadSliders();
            closeModal();
            showToast({
                message: editingItem ? 'Слайд обновлён' : 'Слайд добавлен',
                type: 'success'
            });
        } catch (error) {
            console.error('Ошибка сохранения слайдера:', error);
            showToast({ message: 'Ошибка при сохранении слайда', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (id) => {
        const ok = await confirm({
            title: 'Удалить слайд?',
            message: 'Слайд будет удалён с главной страницы.',
            confirmText: 'Удалить',
            cancelText: 'Отмена',
            variant: 'danger'
        });
        if (!ok) return;

        try {
            await deleteSlider(id);
            await loadSliders();
            showToast({ message: 'Слайд удалён', type: 'success' });
        } catch (error) {
            console.error('Ошибка удаления слайдера:', error);
            showToast({ message: 'Ошибка при удалении слайда', type: 'error' });
        }
    };

    return (
        <div className="admin-page-container">
            <AdminPageHeader
                title="Слайдеры"
                count={sliders.length}
                searchTerm={searchTerm}
                onSearch={handleSearch}
                searchPlaceholder="Поиск слайда..."
                onAdd={handleOpenAdd}
                addButtonText="Добавить слайд"
            />

            <AdminTable
                columns={COLUMNS}
                data={filteredItems}
                sortConfig={sortConfig}
                onSort={requestSort}
                getSortIndicator={getSortIndicator}
                isLoading={isLoading}
                emptyMessage="Слайдеры не найдены"
                renderRow={(slider) => (
                    <tr
                        key={slider.id}
                        className="clickable-row"
                        onClick={() => handleOpenEdit(slider)}
                    >
                        <td className="tabular-cell" style={{ color: 'var(--admin-text-muted)', fontWeight: 500 }}>#{slider.id}</td>
                        <td>
                            {slider.image ? (
                                <img
                                    src={`${process.env.REACT_APP_API_URL}static/images/${slider.image}`}
                                    alt={slider.label}
                                    style={{
                                        width: '96px',
                                        height: '44px',
                                        objectFit: 'cover',
                                        borderRadius: '8px',
                                        border: '1px solid var(--admin-border)',
                                        display: 'block'
                                    }}
                                />
                            ) : (
                                <span style={{ color: 'var(--admin-text-muted)', fontSize: '12.5px' }}>Нет баннера</span>
                            )}
                        </td>
                        <td style={{ fontWeight: 500, color: 'var(--admin-text-main)' }}>{slider.label}</td>
                        <td style={{ color: 'var(--admin-text-secondary)', maxWidth: '280px' }}>{slider.description || '—'}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                            {slider.link ? (
                                <a
                                    href={slider.link}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{ color: 'var(--admin-primary)', display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
                                >
                                    <span>{slider.link}</span>
                                    <FiExternalLink style={{ fontSize: '12px' }} />
                                </a>
                            ) : '—'}
                        </td>
                        <td className="text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="action-buttons-group">
                                <button
                                    type="button"
                                    className="btn-action edit"
                                    onClick={() => handleOpenEdit(slider)}
                                    title="Редактировать"
                                    aria-label={`Редактировать слайд #${slider.id}`}
                                >
                                    <FiEdit2 />
                                </button>
                                <button
                                    type="button"
                                    className="btn-action delete"
                                    onClick={() => handleDelete(slider.id)}
                                    title="Удалить"
                                    aria-label={`Удалить слайд #${slider.id}`}
                                >
                                    <FiTrash2 />
                                </button>
                            </div>
                        </td>
                    </tr>
                )}
            />

            <AdminModal
                isOpen={isModalOpen}
                isMinimized={sliderModalControl.isMinimized}
                onMinimize={sliderModalControl.minimize}
                portalTarget={sliderModalControl.portalTarget}
                onClose={closeModal}
                title={editingItem ? 'Редактирование слайда' : 'Новый слайд'}
                subtitle="Настройте заголовок, баннер и ссылку для перехода"
                onSubmit={handleSubmit}
                isSubmitting={isSaving}
                submitText={editingItem ? 'Сохранить изменения' : 'Создать слайд'}
            >
                <div className="admin-form-group">
                    <label className="admin-form-label">
                        Название слайда <span className="required">*</span>
                    </label>
                    <input
                        type="text"
                        name="label"
                        value={formData.label}
                        onChange={handleInputChange}
                        placeholder="Например: Скидки до 50% на аксессуары"
                        required
                        className="admin-form-input"
                    />
                </div>

                <div className="admin-form-group">
                    <label className="admin-form-label">Описание</label>
                    <textarea
                        name="description"
                        value={formData.description}
                        onChange={handleInputChange}
                        placeholder="Краткое описание акции или предложения"
                        className="admin-form-textarea"
                    />
                </div>

                <div className="admin-form-group">
                    <label className="admin-form-label">Ссылка для перехода</label>
                    <input
                        type="text"
                        name="link"
                        value={formData.link}
                        onChange={handleInputChange}
                        placeholder="Например: /kategory/sale или https://..."
                        className="admin-form-input"
                    />
                </div>

                <div className="admin-form-group">
                    <ImageUploader
                        label="Баннер слайдера"
                        value={formData.image}
                        onChange={(file) => setFormData((prev) => ({ ...prev, image: file }))}
                        onRemove={() => setFormData((prev) => ({ ...prev, image: null }))}
                    />
                </div>
            </AdminModal>
        </div>
    );
}
