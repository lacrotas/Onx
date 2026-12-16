import React, { useEffect, useMemo, useState } from 'react';
import FilterSidebar from '../../../../userPages/itemPageKategory/filterSidebar/FilterSidebar';
import { buildPreviewData } from '../../utils/filterAdminHelpers';
import './FilterPreview.scss';

const FilterPreview = ({
    categoryName,
    filters,
    draftValuesById = {},
    draftColorMapsById = {}
}) => {
    const [previewSelectedFilters, setPreviewSelectedFilters] = useState({});

    useEffect(() => {
        setPreviewSelectedFilters({});
    }, [categoryName]);

    const effectiveFilters = useMemo(() => (
        (filters || []).map((f) => (
            draftColorMapsById[f.id] !== undefined
                ? { ...f, colorMap: draftColorMapsById[f.id] }
                : f
        ))
    ), [filters, draftColorMapsById]);

    const previewData = useMemo(
        () => buildPreviewData(effectiveFilters, { mode: 'draft', draftValuesById }),
        [effectiveFilters, draftValuesById]
    );

    const handlePreviewFilterChange = (filterId, ...args) => {
        const filter = (filters || []).find((f) => f.id === filterId);
        if (!filter) return;

        if (filter.buttonType === 'number') {
            const [field, newValue] = args;
            setPreviewSelectedFilters((prev) => {
                const current = prev[filterId] || { min: '', max: '' };
                return { ...prev, [filterId]: { ...current, [field]: newValue } };
            });
        } else if (filter.buttonType === 'check') {
            const [checked] = args;
            setPreviewSelectedFilters((prev) => ({ ...prev, [filterId]: checked }));
        } else if (filter.buttonType === 'select' || filter.buttonType === 'color') {
            const [value, isChecked] = args;
            setPreviewSelectedFilters((prev) => {
                const currentValues = Array.isArray(prev[filterId]) ? prev[filterId] : [];
                let newValues;
                if (isChecked) {
                    newValues = !currentValues.includes(value)
                        ? [...currentValues, value]
                        : currentValues;
                } else {
                    newValues = currentValues.filter((v) => v !== value);
                }
                return { ...prev, [filterId]: newValues.length > 0 ? newValues : null };
            });
        }
    };

    return (
        <aside className="filter-preview-panel" aria-label="Превью фильтров">
            {!filters || filters.length === 0 ? (
                <div className="preview-empty-state">
                    В этой категории пока нет фильтров. Добавьте первый фильтр слева, чтобы увидеть макет.
                </div>
            ) : (
                <FilterSidebar
                    mobileFilters={false}
                    setMobileFilters={() => {}}
                    filters={effectiveFilters}
                    selectedFilters={previewSelectedFilters}
                    handleFilterChange={handlePreviewFilterChange}
                    setSelectedFilters={setPreviewSelectedFilters}
                    items={previewData.items}
                    filteredCount={previewData.items.length}
                />
            )}
        </aside>
    );
};

export default FilterPreview;
