import React, { useEffect, useState } from 'react';
import { FiEdit2, FiTrash2 } from 'react-icons/fi';
import './CategoryTableRow.scss';

const CategoryTableRow = ({
    category,
    getMainCategoryName,
    onInlineIndexCommit,
    openEditModal,
    handleDelete
}) => {
    const savedIndex = category.categoryIndex ?? category.kategoryIndex ?? '';
    const [indexDraft, setIndexDraft] = useState(String(savedIndex));

    useEffect(() => {
        setIndexDraft(String(category.categoryIndex ?? category.kategoryIndex ?? ''));
    }, [category.categoryIndex, category.kategoryIndex]);

    const commitIndex = () => {
        const trimmed = String(indexDraft).trim();
        const savedStr = String(savedIndex).trim();
        if (trimmed === savedStr) return;
        onInlineIndexCommit?.(category, trimmed);
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setIndexDraft(String(savedIndex));
            e.currentTarget.blur();
        }
    };

    return (
        <tr className="clickable-row" onClick={() => openEditModal(category)}>
            <td className="truncate-text" title={category.name}>{category.name}</td>
            <td>
                <div className="table-img-box">
                    {category.image ? (
                        <img
                            src={`${process.env.REACT_APP_API_URL}static/images/${category.image}`}
                            alt={category.name || 'Category'}
                        />
                    ) : (
                        <div className="no-img">Нет</div>
                    )}
                </div>
            </td>
            <td className="parent-cat-cell">{getMainCategoryName(category.parentId)}</td>

            <td onClick={(e) => e.stopPropagation()}>
                <div className="index-input-wrapper">
                    <input
                        type="number"
                        className="quick-index-input"
                        value={indexDraft}
                        onChange={(e) => setIndexDraft(e.target.value)}
                        onBlur={commitIndex}
                        onKeyDown={handleKeyDown}
                        placeholder="0"
                        aria-label={`Индекс ${category.name}`}
                    />
                </div>
            </td>

            <td className="text-right" onClick={(e) => e.stopPropagation()}>
                <div className="action-buttons-group">
                    <button
                        type="button"
                        onClick={() => openEditModal(category)}
                        className="btn-action edit"
                        title="Редактировать"
                        aria-label={`Редактировать ${category.name}`}
                    >
                        <FiEdit2 />
                    </button>
                    <button
                        type="button"
                        onClick={() => handleDelete(category.id)}
                        className="btn-action delete"
                        title="Удалить"
                        aria-label={`Удалить ${category.name}`}
                    >
                        <FiTrash2 />
                    </button>
                </div>
            </td>
        </tr>
    );
};

export default CategoryTableRow;
