export const MAX_IMAGE_SIZE_BYTES = 20 * 1024 * 1024;
export const IMAGE_EXTENSIONS_RE = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;

export const naturalCompare = (a, b) =>
    String(a ?? '').localeCompare(String(b ?? ''), undefined, {
        numeric: true,
        sensitivity: 'base'
    });

export function isFileDragEvent(event) {
    const types = Array.from(event?.dataTransfer?.types || []);
    return types.includes('Files');
}

function readAllDirectoryEntries(dirReader) {
    return new Promise((resolve) => {
        const entries = [];
        const readBatch = () => {
            dirReader.readEntries(
                (batch) => {
                    if (!batch || batch.length === 0) {
                        resolve(entries);
                    } else {
                        entries.push(...batch);
                        readBatch();
                    }
                },
                () => resolve(entries)
            );
        };
        readBatch();
    });
}

async function collectEntriesWithPaths(entry, pathSegments = []) {
    if (!entry) return [];
    if (entry.isFile) {
        return new Promise((resolve) => {
            entry.file(
                (file) => resolve([{ file, pathSegments }]),
                () => resolve([])
            );
        });
    }
    if (entry.isDirectory) {
        const nextPath = [...pathSegments, entry.name];
        const subEntries = await readAllDirectoryEntries(entry.createReader());
        const nested = await Promise.all(
            subEntries.map((sub) => collectEntriesWithPaths(sub, nextPath))
        );
        return nested.flat();
    }
    return [];
}

export async function extractFilesFromDataTransfer(dataTransfer) {
    const items = Array.from(dataTransfer?.items || []);
    if (items.length > 0 && items.some((item) => typeof item.webkitGetAsEntry === 'function')) {
        const collectedGroups = await Promise.all(
            items.map((item) => {
                if (item.kind !== 'file') return Promise.resolve([]);
                const entry = item.webkitGetAsEntry();
                if (entry) {
                    return collectEntriesWithPaths(entry, []);
                }
                const fallbackFile = item.getAsFile?.();
                return Promise.resolve(fallbackFile ? [{ file: fallbackFile, pathSegments: [] }] : []);
            })
        );
        return collectedGroups
            .flat()
            .map((item) => item.file)
            .sort((a, b) => naturalCompare(a.name, b.name));
    }

    return Array.from(dataTransfer?.files || []).sort((a, b) => naturalCompare(a.name, b.name));
}

export function filterValidImageFiles(files) {
    const validFiles = [];
    const skippedReasons = [];

    for (const file of files || []) {
        const isImageType = Boolean(file.type && file.type.startsWith('image/'));
        const isImageExt = IMAGE_EXTENSIONS_RE.test(file.name || '');

        if (!isImageType && !isImageExt) {
            skippedReasons.push(`${file.name}: неподдерживаемый формат`);
            continue;
        }
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
            skippedReasons.push(`${file.name}: больше 20 МБ`);
            continue;
        }
        validFiles.push(file);
    }

    return { validFiles, skippedReasons };
}

function buildGroupsFromEntries(entries) {
    const validEntries = [];
    const skippedReasons = [];

    for (const item of entries) {
        const { validFiles, skippedReasons: itemSkipped } = filterValidImageFiles([item.file]);
        if (itemSkipped.length > 0) {
            skippedReasons.push(...itemSkipped);
        }
        if (validFiles.length > 0) {
            validEntries.push({
                file: validFiles[0],
                pathSegments: item.pathSegments || []
            });
        }
    }

    if (validEntries.length === 0) {
        return { groups: [], skippedReasons };
    }

    // Если перетащили одну корневую папку, внутри которой лежат подпапки товаров,
    // снимаем верхний уровень, чтобы названиями товаров стали имена подпапок.
    let normalizedEntries = validEntries;
    const topLevelFolders = new Set(
        validEntries.map((e) => e.pathSegments[0]).filter(Boolean)
    );
    const hasLooseRootFiles = validEntries.some((e) => e.pathSegments.length === 0);
    const allHaveNestedSubfolder = validEntries.every((e) => e.pathSegments.length >= 2);

    if (!hasLooseRootFiles && topLevelFolders.size === 1 && allHaveNestedSubfolder) {
        normalizedEntries = validEntries.map((e) => ({
            file: e.file,
            pathSegments: e.pathSegments.slice(1)
        }));
    }

    const groupMap = new Map();
    for (const entry of normalizedEntries) {
        const folderName = entry.pathSegments.length > 0
            ? entry.pathSegments[entry.pathSegments.length - 1]
            : '';
        const groupKey = entry.pathSegments.length > 0
            ? entry.pathSegments.join('/')
            : '';

        if (!groupMap.has(groupKey)) {
            groupMap.set(groupKey, {
                folderName,
                folderPath: groupKey,
                files: []
            });
        }
        groupMap.get(groupKey).files.push(entry.file);
    }

    const groups = Array.from(groupMap.values())
        .map((group) => ({
            ...group,
            files: group.files.sort((a, b) => naturalCompare(a.name, b.name))
        }))
        .sort((a, b) => naturalCompare(a.folderName || a.folderPath, b.folderName || b.folderPath));

    return { groups, skippedReasons };
}

export async function extractDroppedFolderGroups(dataTransfer) {
    const items = Array.from(dataTransfer?.items || []);
    if (items.length > 0 && items.some((item) => typeof item.webkitGetAsEntry === 'function')) {
        const collectedGroups = await Promise.all(
            items.map((item) => {
                if (item.kind !== 'file') return Promise.resolve([]);
                const entry = item.webkitGetAsEntry();
                if (entry) {
                    return collectEntriesWithPaths(entry, []);
                }
                const fallbackFile = item.getAsFile?.();
                return Promise.resolve(fallbackFile ? [{ file: fallbackFile, pathSegments: [] }] : []);
            })
        );
        return buildGroupsFromEntries(collectedGroups.flat());
    }

    const rawFiles = Array.from(dataTransfer?.files || []);
    return groupFilesByRelativePath(rawFiles);
}

export function groupFilesByRelativePath(fileList) {
    const entries = Array.from(fileList || []).map((file) => {
        const rel = file.webkitRelativePath || '';
        const parts = rel.split('/').filter(Boolean);
        const pathSegments = parts.length > 1 ? parts.slice(0, -1) : [];
        return { file, pathSegments };
    });
    return buildGroupsFromEntries(entries);
}
