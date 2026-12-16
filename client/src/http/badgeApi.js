import { useState, useEffect, useMemo } from 'react';
import { $host, $authHost } from './index';
import { sortBadgesList, createBadgeMap } from '../utils/badges';

let cachedBadges = null;
let inFlightPromise = null;
const listeners = new Set();

function notifyListeners(nextBadges) {
    listeners.forEach((listener) => {
        try {
            listener(nextBadges);
        } catch (err) {
            console.error('Badge listener error:', err);
        }
    });
}

function setBadgesCache(nextList) {
    cachedBadges = sortBadgesList(Array.isArray(nextList) ? nextList : []);
    notifyListeners(cachedBadges);
    return cachedBadges;
}

function extractErrorMessage(err, fallback) {
    if (err?.response?.status === 401 || err?.response?.status === 403) {
        return 'Сессия администратора истекла или нет прав доступа';
    }
    return err?.response?.data?.message || err?.response?.data?.error || err?.message || fallback;
}

export function getCachedBadges() {
    return cachedBadges;
}

export function invalidateBadgesCache() {
    cachedBadges = null;
    inFlightPromise = null;
}

export async function fetchAllBadges({ force = false } = {}) {
    if (!force && cachedBadges !== null) {
        return cachedBadges;
    }
    if (!force && inFlightPromise) {
        return inFlightPromise;
    }

    inFlightPromise = $host.get('api/badgeRouter/getAll')
        .then(({ data }) => {
            inFlightPromise = null;
            return setBadgesCache(data);
        })
        .catch((err) => {
            inFlightPromise = null;
            console.error('Error fetching badges:', err);
            return cachedBadges || [];
        });

    return inFlightPromise;
}

export async function createBadge({ name, color, sortOrder }) {
    try {
        const { data } = await $authHost.post('api/badgeRouter/add', { name, color, sortOrder });
        const base = Array.isArray(cachedBadges) ? cachedBadges : [];
        setBadgesCache([...base.filter((b) => b.id !== data.id), data]);
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось создать бейдж'));
    }
}

export async function updateBadgeById(id, payload) {
    try {
        const { data } = await $authHost.put(`api/badgeRouter/update/${id}`, payload);
        const base = Array.isArray(cachedBadges) ? cachedBadges : [];
        const exists = base.some((b) => b.id === data.id);
        setBadgesCache(exists ? base.map((b) => (b.id === data.id ? data : b)) : [...base, data]);
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось обновить бейдж'));
    }
}

export async function reorderBadges(orderedIds) {
    try {
        const { data } = await $authHost.put('api/badgeRouter/reorder', { orderedIds });
        return setBadgesCache(data);
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось изменить порядок бейджей'));
    }
}

export async function deleteBadgeById(id) {
    try {
        const { data } = await $authHost.delete(`api/badgeRouter/delete/${id}`);
        const base = Array.isArray(cachedBadges) ? cachedBadges : [];
        setBadgesCache(base.filter((b) => Number(b.id) !== Number(id)));
        return data;
    } catch (err) {
        throw new Error(extractErrorMessage(err, 'Не удалось удалить бейдж'));
    }
}

export function useBadges() {
    const [badges, setBadges] = useState(() => getCachedBadges() || []);

    useEffect(() => {
        let isMounted = true;
        const handleUpdate = (next) => {
            if (isMounted) {
                setBadges(next);
            }
        };

        listeners.add(handleUpdate);

        if (getCachedBadges() === null) {
            fetchAllBadges().then((loaded) => {
                if (isMounted) {
                    setBadges(loaded);
                }
            });
        } else {
            setBadges(getCachedBadges());
        }

        return () => {
            isMounted = false;
            listeners.delete(handleUpdate);
        };
    }, []);

    const badgeMap = useMemo(() => createBadgeMap(badges), [badges]);

    return { badges, badgeMap };
}
