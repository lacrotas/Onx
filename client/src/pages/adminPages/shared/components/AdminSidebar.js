import React from 'react';
import { useHistory } from 'react-router-dom';
import {
    FiBarChart2,
    FiPackage,
    FiGrid,
    FiFilter,
    FiSliders,
    FiShoppingBag,
    FiMessageSquare,
    FiHelpCircle,
    FiImage,
    FiFileText,
    FiClock,
    FiChevronLeft,
    FiChevronRight,
    FiExternalLink
} from 'react-icons/fi';
import { useAdminShell } from '../context/AdminShellContext';
import './AdminSidebar.scss';

const NAV_GROUPS = [
    {
        title: 'Работа',
        items: [
            { id: 'summary', label: 'Сводка', icon: FiBarChart2 },
            { id: 'orders', label: 'Заказы', icon: FiShoppingBag, badgeKey: 'newOrdersCount', badgeTone: 'info' },
            { id: 'reviews', label: 'Отзывы', icon: FiMessageSquare, badgeKey: 'attentionReviewsCount', badgeTone: 'warning' }
        ]
    },
    {
        title: 'Каталог',
        items: [
            { id: 'products', label: 'Товары', icon: FiPackage },
            { id: 'categories', label: 'Категории', icon: FiGrid },
            { id: 'filters', label: 'Фильтры', icon: FiFilter },
            { id: 'itemGroup', label: 'Группы товаров', icon: FiSliders },
            { id: 'prices', label: 'Прайс-листы', icon: FiFileText },
            { id: 'priceHistory', label: 'История прайсов', icon: FiClock }
        ]
    },
    {
        title: 'Витрина',
        items: [
            { id: 'sliders', label: 'Слайдеры', icon: FiImage },
            { id: 'qwestion', label: 'Вопросы / FAQ', icon: FiHelpCircle }
        ]
    }
];

export function AdminSidebar({
    activeComponent,
    onMenuClick,
    isCollapsed,
    onToggleCollapse
}) {
    const history = useHistory();
    const { badges } = useAdminShell();

    const normalizedActive = activeComponent === 'mainCategories'
        ? 'categories'
        : (activeComponent === 'questions'
            ? 'qwestion'
            : (activeComponent === 'price-history' ? 'priceHistory' : activeComponent));

    const handleItemClick = (id) => {
        onMenuClick(id);
        history.push(`/admin/${id}`);
    };

    const handleGoToShop = () => {
        window.open('/', '_blank');
    };

    return (
        <aside className={`admin-modern-sidebar ${isCollapsed ? 'collapsed' : ''}`}>
            <div className="sidebar-brand">
                <div className="brand-logo">
                    {!isCollapsed && <span className="logo-text">ONX · Управление</span>}
                </div>
                <button
                    type="button"
                    className="sidebar-collapse-btn"
                    onClick={onToggleCollapse}
                    title={isCollapsed ? 'Развернуть меню' : 'Свернуть меню'}
                    aria-label={isCollapsed ? 'Развернуть меню' : 'Свернуть меню'}
                >
                    {isCollapsed ? <FiChevronRight /> : <FiChevronLeft />}
                </button>
            </div>

            <nav className="sidebar-scrollable" aria-label="Разделы админки">
                {NAV_GROUPS.map((group) => (
                    <div key={group.title} className="nav-group">
                        {!isCollapsed && <div className="group-title">{group.title}</div>}
                        <ul className="group-list">
                            {group.items.map((item) => {
                                const Icon = item.icon;
                                const isActive = normalizedActive === item.id;
                                const badgeCount = item.badgeKey ? (badges[item.badgeKey] || 0) : 0;

                                return (
                                    <li key={item.id} className="nav-item-wrapper">
                                        <button
                                            type="button"
                                            className={`nav-item-btn ${isActive ? 'active' : ''}`}
                                            onClick={() => handleItemClick(item.id)}
                                            title={isCollapsed ? item.label : undefined}
                                        >
                                            <Icon className="nav-icon" />
                                            {!isCollapsed && <span className="nav-label">{item.label}</span>}
                                            {badgeCount > 0 && (
                                                <span
                                                    className={`nav-badge tone-${item.badgeTone || 'info'} ${isCollapsed ? 'is-compact' : ''}`}
                                                    title={`${badgeCount}`}
                                                >
                                                    {isCollapsed ? '' : badgeCount}
                                                </span>
                                            )}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ))}
            </nav>

            <div className="sidebar-footer">
                <button
                    type="button"
                    className="footer-btn"
                    onClick={handleGoToShop}
                    title={isCollapsed ? 'Открыть витрину' : undefined}
                >
                    <FiExternalLink className="footer-icon" />
                    {!isCollapsed && <span>Открыть витрину</span>}
                </button>
            </div>
        </aside>
    );
}
