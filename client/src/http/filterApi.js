import { $authHost, $host } from "./index";
import jwt_decode from "jwt-decode";

function checkId(id) {
    if (!id || isNaN(id)) {
        return true;
    }
    if (id == 'undefined' || id == 'null' || id == 'false') {
        return true;
    }
    const numericId = Number(id);
    if (!Number.isFinite(numericId)) {
        return true;
    }
    if (!Number.isInteger(numericId) || numericId < 0) {
        return true;
    }
    return false
}

function extractErrorMessage(error, fallback) {
    if (error?.response?.status === 413) {
        return 'Ошибка: слишком большой размер загружаемых данных';
    }
    if (error?.response?.status === 401 || error?.response?.status === 403) {
        return 'Нет прав или сессия истекла — выполните вход заново';
    }
    return (
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        fallback
    );
}

export const fetchAllFilters = async () => {
    const { data } = await $host.get('api/attributeRouter/getAll');
    return data;
};

export const fetchAllFiltersWithStats = async () => {
    const { data } = await $host.get('api/attributeRouter/getAll?includeStats=true');
    return data;
};

export const fetchAllFiltersByCategoryId = async (id) => {
    if (!id) {
        return null;
    }
    const { data } = await $host.get('api/attributeRouter/getAllByCategoryId/' + id);
    return data;
};

export const postFilterForKategory = async (item) => {
    const token = localStorage.getItem('token');
    try {
        const { data } = await $host.post('api/attributeRouter/add', item, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
        return data;
    } catch (e) {
        throw new Error(extractErrorMessage(e, 'Произошла ошибка при создании фильтра'));
    }
};

export const updateFilter = async (id, item) => {
    if (checkId(id)) {
        throw new Error('Некорректный ID фильтра');
    }
    const token = localStorage.getItem('token');
    try {
        const { data } = await $host.put('api/attributeRouter/update/' + id, item, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
        return data;
    } catch (e) {
        throw new Error(extractErrorMessage(e, 'Произошла ошибка при сохранении фильтра'));
    }
};

export const reorderFilters = async (categoryId, orderedIds) => {
    const token = localStorage.getItem('token');
    try {
        const { data } = await $host.put(
            'api/attributeRouter/reorder',
            { categoryId: Number(categoryId), orderedIds },
            {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );
        return data;
    } catch (e) {
        throw new Error(extractErrorMessage(e, 'Не удалось сохранить порядок фильтров'));
    }
};

export const deleteFilter = async (id) => {
    if (!id) {
        throw new Error('Не указан ID фильтра');
    }
    try {
        const token = localStorage.getItem('token');
        const { data } = await $host.delete('api/attributeRouter/delete/' + id, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
        return data;
    } catch (e) {
        throw new Error(extractErrorMessage(e, 'Произошла ошибка при удалении фильтра'));
    }
};


export const fetchAllAttributeByKategoryId = async (id) => {
    if (!id) {
        return null;
    } else {
        const { data } = await $host.get('api/attributeRouter/getAllByKategoryId/' + id);
        return data;
    }
}
export const fetchAttributeById = async (id) => {
    if (!id) {
        return null;
    } else {
        const { data } = await $host.get('api/attributeRouter/getAttributeById/' + id);
        return data;
    }
}

export const fetchAllAttributeByPodKategoryId = async (id) => {
    if (!id) {
        return null;
    } else {
        const { data } = await $host.get('api/attributeRouter/getAllByPodKategoryId/' + id);
        return data;
    }
}
export const deleteAttribute = async (id) => {
    if (!id) {
        return null;
    } else {
        try {
            const token = localStorage.getItem('token');
            const { data } = await $host.delete('api/attributeRouter/delete/' + id, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
            )
            return data;
        } catch (e) {
            if (e.response && e.response.status === 413) {
                alert("Ошибка: Слишком большой размер загружаемых файлов!");
            } else if (e.response && e.response.status === 401) {
                alert("Вы не авторизованны");
            } else {
                alert("Произошла ошибка при сохранении.");
            }
            return false;
        }
    }
}