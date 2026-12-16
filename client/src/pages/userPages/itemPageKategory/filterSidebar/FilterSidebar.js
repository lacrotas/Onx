import React, { useEffect, useMemo, useState } from 'react';
import { FiX } from 'react-icons/fi';
import { resolveColorSwatch } from '../../../../utils/colorSwatch';
import {
    computeNumberRange,
    countActiveFilters,
    formatProductCountLabel,
    formatSentenceCase,
    groupFilterSections,
    snapRangeValue,
    stepRangeValueByDirection
} from '../../../../utils/filterHelpers';
import './FilterSidebar.scss';

const MAX_VISIBLE_OPTIONS = 6;

const compareRu = (a, b) =>
    String(a || '').localeCompare(String(b || ''), 'ru', { sensitivity: 'base' });

const getVisibleOptions = (values, selectedValues, isExpanded) => {
    if (isExpanded || values.length <= MAX_VISIBLE_OPTIONS) {
        return { visibleValues: values, hiddenCount: 0 };
    }

    const visibleSet = new Set(values.slice(0, MAX_VISIBLE_OPTIONS));
    selectedValues.forEach((selected) => {
        if (values.includes(selected)) {
            visibleSet.add(selected);
        }
    });

    const visibleValues = values.filter((v) => visibleSet.has(v));
    const hiddenCount = Math.max(0, values.length - visibleValues.length);
    return { visibleValues, hiddenCount };
};

const FilterSidebar = ({
    mobileFilters,
    setMobileFilters,
    filters,
    selectedFilters,
    handleFilterChange,
    setSelectedFilters,
    items,
    activeFilterCount,
    filteredCount
}) => {
    const [expandedGroups, setExpandedGroups] = useState({});

    useEffect(() => {
        setExpandedGroups({});
    }, [filters]);

    const sections = useMemo(() => groupFilterSections(filters), [filters]);

    const filterDataMap = useMemo(() => {
        const map = new Map();
        if (!Array.isArray(filters) || !Array.isArray(items)) return map;

        filters.forEach((filter) => {
            if (!filter?.name) return;

            if (filter.buttonType === 'select' || filter.buttonType === 'color') {
                const values = new Set();
                items.forEach((item) => {
                    const raw = item?.specificationsJSONB?.[filter.name];
                    if (raw !== undefined && raw !== null) {
                        const str = String(raw).trim();
                        if (str) values.add(str);
                    }
                });
                map.set(filter.id, { values: Array.from(values).sort(compareRu) });
            } else if (filter.buttonType === 'number') {
                map.set(filter.id, computeNumberRange(items, filter.name));
            }
        });

        return map;
    }, [items, filters]);

    const activeCount = useMemo(
        () => (typeof activeFilterCount === 'number'
            ? activeFilterCount
            : countActiveFilters(selectedFilters, filters)),
        [activeFilterCount, selectedFilters, filters]
    );

    const toggleExpand = (filterId) => {
        setExpandedGroups((prev) => ({
            ...prev,
            [filterId]: !prev[filterId]
        }));
    };

    const handleRangeKeyDown = (event, filterId, field, currentVal, oppositeVal, range) => {
        const { min, max, step } = range;
        let next = null;

        if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            next = stepRangeValueByDirection(currentVal, 1, min, max, step);
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            next = stepRangeValueByDirection(currentVal, -1, min, max, step);
        } else if (event.key === 'Home') {
            next = min;
        } else if (event.key === 'End') {
            next = max;
        } else {
            return;
        }

        event.preventDefault();
        if (field === 'min') {
            const clamped = Math.min(next, oppositeVal);
            handleFilterChange(filterId, 'min', clamped <= min ? '' : String(clamped));
        } else {
            const clamped = Math.max(next, oppositeVal);
            handleFilterChange(filterId, 'max', clamped >= max ? '' : String(clamped));
        }
    };

    return (
        <aside className={`sidebar ${mobileFilters ? 'open' : ''}`} aria-label="Фильтры каталога">
            <div className="sidebar-header">
                <div className="sidebar-title-wrap">
                    <span className="sidebar-title">Фильтры</span>
                    {activeCount > 0 && (
                        <span className="sidebar-count-badge" aria-label={`Выбрано фильтров: ${activeCount}`}>
                            {activeCount}
                        </span>
                    )}
                </div>

                <div className="sidebar-header-actions">
                    {activeCount > 0 && (
                        <button
                            type="button"
                            className="btn-reset-text"
                            onClick={() => setSelectedFilters({})}
                        >
                            Сбросить
                        </button>
                    )}
                    <button
                        type="button"
                        className="filters-list_close"
                        onClick={() => setMobileFilters(false)}
                        aria-label="Закрыть фильтры"
                    >
                        <FiX size={20} />
                    </button>
                </div>
            </div>

            <div className="sidebar-body">
                {sections.map((section) => {
                    if (section.type === 'check-group') {
                        return (
                            <section key={section.key} className="filter-section filter-section-toggles">
                                <div className="toggle-list">
                                    {section.filters.map((filter) => {
                                        const isChecked = Boolean(selectedFilters[filter.id]);
                                        return (
                                            <label key={filter.id} className="toggle-row">
                                                <input
                                                    type="checkbox"
                                                    role="switch"
                                                    className="sr-only-input"
                                                    checked={isChecked}
                                                    onChange={(e) => handleFilterChange(filter.id, e.target.checked)}
                                                />
                                                <span className="toggle-label">
                                                    {formatSentenceCase(filter.name)}
                                                </span>
                                                <span className="toggle-switch" aria-hidden="true">
                                                    <span className="toggle-thumb" />
                                                </span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </section>
                        );
                    }

                    const { filter } = section;
                    const data = filterDataMap.get(filter.id);

                    if (filter.buttonType === 'select') {
                        const filterValues = data?.values || [];
                        if (filterValues.length === 0) return null;

                        const selectedValues = Array.isArray(selectedFilters[filter.id])
                            ? selectedFilters[filter.id]
                            : [];
                        const isExpanded = Boolean(expandedGroups[filter.id]);
                        const { visibleValues, hiddenCount } = getVisibleOptions(
                            filterValues,
                            selectedValues,
                            isExpanded
                        );

                        return (
                            <section key={section.key} className="filter-section">
                                <div className="filter-title">{formatSentenceCase(filter.name)}</div>
                                <div className="checkbox-list">
                                    {visibleValues.map((value) => (
                                        <label key={value} className="checkbox-label">
                                            <input
                                                type="checkbox"
                                                className="sr-only-input"
                                                checked={selectedValues.includes(value)}
                                                onChange={(e) => handleFilterChange(filter.id, value, e.target.checked)}
                                            />
                                            <span className="custom-check" aria-hidden="true">
                                                <svg viewBox="0 0 12 10" fill="none">
                                                    <path
                                                        d="M1.5 5.2L4.5 8.2L10.5 1.8"
                                                        stroke="currentColor"
                                                        strokeWidth="1.8"
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                    />
                                                </svg>
                                            </span>
                                            <span className="option-text">{formatSentenceCase(value)}</span>
                                        </label>
                                    ))}
                                </div>
                                {(hiddenCount > 0 || (isExpanded && filterValues.length > MAX_VISIBLE_OPTIONS)) && (
                                    <button
                                        type="button"
                                        className="btn-show-more"
                                        onClick={() => toggleExpand(filter.id)}
                                    >
                                        {isExpanded ? 'Свернуть' : `Показать ещё ${hiddenCount}`}
                                    </button>
                                )}
                            </section>
                        );
                    }

                    if (filter.buttonType === 'color') {
                        const filterValues = data?.values || [];
                        if (filterValues.length === 0) return null;

                        const selectedValues = Array.isArray(selectedFilters[filter.id])
                            ? selectedFilters[filter.id]
                            : [];
                        const isExpanded = Boolean(expandedGroups[filter.id]);
                        const { visibleValues, hiddenCount } = getVisibleOptions(
                            filterValues,
                            selectedValues,
                            isExpanded
                        );

                        return (
                            <section key={section.key} className="filter-section">
                                <div className="filter-title">{formatSentenceCase(filter.name)}</div>
                                <div className="color-swatch-list">
                                    {visibleValues.map((value) => {
                                        const isActive = selectedValues.includes(value);
                                        const swatch = resolveColorSwatch(value, filter.colorMap);
                                        return (
                                            <button
                                                key={value}
                                                type="button"
                                                className={`color-swatch-row ${isActive ? 'active' : ''}`}
                                                onClick={() => handleFilterChange(filter.id, value, !isActive)}
                                                aria-pressed={isActive}
                                            >
                                                <span
                                                    className={`swatch-dot ${swatch?.needsBorder ? 'bordered' : ''} ${!swatch ? 'unknown' : ''}`}
                                                    style={swatch ? { background: swatch.background } : undefined}
                                                    aria-hidden="true"
                                                />
                                                <span className="swatch-label">{formatSentenceCase(value)}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                                {(hiddenCount > 0 || (isExpanded && filterValues.length > MAX_VISIBLE_OPTIONS)) && (
                                    <button
                                        type="button"
                                        className="btn-show-more"
                                        onClick={() => toggleExpand(filter.id)}
                                    >
                                        {isExpanded ? 'Свернуть' : `Показать ещё ${hiddenCount}`}
                                    </button>
                                )}
                            </section>
                        );
                    }

                    if (filter.buttonType === 'number') {
                        if (!data?.hasValues) return null;
                        const { min, max, step } = data;
                        const currentValues = selectedFilters[filter.id] || { min: '', max: '' };
                        const numberTitle = filter.addition ? `${filter.name}, ${filter.addition}` : filter.name;
                        const hasRange = max > min;
                        const span = hasRange ? max - min : 1;

                        const parsedMin = currentValues.min !== '' && currentValues.min !== undefined
                            ? parseFloat(String(currentValues.min).replace(',', '.'))
                            : min;
                        const parsedMax = currentValues.max !== '' && currentValues.max !== undefined
                            ? parseFloat(String(currentValues.max).replace(',', '.'))
                            : max;

                        const safeMax = isNaN(parsedMax) ? max : Math.min(max, Math.max(min, parsedMax));
                        const safeMin = isNaN(parsedMin) ? min : Math.max(min, Math.min(safeMax, parsedMin));

                        const leftPercent = hasRange ? ((safeMin - min) / span) * 100 : 0;
                        const rightPercent = hasRange ? ((safeMax - min) / span) * 100 : 100;
                        const minOnTop = hasRange && safeMin > max - span * 0.1;

                        return (
                            <section key={section.key} className="filter-section">
                                <div className="filter-title">{formatSentenceCase(numberTitle)}</div>
                                <div className="number-range-modern">
                                    <input
                                        type="number"
                                        step="any"
                                        inputMode="decimal"
                                        placeholder={`от ${min}`}
                                        value={currentValues.min}
                                        onChange={(e) => handleFilterChange(filter.id, 'min', e.target.value)}
                                        aria-label={`${filter.name}: от`}
                                    />
                                    <input
                                        type="number"
                                        step="any"
                                        inputMode="decimal"
                                        placeholder={`до ${max}`}
                                        value={currentValues.max}
                                        onChange={(e) => handleFilterChange(filter.id, 'max', e.target.value)}
                                        aria-label={`${filter.name}: до`}
                                    />
                                </div>
                                {hasRange && (
                                    <div className="range-slider-wrapper">
                                        <div className="range-slider-track">
                                            <div
                                                className="range-slider-fill"
                                                style={{
                                                    left: `${leftPercent}%`,
                                                    width: `${Math.max(0, rightPercent - leftPercent)}%`
                                                }}
                                            />
                                        </div>
                                        <input
                                            type="range"
                                            min={min}
                                            max={max}
                                            step="any"
                                            value={safeMin}
                                            onChange={(e) => {
                                                const snapped = snapRangeValue(parseFloat(e.target.value), min, max, step);
                                                const next = Math.min(snapped, safeMax);
                                                handleFilterChange(filter.id, 'min', next <= min ? '' : String(next));
                                            }}
                                            onKeyDown={(e) => handleRangeKeyDown(e, filter.id, 'min', safeMin, safeMax, data)}
                                            className={`range-thumb range-thumb-min ${minOnTop ? 'on-top' : ''}`}
                                            aria-label={`${filter.name}: минимум`}
                                        />
                                        <input
                                            type="range"
                                            min={min}
                                            max={max}
                                            step="any"
                                            value={safeMax}
                                            onChange={(e) => {
                                                const snapped = snapRangeValue(parseFloat(e.target.value), min, max, step);
                                                const next = Math.max(snapped, safeMin);
                                                handleFilterChange(filter.id, 'max', next >= max ? '' : String(next));
                                            }}
                                            onKeyDown={(e) => handleRangeKeyDown(e, filter.id, 'max', safeMax, safeMin, data)}
                                            className="range-thumb range-thumb-max"
                                            aria-label={`${filter.name}: максимум`}
                                        />
                                    </div>
                                )}
                            </section>
                        );
                    }

                    return null;
                })}
            </div>

            <div className="sidebar-mobile-footer">
                <button
                    type="button"
                    className="btn-apply-mobile"
                    onClick={() => setMobileFilters(false)}
                >
                    {formatProductCountLabel(filteredCount)}
                </button>
            </div>
        </aside>
    );
};

export default FilterSidebar;
