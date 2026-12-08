const { Item, Category } = require('../models/models');
const ApiError = require('../error/ApiError');
const { Op } = require('sequelize');
const { mediaProcessor } = require('../middleware/MediaProcessor');
const { ensureUniqueAlias } = require('../utils/seoSlug');

function parseImageOrder(imageOrderRaw) {
    if (imageOrderRaw === undefined || imageOrderRaw === null || imageOrderRaw === '') {
        return null;
    }

    let parsed = imageOrderRaw;
    if (typeof imageOrderRaw === 'string') {
        try {
            parsed = JSON.parse(imageOrderRaw);
        } catch (e) {
            console.error('Error parsing imageOrder JSON:', e);
            return null;
        }
    }

    if (!Array.isArray(parsed)) {
        return null;
    }

    return parsed.filter(entry => entry && (entry.type === 'new' || entry.type === 'existing'));
}

async function filterAndUpdateImages(currentImagesFromDB, imageStringsFromFrontend, newProcessedImages, imageOrderRaw) {
    try {
        // 1. Нормализация входных данных
        const currentImages = Array.isArray(currentImagesFromDB) ? currentImagesFromDB : [];
        let availableNewImages = [...newProcessedImages];
        const finalImages = [];
        const imagesToKeep = [];

        const orderList = imageOrderRaw !== undefined ? parseImageOrder(imageOrderRaw) : null;

        if (Array.isArray(orderList)) {
            for (const entry of orderList) {
                if (entry.type === 'new') {
                    const newImageName = availableNewImages.shift();
                    if (newImageName) {
                        finalImages.push(newImageName);
                    }
                } else if (entry.type === 'existing' && entry.url) {
                    const foundOldImage = currentImages.find(
                        dbImg => dbImg === entry.url || String(entry.url).includes(dbImg)
                    );
                    if (foundOldImage) {
                        finalImages.push(foundOldImage);
                        if (!imagesToKeep.includes(foundOldImage)) {
                            imagesToKeep.push(foundOldImage);
                        }
                    }
                }
            }
        } else {
            let frontendOrderMap = [];
            if (Array.isArray(imageStringsFromFrontend)) {
                frontendOrderMap = imageStringsFromFrontend;
            } else if (imageStringsFromFrontend) {
                frontendOrderMap = [imageStringsFromFrontend];
            }

            // 2. Собираем итоговый массив в том порядке, который прислал фронтенд
            for (const itemString of frontendOrderMap) {
                if (itemString.startsWith('blob:')) {
                    const newImageName = availableNewImages.shift();
                    if (newImageName) {
                        finalImages.push(newImageName);
                    }
                } else {
                    const foundOldImage = currentImages.find(dbImg => itemString.includes(dbImg));

                    if (foundOldImage) {
                        finalImages.push(foundOldImage);
                        if (!imagesToKeep.includes(foundOldImage)) {
                            imagesToKeep.push(foundOldImage);
                        }
                    }
                }
            }
        }

        // Если вдруг остались "бесхозные" новые картинки, добавим их в конец
        if (availableNewImages.length > 0) {
            finalImages.push(...availableNewImages);
        }

        // 3. Определяем, какие файлы нужно удалить (те, что были в БД, но не попали в imagesToKeep)
        const imagesToDelete = currentImages.filter(dbImageName => !imagesToKeep.includes(dbImageName));

        // 4. Удаляем лишние файлы
        if (imagesToDelete.length > 0) {
            console.log('Deleting old images from server:', imagesToDelete);
            await mediaProcessor.deleteOldFiles(imagesToDelete, 'images');
        }

        return finalImages;
    } catch (error) {
        console.error('Error filtering images:', error);
        throw error;
    }
}

class itemController {

    async getAllItems(req, res) {
        const items = await Item.findAll();
        return res.json(items);
    }

    // get by params
    async getItemsByNameSubstring(req, res) {
        const { substring } = req.params;
        try {
            const items = await Item.findAll({
                where: {
                    name: {
                        [Op.iLike]: `%${substring}%`
                    }
                }
            });

            if (!items || items.length === 0) {
                return res.json([]);
            }

            // Находим все категории найденных товаров
            const categoryIds = [...new Set(items.map(it => it.categoryId).filter(Boolean))];
            const categories = categoryIds.length > 0 ? await Category.findAll({
                where: { id: categoryIds }
            }) : [];

            // Находим родительские (главные) категории
            const parentIds = [...new Set(categories.map(c => c.parentId).filter(p => p && p > 0))];
            const mainCategories = parentIds.length > 0 ? await Category.findAll({
                where: { id: parentIds }
            }) : [];

            const categoryMap = {};
            categories.forEach(c => { categoryMap[c.id] = c; });

            const mainCategoryMap = {};
            mainCategories.forEach(m => { mainCategoryMap[m.id] = m; });

            // Формируем обогащенный список товаров
            const enrichedItems = items.map(item => {
                const plainItem = item.get ? item.get({ plain: true }) : { ...item };
                const cat = categoryMap[plainItem.categoryId];
                let mainCat = null;
                if (cat) {
                    if (cat.parentId && cat.parentId > 0) {
                        mainCat = mainCategoryMap[cat.parentId];
                    } else {
                        mainCat = cat;
                    }
                }

                plainItem.categoryAlias = cat?.alias || null;
                plainItem.categoryName = cat?.name || null;
                plainItem.mainCategoryAlias = mainCat?.alias || null;
                plainItem.mainCategoryName = mainCat?.name || null;

                const itemAlias = plainItem.alias || plainItem.id;
                if (mainCat?.alias && cat?.alias) {
                    plainItem.productUrl = `/${mainCat.alias}/${cat.alias}/${itemAlias}`;
                } else if (cat?.alias) {
                    plainItem.productUrl = `/${cat.alias}/${itemAlias}`;
                } else {
                    plainItem.productUrl = `/item/${plainItem.id}`;
                }

                return plainItem;
            });

            return res.json(enrichedItems);
        } catch (error) {
            console.error('Error in getItemsByNameSubstring:', error);
            return res.status(500).json({ message: "Error fetching items", error });
        }
    }
    // async getItemById(req, res) {
    //     const { id } = req.params
    //     const item = await Item.findOne(
    //         { where: { id } }
    //     );
    //     return res.json(item);
    // }
    async getItemById(req, res) {
        const { param } = req.params;
        let curentItem;
        if (!isNaN(param)) {
            curentItem = await Item.findOne({ where: { id: param } });
        } else {
            curentItem = await Item.findOne({ where: { alias: param } });
        }
        if (!curentItem) {
            return res.status(404).json({ message: "Категория не найдена" });
        }
        return res.json(curentItem);
    }
    async getAllItemsByItemGroupId(req, res) {
        const { itemGroupId } = req.params
        const items = await Item.findAll(
            { where: { itemGroupId } }
        );
        return res.json(items);
    }
    async getAllItemsByCategoryId(req, res) {
        const { id } = req.params;
        const items = await Item.findAll({ where: { categoryId: id } });

        if (!items) {
            return res.status(404).json({ message: "Товары не найдены" });
        }
        return res.json(items);
    }
    async getAttributeValuesForCategory(req, res) {
        try {
            const rawCategoryId = req.params.categoryId || req.params.kategoryId || req.params.id;
            const categoryIdNum = parseInt(rawCategoryId, 10);
            if (isNaN(categoryIdNum)) {
                return res.status(400).json({
                    error: 'Некорректный ID категории'
                });
            }

            const items = await Item.findAll({
                where: {
                    categoryId: categoryIdNum,
                    isShowed: true
                },
                attributes: ['id', 'specificationsJSONB']
            });

            const attributesMap = {};

            items.forEach(item => {
                const specs = item.specificationsJSONB;
                if (specs && typeof specs === 'object') {
                    Object.keys(specs).forEach(attributeName => {
                        const value = specs[attributeName];
                        if (value !== null && value !== undefined && value !== '') {
                            if (!attributesMap[attributeName]) {
                                attributesMap[attributeName] = new Set();
                            }
                            attributesMap[attributeName].add(String(value));
                        }
                    });
                }
            });

            // Преобразуем Set в массив и сортируем
            const result = {};
            Object.keys(attributesMap).forEach(attrName => {
                result[attrName] = Array.from(attributesMap[attrName])
                    .sort((a, b) => a.localeCompare(b));
            });

            return res.json({
                success: true,
                categoryId: categoryIdNum,
                attributes: result
            });

        } catch (error) {
            console.error('Error getting attribute values:', error);
            return res.status(500).json({
                error: 'Ошибка при получении значений атрибутов'
            });
        }
    }

    // methods
    async addItem(req, res, next) {
        let processedImages = [];
        let copiedImages = [];
        let processedVideo = null;

        try {
            const { mainKategoryId, kategoryId, categoryId, name, barcode, price, description, specificationsJSONB, alias, seo_title, seo_desc, isExist, isShowed } = req.body;

            processedImages = req.processedImages || [];
            processedVideo = req.processedVideo || null;

            let finalImages = [...processedImages];
            const orderList = req.body.imageOrder !== undefined ? parseImageOrder(req.body.imageOrder) : null;
            if (Array.isArray(orderList)) {
                const availableNewImages = [...processedImages];
                const orderedImages = [];

                for (const entry of orderList) {
                    if (entry.type === 'new') {
                        const newImg = availableNewImages.shift();
                        if (newImg) {
                            orderedImages.push(newImg);
                        }
                    } else if (entry.type === 'existing' && entry.url) {
                        const copied = await mediaProcessor.copyExistingFile(entry.url, 'images');
                        if (copied) {
                            orderedImages.push(copied);
                            copiedImages.push(copied);
                        }
                    }
                }

                if (availableNewImages.length > 0) {
                    orderedImages.push(...availableNewImages);
                }

                finalImages = orderedImages;
            }

            const targetCat = categoryId !== undefined && categoryId !== null && categoryId !== '' ? categoryId : kategoryId;
            const targetCategoryId = targetCat !== undefined && targetCat !== null && targetCat !== '' && targetCat !== 'undefined' && targetCat !== 'null' && !isNaN(parseInt(targetCat, 10))
                ? parseInt(targetCat, 10)
                : null;

            let specifications = specificationsJSONB;
            if (typeof specificationsJSONB === 'string' && specificationsJSONB) {
                try {
                    specifications = JSON.parse(specificationsJSONB);
                } catch (parseError) {
                    console.log('JSON parse error:', parseError);
                    specifications = {};
                }
            }

            const uniqueAlias = await ensureUniqueAlias(Item, alias, name, {
                reservedSuffix: 'item'
            });

            const item = await Item.create({
                categoryId: targetCategoryId,
                images: finalImages,
                price: price,
                name: name,
                barcode: barcode && barcode.trim() ? barcode.trim() : null,
                alias: uniqueAlias,
                seo_title: seo_title && seo_title.trim() ? seo_title.trim() : null,
                seo_desc: seo_desc && seo_desc.trim() ? seo_desc.trim() : null,
                video: processedVideo,
                description: description,
                specificationsJSONB: specifications,
                isExist: isExist !== undefined ? (isExist === 'true' || isExist === true) : true,
                isShowed: isShowed !== undefined ? (isShowed === 'true' || isShowed === true) : true,
                rating: "0",
                reviewNumber: "0"
            });

            return res.json(item);
        } catch (e) {
            // Удаляем загруженные и скопированные файлы при ошибке
            const filesToCleanup = [...new Set([...processedImages, ...copiedImages])];
            if (filesToCleanup.length > 0) {
                try {
                    await mediaProcessor.deleteOldFiles(filesToCleanup, 'images');
                    console.log('Uploaded images deleted due to error:', filesToCleanup);
                } catch (deleteError) {
                    console.error('Error deleting uploaded images after failure:', deleteError);
                }
            }
            if (processedVideo) {
                try {
                    await mediaProcessor.deleteOldFiles(processedVideo, 'video');
                    console.log('Uploaded video deleted due to error:', processedVideo);
                } catch (deleteError) {
                    console.error('Error deleting uploaded video after failure:', deleteError);
                }
            }

            // Отправляем соответствующую ошибку
            if (e.message.includes('не найдена')) {
                return res.status(404).json({ error: e.message });
            } else {
                next(ApiError.badRequest(e.message));
            }
        }
    }
    async deleteItemById(req, res) {
        try {
            const { id } = req.params;
            const item = await Item.findOne({ where: { id } });

            if (!item) {
                return res.status(404).json({ error: 'Категория не найдена' });
            }

            await item.destroy();
            return res.json({ message: 'Категория удалена' });

        } catch (error) {
            console.error('Delete error:', error);
            return res.status(500).json({ error: 'Ошибка сервера' });
        }
    }
    async updateItemById(req, res) {
        let newProcessedImages = [];
        let currentItem = null;

        try {
            const { id } = req.params;
            console.log('=== updateItemById START ===');

            currentItem = await Item.findOne({ where: { id } });
            if (!currentItem) {
                // Если запись не найдена, удаляем мусор
                if (req.processedImages) await mediaProcessor.deleteOldFiles(req.processedImages, 'images');
                if (req.processedVideo) await mediaProcessor.deleteOldFiles(req.processedVideo, 'video');
                return res.status(404).json({ message: 'Запись не найдена' });
            }

            // Создаем объект только с теми полями, которые реально пришли с фронтенда
            const updateData = {};

            // --- ДОБАВЛЕННЫЕ ПОЛЯ КАТЕГОРИЙ ---
            const targetCategoryId = req.body.categoryId !== undefined ? req.body.categoryId : req.body.kategoryId;
            if (targetCategoryId !== undefined && targetCategoryId !== null && targetCategoryId !== '' && targetCategoryId !== 'undefined' && targetCategoryId !== 'null') {
                const parsedCat = parseInt(targetCategoryId, 10);
                if (!isNaN(parsedCat)) {
                    updateData.categoryId = parsedCat;
                }
            }
            // ----------------------------------

            if (req.body.itemGroupId !== undefined) updateData.itemGroupId = req.body.itemGroupId;
            if (req.body.name !== undefined) updateData.name = req.body.name;
            if (req.body.barcode !== undefined) updateData.barcode = req.body.barcode && req.body.barcode.trim() ? req.body.barcode.trim() : null;
            if (req.body.alias !== undefined) {
                updateData.alias = await ensureUniqueAlias(
                    Item,
                    req.body.alias,
                    req.body.name || currentItem.name,
                    { excludeId: currentItem.id, reservedSuffix: 'item' }
                );
            }
            if (req.body.seo_title !== undefined) updateData.seo_title = req.body.seo_title && req.body.seo_title.trim() ? req.body.seo_title.trim() : null;
            if (req.body.seo_desc !== undefined) updateData.seo_desc = req.body.seo_desc && req.body.seo_desc.trim() ? req.body.seo_desc.trim() : null;
            if (req.body.price !== undefined) updateData.price = req.body.price;
            if (req.body.isExist !== undefined) updateData.isExist = req.body.isExist;
            if (req.body.isShowed !== undefined) updateData.isShowed = req.body.isShowed;
            if (req.body.rating !== undefined) updateData.rating = req.body.rating;
            if (req.body.reviewNumber !== undefined) updateData.reviewNumber = req.body.reviewNumber;

            // Безопасная обработка описания (только если оно пришло)
            if (req.body.description !== undefined) {
                updateData.description = String(req.body.description).replace(/<p><br><\/p>/g, '');
            }

            // Безопасная обработка характеристик (только если они пришли)
            if (req.body.specificationsJSONB !== undefined) {
                let specifications = req.body.specificationsJSONB;
                if (typeof specifications === 'string' && specifications) {
                    try {
                        specifications = JSON.parse(specifications);
                    } catch (parseError) {
                        console.log('JSON parse error:', parseError);
                        specifications = {};
                    }
                }
                updateData.specificationsJSONB = specifications;
            }

            // Обработка картинок (ТОЛЬКО если фронтенд прислал imageOrder или imageStrings - значит было полное редактирование формы)
            if (req.body.imageOrder !== undefined || req.body.imageStrings !== undefined) {
                newProcessedImages = req.processedImages || [];
                const oldImages = currentItem.images || [];

                updateData.images = await filterAndUpdateImages(
                    oldImages,
                    req.body.imageStrings,
                    newProcessedImages,
                    req.body.imageOrder
                );
            }

            // Обработка видео (только если загружено новое или явно пришел пустой URL/null для удаления)
            if (req.processedVideo !== undefined) {
                updateData.video = req.processedVideo;
            } else if (req.body.video === 'null' || req.body.video === '') {
                updateData.video = null;
            }

            // Применяем сформированный объект с изменениями в БД
            const [updatedRowsCount, updatedRows] = await Item.update(
                updateData,
                {
                    returning: true,
                    where: { id }
                }
            );

            if (updatedRowsCount > 0) {
                console.log('Item updated successfully');
                res.status(200).json({ message: 'Данные успешно обновлены', updatedRows });
            } else {
                // Если обновление не прошло, удаляем новые файлы
                if (newProcessedImages.length > 0) {
                    await mediaProcessor.deleteOldFiles(newProcessedImages, 'images');
                }
                res.status(400).json({ message: 'Не удалось обновить данные или нет изменений' });
            }
        } catch (error) {
            console.error('Error in updateItemById:', error);
            // Очистка при ошибке
            if (newProcessedImages.length > 0) {
                try {
                    await mediaProcessor.deleteOldFiles(newProcessedImages, 'images');
                } catch (e) { console.error(e); }
            }
            res.status(500).json({ message: 'Ошибка сервера', error: error.message });
        }
    }

    async bulkUpdateItems(req, res) {
        try {
            const { items } = req.body;
            if (!Array.isArray(items) || items.length === 0) {
                return res.status(400).json({ message: "Список товаров пуст" });
            }

            let updatedCount = 0;
            const errors = [];

            for (const itemData of items) {
                const { id, barcode, price, isExist, isShowed } = itemData;

                if (!id) {
                    errors.push({ item: itemData, error: "Не указан обязательный ID товара" });
                    continue;
                }

                const whereClause = { id: Number(id) };

                const updateFields = {};
                if (price !== undefined && price !== null && price !== '') {
                    updateFields.price = String(price);
                }
                if (isExist !== undefined) {
                    updateFields.isExist = isExist === true || isExist === 'true' || isExist === 1 || isExist === '1';
                }
                if (isShowed !== undefined) {
                    updateFields.isShowed = isShowed === true || isShowed === 'true' || isShowed === 1 || isShowed === '1';
                }
                if (barcode !== undefined && id) {
                    updateFields.barcode = barcode ? String(barcode).trim() : null;
                }

                if (Object.keys(updateFields).length > 0) {
                    const [count] = await Item.update(updateFields, { where: whereClause });
                    if (count > 0) {
                        updatedCount += count;
                    }
                }
            }

            return res.json({
                message: `Успешно обновлено ${updatedCount} товаров`,
                updatedCount,
                errors: errors.length > 0 ? errors : undefined
            });
        } catch (error) {
            console.error('Error in bulkUpdateItems:', error);
            return res.status(500).json({ message: "Ошибка сервера при массовом обновлении", error: error.message });
        }
    }
}

module.exports = new itemController();