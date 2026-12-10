import React, { useState, useEffect, useCallback } from 'react';
import { FiEdit2, FiTrash2, FiStar } from 'react-icons/fi';
import { fetchAllReview, updateOneReview, deleteReviewById } from '../../../http/reviewApi';
import { fetchAllItem } from '../../../http/itemApi';
import { useAdminTable } from '../shared/hooks/useAdminTable';
import AdminPageHeader from '../shared/components/AdminPageHeader';
import { AdminTable } from '../shared/components/AdminTable';
import { AdminModal } from '../shared/components/AdminModal';
import { useAdminFeedback } from '../shared/context/AdminFeedbackContext';
import { useAdminShell } from '../shared/context/AdminShellContext';
import './ReviewTable.scss';

const COLUMNS = [
    { label: 'ID', sortKey: 'id', width: '68px' },
    { label: 'Товар', width: '21%' },
    { label: 'Автор', sortKey: 'userName', width: '14%' },
    { label: 'Оценка', sortKey: 'mark', align: 'center', width: '88px' },
    { label: 'Отзыв' },
    { label: 'Дата', sortKey: 'createdAt', width: '110px' },
    { label: 'На сайте', align: 'center', width: '100px' },
    { label: 'Действия', align: 'right', width: '96px' }
];

function parseReviewImages(rawImages) {
    if (Array.isArray(rawImages)) return rawImages;
    if (typeof rawImages === 'string') {
        try {
            const parsed = JSON.parse(rawImages);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }
    return [];
}

export default function ReviewTable() {
    const { showToast, confirm } = useAdminFeedback();
    const { refreshBadges } = useAdminShell();

    const [reviews, setReviews] = useState([]);
    const [items, setItems] = useState([]);
    const [activeTab, setActiveTab] = useState('all'); // 'all' | 'reviews' | 'complaints'

    const [formData, setFormData] = useState({
        userName: '',
        mark: 5,
        description: '',
        label: '',
        isShowed: true,
        images: []
    });

    const getItemName = (itemId) => {
        const found = items.find((i) => i.id === itemId);
        return found ? found.name : `Товар #${itemId}`;
    };

    const {
        searchTerm,
        handleSearch,
        sortConfig,
        requestSort,
        getSortIndicator,
        filteredItems,
        isModalOpen,
        editingItem,
        openEditModal,
        closeModal,
        isLoading,
        setIsLoading,
        isSaving,
        setIsSaving
    } = useAdminTable({
        items: reviews,
        searchFields: ['userName', 'description', 'label'],
        customFilter: (review) => {
            const mark = parseInt(review.mark, 10);
            if (activeTab === 'reviews' && mark <= 2) return false;
            if (activeTab === 'complaints' && mark > 2) return false;
            return true;
        },
        initialSort: { key: 'id', direction: 'descending' }
    });

    const loadData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [reviewsData, itemsData] = await Promise.all([
                fetchAllReview(),
                fetchAllItem()
            ]);
            setReviews(Array.isArray(reviewsData) ? reviewsData : []);
            setItems(Array.isArray(itemsData) ? itemsData : []);
        } catch (error) {
            console.error('Ошибка загрузки отзывов:', error);
        } finally {
            setIsLoading(false);
        }
    }, [setIsLoading]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleQuickToggleVisibility = async (review) => {
        const nextShowed = !review.isShowed;
        const previous = reviews;
        setReviews((prev) => prev.map((r) => (r.id === review.id ? { ...r, isShowed: nextShowed } : r)));

        try {
            const fd = new FormData();
            fd.append('userName', review.userName || '');
            fd.append('mark', review.mark ?? 5);
            fd.append('description', review.description || '');
            fd.append('label', review.label || '');
            fd.append('isShowed', nextShowed);
            parseReviewImages(review.images).forEach((img) => {
                fd.append('imageStrings', img);
            });

            await updateOneReview(review.id, fd);
            refreshBadges();
            showToast({
                message: nextShowed ? 'Отзыв опубликован' : 'Отзыв скрыт',
                type: 'success',
                duration: 2200
            });
        } catch (error) {
            console.error('Ошибка смены видимости отзыва:', error);
            setReviews(previous);
            showToast({ message: 'Не удалось обновить статус отзыва', type: 'error' });
        }
    };

    const handleOpenEdit = (review) => {
        setFormData({
            userName: review.userName || '',
            mark: parseInt(review.mark, 10) || 5,
            description: review.description || '',
            label: review.label || '',
            isShowed: review.isShowed !== false,
            images: parseReviewImages(review.images)
        });
        openEditModal(review);
    };

    const handleInputChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!editingItem) return;

        setIsSaving(true);
        try {
            const myFormData = new FormData();
            myFormData.append('userName', formData.userName);
            myFormData.append('mark', formData.mark);
            myFormData.append('description', formData.description);
            myFormData.append('label', formData.label);
            myFormData.append('isShowed', formData.isShowed);
            (formData.images || []).forEach((img) => {
                myFormData.append('imageStrings', img);
            });

            await updateOneReview(editingItem.id, myFormData);
            await loadData();
            refreshBadges();
            closeModal();
            showToast({ message: 'Отзыв сохранён', type: 'success' });
        } catch (error) {
            console.error('Ошибка сохранения отзыва:', error);
            showToast({ message: 'Ошибка при сохранении отзыва', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (id) => {
        const ok = await confirm({
            title: 'Удалить отзыв?',
            message: 'Отзыв будет удалён без возможности восстановления.',
            confirmText: 'Удалить',
            cancelText: 'Отмена',
            variant: 'danger'
        });
        if (!ok) return;

        try {
            await deleteReviewById(id);
            await loadData();
            refreshBadges();
            showToast({ message: 'Отзыв удалён', type: 'success' });
        } catch (error) {
            console.error('Ошибка удаления отзыва:', error);
            showToast({ message: 'Ошибка при удалении отзыва', type: 'error' });
        }
    };

    const formatDate = (dateString) => {
        if (!dateString) return '—';
        return new Date(dateString).toLocaleDateString('ru-RU');
    };

    return (
        <div className="admin-page-container admin-reviews-view">
            <AdminPageHeader
                title="Отзывы и жалобы"
                count={filteredItems.length}
                searchTerm={searchTerm}
                onSearch={handleSearch}
                searchPlaceholder="Поиск по автору, тексту..."
            >
                <div className="review-filter-tabs" role="tablist" aria-label="Фильтр отзывов">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'all'}
                        className={`tab-btn ${activeTab === 'all' ? 'active' : ''}`}
                        onClick={() => setActiveTab('all')}
                    >
                        Все ({reviews.length})
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'reviews'}
                        className={`tab-btn ${activeTab === 'reviews' ? 'active' : ''}`}
                        onClick={() => setActiveTab('reviews')}
                    >
                        Положительные ({reviews.filter((r) => parseInt(r.mark, 10) > 2).length})
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'complaints'}
                        className={`tab-btn complaints ${activeTab === 'complaints' ? 'active' : ''}`}
                        onClick={() => setActiveTab('complaints')}
                    >
                        Жалобы ({reviews.filter((r) => parseInt(r.mark, 10) <= 2).length})
                    </button>
                </div>
            </AdminPageHeader>

            <AdminTable
                columns={COLUMNS}
                data={filteredItems}
                sortConfig={sortConfig}
                onSort={requestSort}
                getSortIndicator={getSortIndicator}
                isLoading={isLoading}
                emptyMessage="Отзывы не найдены"
                renderRow={(review) => {
                    const mark = parseInt(review.mark, 10) || 5;
                    const isComplaint = mark <= 2;

                    return (
                        <tr
                            key={review.id}
                            className="clickable-row"
                            onClick={() => handleOpenEdit(review)}
                        >
                            <td className="review-id-cell tabular-cell">#{review.id}</td>
                            <td className="review-product-cell">{getItemName(review.itemId)}</td>
                            <td className="review-author-cell">{review.userName || 'Аноним'}</td>
                            <td className="text-center tabular-cell">
                                <span className={`review-mark-badge ${isComplaint ? 'is-low' : 'is-good'}`}>
                                    <FiStar /> {mark}
                                </span>
                            </td>
                            <td>
                                <div className="review-text-stack">
                                    {review.label && <strong className="review-label">{review.label}</strong>}
                                    <span className="review-description">
                                        {review.description || '—'}
                                    </span>
                                </div>
                            </td>
                            <td className="review-date-cell tabular-cell">{formatDate(review.createdAt)}</td>
                            <td className="text-center" onClick={(e) => e.stopPropagation()}>
                                <label
                                    className="review-toggle-switch"
                                    title={review.isShowed ? 'Опубликован на сайте' : 'Скрыт с сайта'}
                                >
                                    <input
                                        type="checkbox"
                                        checked={Boolean(review.isShowed)}
                                        onChange={() => handleQuickToggleVisibility(review)}
                                        aria-label={`Опубликовать отзыв #${review.id}`}
                                    />
                                    <span className="slider" />
                                </label>
                            </td>
                            <td className="text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="action-buttons-group">
                                    <button
                                        type="button"
                                        className="btn-action edit"
                                        onClick={() => handleOpenEdit(review)}
                                        title="Редактировать"
                                        aria-label={`Редактировать отзыв #${review.id}`}
                                    >
                                        <FiEdit2 />
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-action delete"
                                        onClick={() => handleDelete(review.id)}
                                        title="Удалить"
                                        aria-label={`Удалить отзыв #${review.id}`}
                                    >
                                        <FiTrash2 />
                                    </button>
                                </div>
                            </td>
                        </tr>
                    );
                }}
            />

            <AdminModal
                isOpen={isModalOpen}
                onClose={closeModal}
                title="Модерация отзыва"
                subtitle={`Отзыв к товару: ${getItemName(editingItem?.itemId)}`}
                onSubmit={handleSubmit}
                isSubmitting={isSaving}
                submitText="Сохранить изменения"
            >
                <div className="admin-form-row">
                    <div className="admin-form-group">
                        <label className="admin-form-label">Автор</label>
                        <input
                            type="text"
                            name="userName"
                            value={formData.userName}
                            onChange={handleInputChange}
                            className="admin-form-input"
                        />
                    </div>

                    <div className="admin-form-group">
                        <label className="admin-form-label">Оценка (от 1 до 5)</label>
                        <select
                            name="mark"
                            value={formData.mark}
                            onChange={handleInputChange}
                            className="admin-form-select"
                        >
                            <option value="5">5 — Отлично</option>
                            <option value="4">4 — Хорошо</option>
                            <option value="3">3 — Удовлетворительно</option>
                            <option value="2">2 — Плохо</option>
                            <option value="1">1 — Ужасно</option>
                        </select>
                    </div>
                </div>

                <div className="admin-form-group">
                    <label className="admin-form-label">Заголовок отзыва</label>
                    <input
                        type="text"
                        name="label"
                        value={formData.label}
                        onChange={handleInputChange}
                        className="admin-form-input"
                    />
                </div>

                <div className="admin-form-group">
                    <label className="admin-form-label">Текст отзыва</label>
                    <textarea
                        name="description"
                        value={formData.description}
                        onChange={handleInputChange}
                        className="admin-form-textarea"
                    />
                </div>

                <div className="admin-form-group">
                    <label className="admin-form-checkbox">
                        <input
                            type="checkbox"
                            name="isShowed"
                            checked={formData.isShowed}
                            onChange={handleInputChange}
                        />
                        <span>Отображать отзыв на сайте (опубликован)</span>
                    </label>
                </div>
            </AdminModal>
        </div>
    );
}
