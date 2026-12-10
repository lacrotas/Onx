import React, { useEffect, useState } from 'react';
import { useHistory } from 'react-router-dom';
import CategoryTable from './CategoryTable';
import MainCategoryTable from '../mainCategoryTable/MainCategoryTable';
import { useAdminMinimizedModalsContext } from '../shared/context/AdminMinimizedModalsContext';
import { useAdminShell } from '../shared/context/AdminShellContext';
import './CategoriesSection.scss';

export default function CategoriesSection({ requestedMainTab = false }) {
    const history = useHistory();
    const modalContext = useAdminMinimizedModalsContext();
    const { navIntent, clearNavIntent } = useAdminShell();

    const [subTab, setSubTab] = useState(() => (requestedMainTab ? 'main' : 'sub'));

    useEffect(() => {
        if (requestedMainTab) {
            setSubTab('main');
        }
    }, [requestedMainTab]);

    useEffect(() => {
        if (navIntent?.tab === 'categories' && navIntent.payload?.subTab) {
            setSubTab(navIntent.payload.subTab === 'main' ? 'main' : 'sub');
            clearNavIntent();
        }
    }, [navIntent, clearNavIntent]);

    const handleSwitchSubTab = (nextSubTab) => {
        setSubTab(nextSubTab);
        if (nextSubTab === 'sub' && requestedMainTab) {
            history.replace('/admin/categories');
        }
    };

    const viewSwitcher = (
        <div className="categories-view-segmented" role="tablist" aria-label="Режим категорий">
            <button
                type="button"
                role="tab"
                aria-selected={subTab === 'sub'}
                className={`segmented-item ${subTab === 'sub' ? 'active' : ''}`}
                onClick={() => handleSwitchSubTab('sub')}
            >
                Подкатегории
            </button>
            <button
                type="button"
                role="tab"
                aria-selected={subTab === 'main'}
                className={`segmented-item ${subTab === 'main' ? 'active' : ''}`}
                onClick={() => handleSwitchSubTab('main')}
            >
                Сетка главных
            </button>
        </div>
    );

    const activeSections = modalContext?.activeSectionsWithModals;
    const keepSubMounted = subTab === 'sub' || activeSections?.has('categories');
    const keepMainMounted = subTab === 'main' || activeSections?.has('mainCategories');

    return (
        <div className="admin-categories-unified">
            {keepSubMounted && (
                <div className={subTab === 'sub' ? 'categories-pane' : 'categories-pane is-hidden'}>
                    <CategoryTable viewSwitcher={viewSwitcher} />
                </div>
            )}
            {keepMainMounted && (
                <div className={subTab === 'main' ? 'categories-pane' : 'categories-pane is-hidden'}>
                    <MainCategoryTable viewSwitcher={viewSwitcher} />
                </div>
            )}
        </div>
    );
}
