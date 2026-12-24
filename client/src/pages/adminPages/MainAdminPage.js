import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useHistory } from 'react-router-dom';
import { AdminSidebar } from './shared/components/AdminSidebar';
import AdminSummary from './summary/AdminSummary';
import './MainAdminPage.scss';
import CategoriesSection from './сategoryTable/CategoriesSection';
import FilterTable from './filterTable/FilterTable';
import ItemTable from './itemTable/ItemTable';
import ItemGroupTable from './itemGroupTable/ItemGroupTable';
import QuestionTable from './qwestionTable/QuestionTable';
import SliderTable from './sliderTable/SliderTable';
import ReviewTable from './reviewTable/ReviewTable';
import OrderTable from './orderTable/OrderTable';
import PriceListManager from './priceLists/PriceListManager';
import PriceHistoryPage from './priceHistory/PriceHistoryPage';
import { AdminMinimizedModalsProvider, useAdminMinimizedModalsContext } from './shared/context/AdminMinimizedModalsContext';
import { AdminFeedbackProvider } from './shared/context/AdminFeedbackContext';
import { AdminShellProvider, useAdminShell } from './shared/context/AdminShellContext';
import { MinimizedModalsDock } from './shared/components/MinimizedModalsDock';

const KEEP_ALIVE_SECTIONS = [
    { id: 'products', Component: ItemTable, modalSectionIds: ['products'] },
    { id: 'categories', Component: CategoriesSection, modalSectionIds: ['categories', 'mainCategories'] },
    { id: 'filters', Component: FilterTable, modalSectionIds: ['filters'] },
    { id: 'itemGroup', Component: ItemGroupTable, modalSectionIds: ['itemGroup'] },
    { id: 'sliders', Component: SliderTable, modalSectionIds: ['sliders'] },
    { id: 'prices', Component: PriceListManager, modalSectionIds: ['prices'] }
];

const KEEP_ALIVE_IDS = new Set(KEEP_ALIVE_SECTIONS.map((s) => s.id));

function normalizeTabId(rawTab) {
    if (!rawTab) return 'summary';
    if (rawTab === 'mainCategories') return 'categories';
    if (rawTab === 'questions') return 'qwestion';
    if (rawTab === 'price-history') return 'priceHistory';
    return rawTab;
}

function MainAdminLayout({ rawTab, onSyncTab }) {
    const { activeSectionsWithModals, setPortalTarget } = useAdminMinimizedModalsContext();
    const { navigateTo } = useAdminShell();

    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
        const saved = localStorage.getItem('adminSidebarCollapsed');
        return saved !== null ? JSON.parse(saved) : false;
    });

    const activeComponent = normalizeTabId(rawTab);

    useEffect(() => {
        localStorage.setItem('adminSidebarCollapsed', JSON.stringify(isSidebarCollapsed));
    }, [isSidebarCollapsed]);

    const handleToggleCollapse = () => {
        setIsSidebarCollapsed((prev) => !prev);
    };

    const handleMenuClick = useCallback((componentId) => {
        onSyncTab(componentId);
    }, [onSyncTab]);

    const renderNonKeepAliveComponent = () => {
        if (KEEP_ALIVE_IDS.has(activeComponent)) return null;

        switch (activeComponent) {
            case 'summary':
                return <AdminSummary onNavigate={(t, payload) => navigateTo(t, payload)} />;
            case 'qwestion':
                return <QuestionTable />;
            case 'orders':
                return <OrderTable />;
            case 'reviews':
                return <ReviewTable />;
            case 'priceHistory':
                return <PriceHistoryPage />;
            default:
                return <AdminSummary onNavigate={(t, payload) => navigateTo(t, payload)} />;
        }
    };

    return (
        <div className="admin-root-layout">
            <AdminSidebar
                activeComponent={activeComponent}
                onMenuClick={handleMenuClick}
                isCollapsed={isSidebarCollapsed}
                onToggleCollapse={handleToggleCollapse}
            />
            <main className="admin-main-viewport">
                {KEEP_ALIVE_SECTIONS.map(({ id, Component, modalSectionIds }) => {
                    const isActive = activeComponent === id;
                    const hasMinimized = modalSectionIds.some((secId) => activeSectionsWithModals.has(secId));
                    const shouldStayMounted = isActive || hasMinimized;
                    if (!shouldStayMounted) return null;

                    return (
                        <div
                            key={id}
                            className={isActive ? 'admin-tab-pane' : 'admin-tab-pane admin-tab-pane--hidden'}
                            aria-hidden={!isActive}
                        >
                            {id === 'categories' ? (
                                <Component requestedMainTab={rawTab === 'mainCategories'} />
                            ) : (
                                <Component />
                            )}
                        </div>
                    );
                })}
                {renderNonKeepAliveComponent()}
            </main>
            <MinimizedModalsDock />
            <div id="admin-modal-portal-root" ref={setPortalTarget} />
        </div>
    );
}

function MainAdminPage() {
    const { tab } = useParams();
    const history = useHistory();

    const [currentTab, setCurrentTab] = useState(() => {
        if (tab) return tab;
        return localStorage.getItem('adminActiveComponent') || 'summary';
    });

    useEffect(() => {
        if (tab) {
            setCurrentTab(tab);
            localStorage.setItem('adminActiveComponent', tab);
        } else {
            const target = localStorage.getItem('adminActiveComponent') || 'summary';
            history.replace(`/admin/${target}`);
        }
    }, [tab, history]);

    const handleNavigateRoute = useCallback((nextTab) => {
        setCurrentTab(nextTab);
        localStorage.setItem('adminActiveComponent', nextTab);
        history.push(`/admin/${nextTab}`);
    }, [history]);

    return (
        <AdminFeedbackProvider>
            <AdminMinimizedModalsProvider>
                <AdminShellProvider onNavigateRoute={handleNavigateRoute}>
                    <MainAdminLayout
                        rawTab={currentTab}
                        onSyncTab={(nextTab) => {
                            setCurrentTab(nextTab);
                            localStorage.setItem('adminActiveComponent', nextTab);
                        }}
                    />
                </AdminShellProvider>
            </AdminMinimizedModalsProvider>
        </AdminFeedbackProvider>
    );
}

export default MainAdminPage;
