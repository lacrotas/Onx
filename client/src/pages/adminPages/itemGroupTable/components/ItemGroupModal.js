import React from 'react';
import ReactDOM from 'react-dom';
import CustomSelectWIthInput from "../../../../customUI/сustomSelectWithInput/CustomSelectWIthInput";
import { ModalWindowControls } from '../../shared/components/ModalWindowControls';
import '../../itemTable/components/itemModal/ItemModal.scss';

const ItemGroupModal = ({
    isOpen,
    isMinimized = false,
    onMinimize,
    portalTarget,
    onClose,
    formData,
    setFormData,
    allItems,
    onSubmit,
    editingGroup
}) => {
    if (!isOpen || isMinimized) return null;

    const handleAddItem = (itemId) => {
        const item = allItems.find(i => i.id === parseInt(itemId));
        if (item && !formData.itemIds.includes(item.id)) {
            setFormData(prev => ({
                ...prev,
                itemIds: [...prev.itemIds, item.id],
                selectedItemsData: [...prev.selectedItemsData, item]
            }));
        }
    };

    const removeSelectedItem = (id) => {
        setFormData(prev => ({
            ...prev,
            itemIds: prev.itemIds.filter(itemId => itemId !== id),
            selectedItemsData: prev.selectedItemsData.filter(item => item.id !== id)
        }));
    };

    const modalContent = (
        <div className="modal-overlay" onClick={onMinimize || onClose}>
            <div className="modal-content-large" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="my_h2">{editingGroup ? 'Редактировать группу' : 'Создать группу'}</h2>
                    <ModalWindowControls onMinimize={onMinimize} onClose={onClose} />
                </div>
                
                <form onSubmit={onSubmit} className="item-form">
                    <div className="form-group full-width">
                        <label className="my_p">Название группы:</label>
                        <input 
                            className="form-input my_p"
                            value={formData.name}
                            onChange={e => setFormData({...formData, name: e.target.value})}
                            required
                        />
                    </div>

                    <div className="form-group full-width">
                        <label className="my_p">Товары в группе:</label>
                        <div className="selected-items-list" style={{ marginBottom: '20px' }}>
                            {formData.selectedItemsData.map(item => (
                                <div key={item.id} className="selected-item-tag">
                                    <img 
                                        src={`${process.env.REACT_APP_API_URL}static/images/${item.images?.[0]}`} 
                                        alt="" 
                                    />
                                    <span className="item-tag-name">{item.name}</span>
                                    <button type="button" className="remove-tag-btn" onClick={() => removeSelectedItem(item.id)}>✕</button>
                                </div>
                            ))}
                        </div>

                        <label className="my_p">Добавить товар в группу:</label>
                        <CustomSelectWIthInput 
                            options={allItems}
                            value="" // Сбрасываем после выбора
                            onChange={(e) => handleAddItem(e.target.value)}
                            placeholder="Начните вводить название товара..."
                        />
                    </div>

                    <div className="modal-actions">
                        <button type="button" className="btn-cancel my_p" onClick={onClose}>Отмена</button>
                        <button type="submit" className="btn-primary my_p">
                            {editingGroup ? 'Сохранить' : 'Создать группу'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );

    return ReactDOM.createPortal(modalContent, portalTarget || document.body);
};

export default ItemGroupModal;