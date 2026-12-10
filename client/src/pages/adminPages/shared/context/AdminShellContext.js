import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { fetchAllOrders } from '../../../../http/orderApi';
import { fetchAllReview } from '../../../../http/reviewApi';

const AdminShellContext = createContext(null);

export function AdminShellProvider({ children, onNavigateRoute }) {
    const [badges, setBadges] = useState({
        newOrdersCount: 0,
        attentionReviewsCount: 0
    });
    const [navIntent, setNavIntent] = useState(null);

    const refreshBadges = useCallback(async () => {
        try {
            const [orders, reviews] = await Promise.all([
                fetchAllOrders().catch(() => []),
                fetchAllReview().catch(() => [])
            ]);
            const safeOrders = Array.isArray(orders) ? orders : [];
            const safeReviews = Array.isArray(reviews) ? reviews : [];

            const newOrdersCount = safeOrders.filter((o) => (o.orderStage || 'start') === 'start').length;
            const attentionReviewsCount = safeReviews.filter(
                (r) => parseInt(r.mark, 10) <= 2 || r.isShowed === false
            ).length;

            setBadges({ newOrdersCount, attentionReviewsCount });
        } catch (error) {
            console.error('Ошибка обновления счётчиков панели:', error);
        }
    }, []);

    useEffect(() => {
        refreshBadges();
    }, [refreshBadges]);

    const navigateTo = useCallback((tab, payload = null) => {
        if (payload) {
            setNavIntent({ tab, payload, token: Date.now() });
        } else {
            setNavIntent(null);
        }
        onNavigateRoute?.(tab);
    }, [onNavigateRoute]);

    const clearNavIntent = useCallback(() => {
        setNavIntent(null);
    }, []);

    const value = useMemo(() => ({
        badges,
        refreshBadges,
        navIntent,
        navigateTo,
        clearNavIntent
    }), [badges, refreshBadges, navIntent, navigateTo, clearNavIntent]);

    return (
        <AdminShellContext.Provider value={value}>
            {children}
        </AdminShellContext.Provider>
    );
}

export function useAdminShell() {
    const ctx = useContext(AdminShellContext);
    if (ctx) return ctx;
    return {
        badges: { newOrdersCount: 0, attentionReviewsCount: 0 },
        refreshBadges: () => {},
        navIntent: null,
        navigateTo: () => {},
        clearNavIntent: () => {}
    };
}
