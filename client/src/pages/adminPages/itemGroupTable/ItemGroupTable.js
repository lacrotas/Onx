import React, { useState, useEffect, useCallback } from 'react';
import { fetchAllItemGroup, postItemGroup, updateItemGroup, deleteItemGroup } from '../../../http/itemGroupApi';
import { fetchAllItem, updateItemById } from '../../../http/itemApi';
import { useAdminTable } from '../shared/hooks/useAdminTable';
import AdminPageHeader from '../shared/components/AdminPageHeader';
import { AdminTable } from '../shared/components/AdminTable';
import ItemGroupTableRow from './components/ItemGroupTableRow';
import ItemGroupModal from './components/ItemGroupModal';
import Loader from '../../../components/loader/Loader';
import { useMinimizableModal } from '../shared/context/AdminMinimizedModalsContext';
import { useAdminFeedback } from '../shared/context/AdminFeedbackContext';
import './ItemGroupTable.scss';

const COLUMNS = [
    { label: 'Превью', width: '92px' },
    { label: 'Название группы', sortKey: 'name' },
    { label: 'Товаров', width: '120px' },
    { label: 'Действия', align: 'right', width: '96px' }
];

const ItemGroupTable = () => {
    const { showToast, confirm } = useAdminFeedback();

    const [groups, setGroups] = useState([]);
    const [allItems, setAllItems] = useState([]);

    const [formData, setFormData] = useState({
        name: '',
        itemIds: [],
        selectedItemsData: []
    });

    const {
        searchTerm,
        handleSearch,
        sortConfig,
        requestSort,
        getSortIndicator,
        filteredItems,
        isModalOpen,
        editingItem,
        openAddModal,
        openEditModal,
        closeModal,
        isLoading,
        setIsLoading,
        isSaving,
        setIsSaving
    } = useAdminTable({
        items: groups,
        searchFields: ['name'],
        initialSort: { key: 'name', direction: 'ascending' }
    });

    const loadData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [groupsData, itemsData] = await Promise.all([
                fetchAllItemGroup(),
                fetchAllItem()
            ]);
            setGroups(Array.isArray(groupsData) ? groupsData : []);
            setAllItems(Array.isArray(itemsData) ? itemsData : []);
        } catch (error) {
            console.error('Ошибка загрузки данных:', error);
        } finally {
            setIsLoading(false);
        }
    }, [setIsLoading]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const refreshAllItems = async () => {
        try {
            const itemsData = await fetchAllItem();
            setAllItems(Array.isArray(itemsData) ? itemsData : []);
        } catch (error) {
            console.error('Ошибка обновления списка товаров:', error);
        }
    };

    const groupModalTitle = editingItem
        ? `Редактирование: ${formData.name || editingItem.name || 'Группа'}`
        : (formData.name ? `Новая группа: ${formData.name}` : 'Создать группу');

    const groupModalControl = useMinimizableModal({
        id: 'itemGroup',
        sectionId: 'itemGroup',
        sectionLabel: 'Группы товаров',
        title: groupModalTitle,
        isOpen: isModalOpen,
        onClose: closeModal,
        onRestore: refreshAllItems
    });

    const handleOpenAdd = () => {
        if (!groupModalControl.guardOpen()) return;
        setFormData({ name: '', itemIds: [], selectedItemsData: [] });
        openAddModal();
    };

    const handleOpenEdit = (group) => {
        if (!groupModalControl.guardOpen()) return;
        const selected = allItems.filter((item) => (group.itemIds || []).includes(item.id));
        setFormData({
            name: group.name,
            itemIds: group.itemIds || [],
            selectedItemsData: selected
        });
        openEditModal(group);
    };

    const handleDelete = async (id) => {
        const target = groups.find((g) => g.id === id);
        const ok = await confirm({
            title: 'Удалить группу товаров?',
            message: target?.name ? `Группа «${target.name}» будет удалена.` : 'Удалить выбранную группу?',
            confirmText: 'Удалить',
            cancelText: 'Отмена',
            variant: 'danger'
        });
        if (!ok) return;

        setIsSaving(true);
        try {
            await deleteItemGroup(id);
            await loadData();
            showToast({ message: 'Группа удалена', type: 'success' });
        } catch {
            showToast({ message: 'Ошибка при удалении группы', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (formData.selectedItemsData.length === 0) {
            showToast({ message: 'Выберите хотя бы один товар', type: 'error' });
            return;
        }

        setIsSaving(true);
        try {
            const itemsInfoArray = formData.selectedItemsData.map((item) => ({
                name: item.name,
                status: item.isExist,
                image: item.images?.[0] || ''
            }));

            const payload = {
                name: formData.name,
                itemIds: formData.itemIds,
                itemInfo: itemsInfoArray
            };

            let savedGroup;
            if (editingItem) {
                savedGroup = await updateItemGroup(editingItem.id, payload);
                const itemsToRemove = (editingItem.itemIds || []).filter((id) => !formData.itemIds.includes(id));
                const updatePromises = [
                    ...formData.itemIds.map((itemId) => updateItemById(itemId, { itemGroupId: editingItem.id })),
                    ...itemsToRemove.map((itemId) => updateItemById(itemId, { itemGroupId: null }))
                ];
                await Promise.all(updatePromises);
            } else {
                savedGroup = await postItemGroup(payload);
                const updatePromises = formData.itemIds.map((itemId) => updateItemById(itemId, { itemGroupId: savedGroup.id }));
                await Promise.all(updatePromises);
            }

            closeModal();
            await loadData();
            showToast({
                message: editingItem ? 'Группа обновлена' : 'Группа создана',
                type: 'success'
            });
        } catch (err) {
            console.error(err);
            showToast({ message: 'Ошибка при сохранении группы', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="admin-page-container">
            <AdminPageHeader
                title="Группы товаров"
                count={groups.length}
                searchTerm={searchTerm}
                onSearch={handleSearch}
                searchPlaceholder="Поиск группы..."
                onAdd={handleOpenAdd}
                addButtonText="Добавить группу"
            />

            <AdminTable
                columns={COLUMNS}
                data={filteredItems}
                sortConfig={sortConfig}
                onSort={requestSort}
                getSortIndicator={getSortIndicator}
                isLoading={isLoading}
                emptyMessage="Группы товаров не найдены"
                renderRow={(group) => (
                    <ItemGroupTableRow
                        key={group.id}
                        group={group}
                        onEdit={handleOpenEdit}
                        onDelete={handleDelete}
                    />
                )}
            />

            <ItemGroupModal
                isOpen={isModalOpen}
                isMinimized={groupModalControl.isMinimized}
                onMinimize={groupModalControl.minimize}
                portalTarget={groupModalControl.portalTarget}
                onClose={closeModal}
                formData={formData}
                setFormData={setFormData}
                allItems={allItems}
                onSubmit={handleSubmit}
                editingGroup={editingItem}
            />

            <Loader isVisible={isSaving} text="Синхронизация..." />
        </div>
    );
};

export default ItemGroupTable;
