import React, { useState, useEffect } from 'react';
import {
    FiPackage,
    FiShoppingBag,
    FiMessageSquare,
    FiLayers,
    FiPlus,
    FiArrowRight,
    FiInbox
} from 'react-icons/fi';
import { fetchAllItem } from '../../../http/itemApi';
import { fetchAllKategory } from '../../../http/KategoryApi';
import { fetchAllOrders } from '../../../http/orderApi';
import { fetchAllReview } from '../../../http/reviewApi';
import { AdminBadge } from '../shared/components/AdminBadge';
import './AdminSummary.scss';

const STAGE_LABELS = {
    start: { label: 'Новый', variant: 'warning' },
    inProcess: { label: 'В обработке', variant: 'info' },
    finished: { label: 'Завершен', variant: 'success' },
    canceled: { label: 'Отменен', variant: 'danger' }
};

export default function AdminSummary({ onNavigate }) {
    const [stats, setStats] = useState({
        itemsCount: 0,
        outOfStockCount: 0,
        hiddenItemsCount: 0,
        mainCategoriesCount: 0,
        subCategoriesCount: 0,
        ordersCount: 0,
        newOrdersCount: 0,
        reviewsCount: 0,
        attentionReviewsCount: 0,
        recentOrders: [],
        averageRating: 0
    });
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        loadSummary();
    }, []);

    const loadSummary = async () => {
        setIsLoading(true);
        try {
            const [items, categories, orders, reviews] = await Promise.all([
                fetchAllItem().catch(() => []),
                fetchAllKategory().catch(() => []),
                fetchAllOrders().catch(() => []),
                fetchAllReview().catch(() => [])
            ]);

            const safeItems = Array.isArray(items) ? items : [];
            const safeCategories = Array.isArray(categories) ? categories : [];
            const safeOrders = Array.isArray(orders) ? orders : [];
            const safeReviews = Array.isArray(reviews) ? reviews : [];

            let avgRating = 0;
            if (safeReviews.length > 0) {
                const totalRating = safeReviews.reduce((acc, r) => acc + (parseFloat(r.mark) || 0), 0);
                avgRating = (totalRating / safeReviews.length).toFixed(1);
            }

            const newOrdersCount = safeOrders.filter((o) => (o.orderStage || 'start') === 'start').length;
            const attentionReviewsCount = safeReviews.filter(
                (r) => parseInt(r.mark, 10) <= 2 || r.isShowed === false
            ).length;
            const outOfStockCount = safeItems.filter((i) => !i.isExist).length;
            const hiddenItemsCount = safeItems.filter((i) => !i.isShowed).length;
            const mainCategoriesCount = safeCategories.filter((c) => Number(c.parentId) === 0).length;
            const subCategoriesCount = safeCategories.length - mainCategoriesCount;

            setStats({
                itemsCount: safeItems.length,
                outOfStockCount,
                hiddenItemsCount,
                mainCategoriesCount,
                subCategoriesCount,
                ordersCount: safeOrders.length,
                newOrdersCount,
                reviewsCount: safeReviews.length,
                attentionReviewsCount,
                recentOrders: [...safeOrders].sort((a, b) => (b.id || 0) - (a.id || 0)).slice(0, 6),
                averageRating: avgRating
            });
        } catch (error) {
            console.error('Ошибка загрузки сводки:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const formatOrderDate = (dateString) => {
        if (!dateString) return '—';
        return new Date(dateString).toLocaleDateString('ru-RU', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    return (
        <div className="admin-summary-page">
            <header className="summary-top-bar">
                <h1 className="summary-title">Сводка</h1>
                <div className="summary-quick-actions">
                    <button
                        type="button"
                        className="btn-quick-outline"
                        onClick={() => onNavigate('orders')}
                    >
                        <FiShoppingBag />
                        <span>Заказы</span>
                    </button>
                    <button
                        type="button"
                        className="btn-quick-add"
                        onClick={() => onNavigate('products', { openAdd: true })}
                    >
                        <FiPlus />
                        <span>Добавить товар</span>
                    </button>
                </div>
            </header>

            <div className="metrics-grid">
                <button type="button" className="metric-card" onClick={() => onNavigate('orders')}>
                    <div className="metric-header">
                        <span className="metric-label">Новые заказы</span>
                        <FiShoppingBag className="metric-icon" />
                    </div>
                    <div className="metric-value">
                        {isLoading ? '—' : stats.newOrdersCount}
                    </div>
                    <div className="metric-footer">
                        <span className="metric-hint">Всего заказов: {stats.ordersCount}</span>
                        <FiArrowRight className="metric-arrow" />
                    </div>
                </button>

                <button type="button" className="metric-card" onClick={() => onNavigate('reviews')}>
                    <div className="metric-header">
                        <span className="metric-label">Требуют модерации</span>
                        <FiMessageSquare className="metric-icon" />
                    </div>
                    <div className="metric-value">
                        {isLoading ? '—' : stats.attentionReviewsCount}
                    </div>
                    <div className="metric-footer">
                        <span className="metric-hint">
                            Отзывов: {stats.reviewsCount} · ★ {stats.averageRating || '—'}
                        </span>
                        <FiArrowRight className="metric-arrow" />
                    </div>
                </button>

                <button type="button" className="metric-card" onClick={() => onNavigate('products')}>
                    <div className="metric-header">
                        <span className="metric-label">Товары в каталоге</span>
                        <FiPackage className="metric-icon" />
                    </div>
                    <div className="metric-value">
                        {isLoading ? '—' : stats.itemsCount}
                    </div>
                    <div className="metric-footer">
                        <span className="metric-hint">
                            Нет в наличии: {stats.outOfStockCount} · Скрыто: {stats.hiddenItemsCount}
                        </span>
                        <FiArrowRight className="metric-arrow" />
                    </div>
                </button>

                <button type="button" className="metric-card" onClick={() => onNavigate('categories')}>
                    <div className="metric-header">
                        <span className="metric-label">Категории</span>
                        <FiLayers className="metric-icon" />
                    </div>
                    <div className="metric-value">
                        {isLoading ? '—' : stats.mainCategoriesCount + stats.subCategoriesCount}
                    </div>
                    <div className="metric-footer">
                        <span className="metric-hint">
                            Главных: {stats.mainCategoriesCount} · Подкатегорий: {stats.subCategoriesCount}
                        </span>
                        <FiArrowRight className="metric-arrow" />
                    </div>
                </button>
            </div>

            <section className="summary-section">
                <div className="section-header">
                    <h2 className="section-title">Недавние заказы</h2>
                    <button
                        type="button"
                        className="btn-view-all"
                        onClick={() => onNavigate('orders')}
                    >
                        Все заказы <FiArrowRight />
                    </button>
                </div>

                <div className="recent-orders-card">
                    {stats.recentOrders.length > 0 ? (
                        <table className="recent-orders-table">
                            <thead>
                                <tr>
                                    <th>Номер</th>
                                    <th>Дата</th>
                                    <th>Клиент</th>
                                    <th>Телефон</th>
                                    <th className="text-right">Сумма</th>
                                    <th className="text-center">Статус</th>
                                </tr>
                            </thead>
                            <tbody>
                                {stats.recentOrders.map((order) => {
                                    const stage = STAGE_LABELS[order.orderStage] || {
                                        label: order.orderStage || 'Новый',
                                        variant: 'neutral'
                                    };
                                    return (
                                        <tr
                                            key={order.id}
                                            onClick={() => onNavigate('orders', { openOrderId: order.id })}
                                            title="Открыть заказ"
                                        >
                                            <td className="order-id">#{order.id}</td>
                                            <td className="order-date">{formatOrderDate(order.createdAt)}</td>
                                            <td className="order-client">{order.name || 'Без имени'}</td>
                                            <td className="order-phone">{order.phone || '—'}</td>
                                            <td className="order-price text-right">
                                                {order.price ? `${order.price} BYN` : '—'}
                                            </td>
                                            <td className="text-center">
                                                <AdminBadge variant={stage.variant} dot>
                                                    {stage.label}
                                                </AdminBadge>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    ) : (
                        <div className="empty-orders-placeholder">
                            <FiInbox className="placeholder-icon" />
                            <p>Заказов пока нет</p>
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
}
