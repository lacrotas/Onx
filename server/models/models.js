const sequelize = require("../db");
const { DataTypes } = require("sequelize")

// unlinked data
const Slider = sequelize.define('slider', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    label: { type: DataTypes.STRING, },
    description: { type: DataTypes.STRING },
    link: { type: DataTypes.STRING },
    image: { type: DataTypes.STRING },
})
const Qwestion = sequelize.define('qwestion', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    qwestion: { type: DataTypes.STRING },
    description: { type: DataTypes.STRING },
})
// users
const User = sequelize.define('users', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    login: { type: DataTypes.STRING },
    mail: { type: DataTypes.STRING, unique: true },
    password: { type: DataTypes.STRING },
    role: { type: DataTypes.STRING },
});
const Order = sequelize.define('order', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER },
    itemsJsonb: { type: DataTypes.JSONB },
    name: { type: DataTypes.STRING },
    adress: { type: DataTypes.STRING },
    comment: { type: DataTypes.STRING },
    phone: { type: DataTypes.STRING },
    payment: { type: DataTypes.STRING },
    price: { type: DataTypes.FLOAT },
    orderStage: { type: DataTypes.STRING },
})
const Busket = sequelize.define('busket', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER },
    itemsJsonb: { type: DataTypes.JSONB },
})
// Category
const Category = sequelize.define('category', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    parentId: { type: DataTypes.INTEGER },
    alias: { type: DataTypes.STRING },
    seo_title: { type: DataTypes.STRING },
    seo_desc: { type: DataTypes.STRING },
    name: { type: DataTypes.STRING, unique: true },
    image: { type: DataTypes.STRING },
    gridSpace: { type: DataTypes.INTEGER },
    gridItemIndex: { type: DataTypes.INTEGER },
    categoryIndex: { type: DataTypes.INTEGER },
    itemsCount: { type: DataTypes.INTEGER, defaultValue: 0, allowNull: false },
}, {
    tableName: 'category', // Фиксирует имя таблицы в БД
})
// attribute
const Attribute = sequelize.define('attribute', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    categoryId: { type: DataTypes.INTEGER },
    name: { type: DataTypes.STRING },
    buttonType: { type: DataTypes.STRING },
    addition: { type: DataTypes.STRING },
    attributeValues: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        defaultValue: []
    },
    colorMap: {
        type: DataTypes.JSONB,
        defaultValue: {}
    },
    filterIndex: { type: DataTypes.INTEGER },

})
// items
const Item = sequelize.define('item', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    categoryId: { type: DataTypes.INTEGER },
    alias: { type: DataTypes.STRING, unique: true },
    seo_title: { type: DataTypes.STRING },
    seo_desc: { type: DataTypes.STRING },
    itemGroupId: { type: DataTypes.INTEGER, allowNull: true },
    name: { type: DataTypes.STRING },
    barcode: { type: DataTypes.STRING, allowNull: true },
    images: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        defaultValue: []
    },
    video: { type: DataTypes.STRING },
    price: { type: DataTypes.STRING },
    deliveryPrice: { type: DataTypes.JSONB },
    description: { type: DataTypes.TEXT },
    rating: { type: DataTypes.STRING },
    reviewNumber: { type: DataTypes.STRING },
    specificationsJSONB: { type: DataTypes.JSONB },
    isExist: { type: DataTypes.BOOLEAN },
    isShowed: { type: DataTypes.BOOLEAN },
    // Ручной порядок сортировки "по умолчанию": меньше — выше, при равенстве — по названию
    sortOrder: { type: DataTypes.INTEGER, defaultValue: 0, allowNull: false },
    badgeIds: {
        type: DataTypes.ARRAY(DataTypes.INTEGER),
        defaultValue: [],
        allowNull: false
    },
    autoStock: { type: DataTypes.BOOLEAN, defaultValue: true, allowNull: false },
    autoRrc: { type: DataTypes.BOOLEAN, defaultValue: true, allowNull: false },
    wholesalePrice: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
})
const Badge = sequelize.define('badge', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(60), allowNull: false },
    color: { type: DataTypes.STRING(16), allowNull: false, defaultValue: '#e11d48' },
    sortOrder: { type: DataTypes.INTEGER, defaultValue: 0, allowNull: false },
})
const ItemGroup = sequelize.define('itemGroup', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    itemIds: {
        type: DataTypes.ARRAY(DataTypes.INTEGER),
        defaultValue: []
    },
    name: { type: DataTypes.STRING },
    itemInfo: { type: DataTypes.JSONB },
})

// review
const Review = sequelize.define('review', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER, allowNull: true },
    itemId: { type: DataTypes.INTEGER },
    mark: { type: DataTypes.INTEGER },
    userName: { type: DataTypes.STRING },
    images: {
        type: DataTypes.ARRAY(DataTypes.STRING),
        defaultValue: []
    },
    label: { type: DataTypes.STRING },
    description: { type: DataTypes.STRING(1000) },
    isShowed: { type: DataTypes.BOOLEAN },
})

// price lists & automation
const PriceList = sequelize.define('price_list', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING, allowNull: false },
    sourceType: { type: DataTypes.STRING, defaultValue: 'file', allowNull: false },
    googleUrl: { type: DataTypes.TEXT, allowNull: true },
    googleSheetId: { type: DataTypes.STRING, allowNull: true },
    sheetConfigs: { type: DataTypes.JSONB, defaultValue: [], allowNull: false },
    autoStockEnabled: { type: DataTypes.BOOLEAN, defaultValue: true, allowNull: false },
    autoHideWhenOutOfStock: { type: DataTypes.BOOLEAN, defaultValue: false, allowNull: false },
    autoRrcEnabled: { type: DataTypes.BOOLEAN, defaultValue: true, allowNull: false },
    priority: { type: DataTypes.INTEGER, defaultValue: 100, allowNull: false },
    lastImportedAt: { type: DataTypes.DATE, allowNull: true },
    lastFileName: { type: DataTypes.STRING, allowNull: true },
    lastSummary: { type: DataTypes.JSONB, defaultValue: {}, allowNull: false },
}, {
    tableName: 'price_lists',
})

const PriceListItem = sequelize.define('price_list_item', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    priceListId: { type: DataTypes.INTEGER, allowNull: false },
    sheetName: { type: DataTypes.STRING, allowNull: false },
    rawSku: { type: DataTypes.STRING, allowNull: true },
    normalizedSku: { type: DataTypes.STRING, allowNull: true },
    rowKey: { type: DataTypes.STRING, allowNull: false },
    name: { type: DataTypes.TEXT, allowNull: false },
    wholesalePrice: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
    rrcPrice: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
    stockRaw: { type: DataTypes.STRING, allowNull: true },
    inStock: { type: DataTypes.BOOLEAN, defaultValue: false, allowNull: false },
    stockQty: { type: DataTypes.INTEGER, allowNull: true },
    isPresentInLastImport: { type: DataTypes.BOOLEAN, defaultValue: true, allowNull: false },
    isIgnored: { type: DataTypes.BOOLEAN, defaultValue: false, allowNull: false },
    itemId: { type: DataTypes.INTEGER, allowNull: true },
    autoStockOverride: { type: DataTypes.BOOLEAN, allowNull: true },
    autoRrcOverride: { type: DataTypes.BOOLEAN, allowNull: true },
    lastUpdatedAt: { type: DataTypes.DATE, allowNull: true },
}, {
    tableName: 'price_list_items',
    indexes: [
        { unique: true, fields: ['priceListId', 'rowKey'] },
        { fields: ['itemId'] },
        { fields: ['normalizedSku'] },
    ],
})

const PriceImportBatch = sequelize.define('price_import_batch', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    priceListId: { type: DataTypes.INTEGER, allowNull: false },
    status: { type: DataTypes.STRING, defaultValue: 'applied', allowNull: false },
    sourceType: { type: DataTypes.STRING, defaultValue: 'file', allowNull: false },
    fileName: { type: DataTypes.STRING, allowNull: true },
    summary: { type: DataTypes.JSONB, defaultValue: {}, allowNull: false },
    appliedBy: { type: DataTypes.STRING, allowNull: true },
    revertedAt: { type: DataTypes.DATE, allowNull: true },
}, {
    tableName: 'price_import_batches',
})

const PriceChangeLog = sequelize.define('price_change_log', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    batchId: { type: DataTypes.INTEGER, allowNull: false },
    priceListId: { type: DataTypes.INTEGER, allowNull: false },
    priceListItemId: { type: DataTypes.INTEGER, allowNull: true },
    itemId: { type: DataTypes.INTEGER, allowNull: true },
    sku: { type: DataTypes.STRING, allowNull: true },
    productName: { type: DataTypes.TEXT, allowNull: false },
    changeType: { type: DataTypes.STRING, allowNull: false },
    field: { type: DataTypes.STRING, allowNull: false },
    oldValue: { type: DataTypes.TEXT, allowNull: true },
    newValue: { type: DataTypes.TEXT, allowNull: true },
    appliedToSite: { type: DataTypes.BOOLEAN, defaultValue: false, allowNull: false },
    siteSnapshotBefore: { type: DataTypes.JSONB, allowNull: true },
}, {
    tableName: 'price_change_logs',
})

// ==================== СВЯЗИ МЕЖДУ МОДЕЛЯМИ ====================


// 2. Связь между атрибутами и категориями (Kategory <-> Attribute)
Category.hasMany(Attribute, {
    foreignKey: 'categoryId',
    onDelete: 'CASCADE'
});
Attribute.belongsTo(Category, {
    foreignKey: 'categoryId',
    onDelete: 'CASCADE'
});

// 3. Связь между категориями и товарами (MainKategory/Kategory <-> Item)
Category.hasMany(Item, {
    foreignKey: 'categoryId',
    onDelete: 'CASCADE',
    as: 'items'
});
Item.belongsTo(Category, {
    foreignKey: 'categoryId',
    onDelete: 'CASCADE'
});


// 4. Группы товаров (ItemGroup <-> Item)
ItemGroup.hasMany(Item, { foreignKey: 'itemGroupId', as: 'items' });
Item.belongsTo(ItemGroup, { foreignKey: 'itemGroupId', as: 'group' });

// 5. Пользователи, Корзины и Заказы (User <-> Busket / Order)
User.hasOne(Busket, { foreignKey: 'userId', as: 'busket' });
Busket.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(Order, { foreignKey: 'userId', onDelete: 'CASCADE' });
Order.belongsTo(User, { foreignKey: 'userId' });

// 6. Прайс-листы и автоматизация
PriceList.hasMany(PriceListItem, { foreignKey: 'priceListId', onDelete: 'CASCADE', as: 'items' });
PriceListItem.belongsTo(PriceList, { foreignKey: 'priceListId', as: 'priceList' });

Item.hasMany(PriceListItem, { foreignKey: 'itemId', onDelete: 'SET NULL', as: 'supplierLinks' });
PriceListItem.belongsTo(Item, { foreignKey: 'itemId', as: 'item' });

PriceList.hasMany(PriceImportBatch, { foreignKey: 'priceListId', onDelete: 'CASCADE', as: 'batches' });
PriceImportBatch.belongsTo(PriceList, { foreignKey: 'priceListId', as: 'priceList' });

PriceImportBatch.hasMany(PriceChangeLog, { foreignKey: 'batchId', onDelete: 'CASCADE', as: 'logs' });
PriceChangeLog.belongsTo(PriceImportBatch, { foreignKey: 'batchId', as: 'batch' });

PriceList.hasMany(PriceChangeLog, { foreignKey: 'priceListId', onDelete: 'CASCADE', as: 'changeLogs' });
PriceChangeLog.belongsTo(PriceList, { foreignKey: 'priceListId', as: 'priceList' });

Item.hasMany(PriceChangeLog, { foreignKey: 'itemId', onDelete: 'SET NULL', as: 'priceChangeLogs' });
PriceChangeLog.belongsTo(Item, { foreignKey: 'itemId', as: 'item' });

module.exports = {
    Slider,
    Qwestion,
    User,
    Category,
    Attribute,
    ItemGroup,
    Item,
    Badge,
    Review,
    Order,
    Busket,
    PriceList,
    PriceListItem,
    PriceImportBatch,
    PriceChangeLog
}