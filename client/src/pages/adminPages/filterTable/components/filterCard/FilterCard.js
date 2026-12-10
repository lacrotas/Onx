import React, { useState, useEffect } from 'react';
import { FiSettings, FiTrash2, FiX } from 'react-icons/fi';
import './FilterCard.scss';

const FilterCard = ({
    filter,
    saveFilterValues,
    openEditModal,
    handleDelete
}) => {
    const [inputValue, setInputValue] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const originalValues = Array.isArray(filter.attributeValues) ? filter.attributeValues : [];
    const [localValues, setLocalValues] = useState(originalValues);

    useEffect(() => {
        setLocalValues(Array.isArray(filter.attributeValues) ? filter.attributeValues : []);
    }, [filter.attributeValues]);

    const hasChanges = JSON.stringify(originalValues) !== JSON.stringify(localValues);

    const handleAddValue = (e) => {
        if (e.key === 'Enter' && inputValue.trim() !== '') {
            e.preventDefault();
            const newValue = inputValue.trim();
            if (!localValues.includes(newValue)) {
                setLocalValues([...localValues, newValue]);
            }
            setInputValue('');
        }
    };

    const handleRemoveValue = (valueToRemove) => {
        setLocalValues(localValues.filter((val) => val !== valueToRemove));
    };

    const handleApply = async () => {
        setIsSaving(true);
        await saveFilterValues(filter, localValues);
        setIsSaving(false);
    };

    const handleCancel = () => {
        setLocalValues(originalValues);
        setInputValue('');
    };

    const typeMap = {
        check: 'Чекбокс',
        color: 'Цвет',
        select: 'Список',
        number: 'Число'
    };

    return (
        <div className={`filter-card ${hasChanges ? 'modified' : ''}`}>
            <div className="filter-header">
                <div>
                    <div className="filter-name">{filter.name}</div>
                    {filter.addition && (
                        <div className="filter-addition">Ед.: {filter.addition}</div>
                    )}
                </div>
                <span className="filter-type">{typeMap[filter.buttonType] || filter.buttonType}</span>
            </div>

            <div className="values-list">
                {localValues.map((val, index) => (
                    <div key={index} className="value-tag">
                        <span>{val}</span>
                        <button
                            type="button"
                            className="remove"
                            onClick={() => handleRemoveValue(val)}
                            aria-label={`Удалить значение ${val}`}
                        >
                            <FiX />
                        </button>
                    </div>
                ))}

                <input
                    type="text"
                    className="add-value-input"
                    placeholder="+ Добавить (Enter)"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleAddValue}
                />
            </div>

            {hasChanges && (
                <div className="local-actions">
                    <span className="unsaved-badge">Есть изменения</span>
                    <div className="action-btns">
                        <button
                            type="button"
                            className="btn-local-cancel"
                            onClick={handleCancel}
                            disabled={isSaving}
                        >
                            Отменить
                        </button>
                        <button
                            type="button"
                            className="btn-local-apply"
                            onClick={handleApply}
                            disabled={isSaving}
                        >
                            {isSaving ? 'Сохранение...' : 'Сохранить'}
                        </button>
                    </div>
                </div>
            )}

            <div className="card-footer">
                <span className="info-text">
                    {localValues.length} {localValues.length === 1 ? 'значение' : 'значений'}
                </span>
                <div className="action-buttons-group">
                    <button
                        type="button"
                        className="btn-action edit"
                        onClick={() => openEditModal(filter)}
                        title="Настройки фильтра"
                        aria-label={`Настройки фильтра ${filter.name}`}
                    >
                        <FiSettings />
                    </button>
                    <button
                        type="button"
                        className="btn-action delete"
                        onClick={() => handleDelete(filter.id)}
                        title="Удалить фильтр"
                        aria-label={`Удалить фильтр ${filter.name}`}
                    >
                        <FiTrash2 />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default FilterCard;
