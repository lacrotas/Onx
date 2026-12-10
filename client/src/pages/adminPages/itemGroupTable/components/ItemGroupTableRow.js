import React from 'react';
import { FiEdit2, FiTrash2 } from 'react-icons/fi';

const ItemGroupTableRow = ({ group, onEdit, onDelete }) => {
    const itemsInfo = Array.isArray(group.itemInfo) ? group.itemInfo : [];
    const firstItem = itemsInfo[0];

    return (
        <tr className="clickable-row" onClick={() => onEdit(group)}>
            <td>
                <div className="table-img-box" style={{ position: 'relative' }}>
                    {firstItem?.image ? (
                        <>
                            <img
                                src={`${process.env.REACT_APP_API_URL}static/images/${firstItem.image}`}
                                alt={group.name || ''}
                            />
                            {itemsInfo.length > 1 && (
                                <span
                                    style={{
                                        position: 'absolute',
                                        bottom: 2,
                                        right: 2,
                                        background: 'rgba(29, 29, 31, 0.72)',
                                        color: '#ffffff',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        padding: '1px 5px',
                                        borderRadius: '4px',
                                        lineHeight: 1.3
                                    }}
                                >
                                    +{itemsInfo.length - 1}
                                </span>
                            )}
                        </>
                    ) : (
                        <div className="no-img">Нет</div>
                    )}
                </div>
            </td>
            <td>
                <div style={{ fontWeight: 500, color: 'var(--admin-text-main)' }}>
                    {group.name}
                </div>
                {itemsInfo.length > 0 && (
                    <div style={{ color: 'var(--admin-text-muted)', fontSize: '12.5px', marginTop: '2px' }}>
                        {itemsInfo.map((i) => i.name).join(', ')}
                    </div>
                )}
            </td>
            <td className="tabular-cell">{group.itemIds?.length || 0} шт.</td>
            <td className="text-right" onClick={(e) => e.stopPropagation()}>
                <div className="action-buttons-group">
                    <button
                        type="button"
                        className="btn-action edit"
                        onClick={() => onEdit(group)}
                        title="Редактировать"
                        aria-label={`Редактировать ${group.name}`}
                    >
                        <FiEdit2 />
                    </button>
                    <button
                        type="button"
                        className="btn-action delete"
                        onClick={() => onDelete(group.id)}
                        title="Удалить"
                        aria-label={`Удалить ${group.name}`}
                    >
                        <FiTrash2 />
                    </button>
                </div>
            </td>
        </tr>
    );
};

export default ItemGroupTableRow;
