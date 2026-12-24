# Автоматизация работы с прайс-листами поставщиков (ONX.BY)

Подробная техническая документация для программиста, который выполняет деплой, проверку и дальнейшую поддержку модуля на реальном сервере.

> Ветка репозитория: `development` (коммит содержит все изменения, перечисленные ниже, и сам этот файл).

---

## 1. Обзор и архитектура

### 1.1 Что реализовано (бизнес-логика)
- **Два источника загрузки прайсов:** локальные файлы (`.xlsx`, `.xls`, `.csv`, лимит до 50 МБ через уже подключённый `express-fileupload`) и импорт по ссылке **Google Sheets / Google Drive**.
- **Сохраняемый профиль поставщика:** активные листы, номер строки заголовков, маппинг колонок (`Артикул`, `Наименование`, `Опт`, `РРЦ / МРЦ`, `Остаток`), приоритет цены и правила автообновления запоминаются в БД.
- **Модель «несколько поставщиков → один товар сайта»:**
  - Если товар закончился у одного поставщика, но есть у другого — на сайте он остаётся в наличии (`isExist = true`).
  - При выборе цены (РРЦ) побеждает поставщик **в наличии**, затем с **меньшим `priority`**, затем с **меньшей РРЦ**.
- **Трёхуровневое управление авторегулированием:**
  1. На уровне **прайс-листа** (`autoStockEnabled`, `autoHideWhenOutOfStock`, `autoRrcEnabled`).
  2. На уровне **позиции прайса** (`autoStockOverride`, `autoRrcOverride`: `null` = наследовать от прайса, `true` = всегда ВКЛ, `false` = всегда ВЫКЛ).
  3. На уровне **товара сайта** (`items."autoStock"`, `items."autoRrc"`).
- **Безопасное применение через предпросмотр (diff):** перед записью в БД пользователь видит KPI и таблицы изменений сайта, прайса и авто-привязки.
- **Сопоставление товаров:** авто-привязка по нормализованному артикулу (`Item.barcode` ↔ `PriceListItem.rawSku`), ручной поиск с подсказками похожих товаров, статус «Игнорировать» (скрывает позицию из несопоставленных и журнала).
- **История и откат:** все изменения прайсов и сайта пишутся в `price_change_logs` с привязкой к батчу `price_import_batches`; любую применённую загрузку можно откатить к снимку `siteSnapshotBefore`.
- **Интеграция в `/admin/products`:** отдельный минималистичный столбец **«Прайс»** слева от «Цены» (опт + точка остатка приоритетного поставщика + поповер с переключателями `Авто-РРЦ` и `Авто-остаток`) и чекбоксы в модалке товара.

### 1.2 Поток данных

```text
[Файл .xlsx/.xls/.csv]   или   [Ссылка Google Sheets / Drive]
                 │
                 ▼
  server/utils/priceListParser.js
   - fetchGoogleSheetsBuffer()   (SSRF-защита, export → Drive download → API v4)
   - inspectWorkbook()           (листы, превью 20×20, автодетекция заголовка и колонок)
   - extractRowsFromWorkbook()   (фильтрация разделителей категорий, нормализация SKU/цен/остатков)
                 │
                 ▼
  server/services/PriceSyncService.js
   - previewImport()             (сухой прогон, БЕЗ записи в БД)
   - applyImport()               (транзакция: upsert позиций, пересчёт Item, создание батча и логов)
   - computeEffectiveSiteState() (приоритет: в наличии → priority → меньшая РРЦ)
   - revertBatch()               (откат price, isExist, isShowed, wholesalePrice по siteSnapshotBefore)
                 │
                 ▼
           PostgreSQL
   (price_lists, price_list_items, price_import_batches, price_change_logs, items)
                 │
                 ▼
     Админка ONX (React)
   - /admin/prices         (карточки поставщиков, 3-шаговый мастер, сопоставление)
   - /admin/priceHistory   (лента загрузок с откатом, 5-колоночный журнал с фильтрами)
   - /admin/products       (столбец «Прайс» + поповер с тумблерами, чекбоксы в ItemModal)
```

---

## 2. Изменения в базе данных (PostgreSQL / Sequelize)

При обычном перезапуске сервера `sequelize.sync()` создаст 4 новые таблицы, а блок `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` в `server/index.js` безопасно добавит 3 колонки в существующую таблицу `items`.

### 2.1 Новые колонки в таблице `items`

| Колонка | Тип | Default | Назначение |
|---------|-----|---------|------------|
| `autoStock` | `BOOLEAN NOT NULL` | `true` | Разрешить автообновление `isExist` (и `isShowed`, если включено на прайсе) |
| `autoRrc` | `BOOLEAN NOT NULL` | `true` | Разрешить автообновление `price` из РРЦ/МРЦ прайс-листов |
| `wholesalePrice` | `NUMERIC(12, 2)` | `NULL` | Справочная закупочная цена (опт) приоритетного поставщика |

### 2.2 Новые таблицы

#### `price_lists` — профили поставщиков
| Поле | Тип | Назначение |
|------|-----|------------|
| `id` | `INTEGER PK` | Идентификатор прайс-листа |
| `name` | `VARCHAR NOT NULL` | Название поставщика (напр., `ALPIN`, `OPTUS.BY`) |
| `sourceType` | `VARCHAR NOT NULL` | `'file'` или `'google_sheets'` |
| `googleUrl` | `TEXT NULL` | Сохранённая ссылка Google Sheets / Drive |
| `googleSheetId` | `VARCHAR NULL` | Извлечённый ID таблицы |
| `sheetConfigs` | `JSONB NOT NULL` | Массив `{ sheetName, enabled, headerRow, columns: { sku, name, wholesale, rrc, stock } }` |
| `autoStockEnabled` | `BOOLEAN NOT NULL` | Глобальный флаг авто-остатка для прайса (default `true`) |
| `autoHideWhenOutOfStock` | `BOOLEAN NOT NULL` | Скрывать `isShowed = false` при остатке 0 (default `false`, ради SEO) |
| `autoRrcEnabled` | `BOOLEAN NOT NULL` | Глобальный флаг авто-РРЦ для прайса (default `true`) |
| `priority` | `INTEGER NOT NULL` | Приоритет цены: меньше число — выше приоритет (default `100`) |
| `lastImportedAt` | `TIMESTAMPTZ NULL` | Дата последнего применённого импорта |
| `lastFileName` | `VARCHAR NULL` | Имя последнего файла / источника |
| `lastSummary` | `JSONB NOT NULL` | Сводка последнего импорта |

#### `price_list_items` — позиции из прайсов поставщиков
| Поле | Тип | Назначение |
|------|-----|------------|
| `id` | `INTEGER PK` | Идентификатор позиции |
| `priceListId` | `INTEGER NOT NULL FK` | Ссылка на `price_lists(id)` (`ON DELETE CASCADE`) |
| `sheetName` | `VARCHAR NOT NULL` | Имя листа в файле |
| `rawSku` / `normalizedSku` | `VARCHAR NULL` | Исходный и нормализованный (trim + collapse spaces + UPPER) артикул |
| `rowKey` | `VARCHAR NOT NULL` | Уникальный ключ строки в рамках прайса (`normalizedSku` или `sheetName::name`) |
| `name` | `TEXT NOT NULL` | Наименование из прайса |
| `wholesalePrice` / `rrcPrice` | `NUMERIC(12, 2) NULL` | Цены опт и РРЦ/МРЦ |
| `stockRaw` | `VARCHAR NULL` | Сырая строка остатка (напр., `">10"`, `"+"`, `"-"`, `"3"`) |
| `inStock` / `stockQty` | `BOOLEAN` / `INTEGER NULL` | Разобранный флаг наличия и числовое количество |
| `isPresentInLastImport` | `BOOLEAN NOT NULL` | `false`, если позиция исчезла из последнего файла |
| `isIgnored` | `BOOLEAN NOT NULL` | Статус «Игнорировать» (не участвует в расчётах и журнале) |
| `itemId` | `INTEGER NULL FK` | Ссылка на `items(id)` (`ON DELETE SET NULL`) |
| `autoStockOverride` / `autoRrcOverride` | `BOOLEAN NULL` | Переопределение правил для позиции (`null` = по прайсу) |
| `lastUpdatedAt` | `TIMESTAMPTZ NULL` | Когда обновлялась последним импортом |

Индексы: `UNIQUE ("priceListId", "rowKey")`, `INDEX ("itemId")`, `INDEX ("normalizedSku")`.

#### `price_import_batches` — загрузки (батчи)
| Поле | Тип | Назначение |
|------|-----|------------|
| `id` | `INTEGER PK` | Номер загрузки (`#ID`) |
| `priceListId` | `INTEGER NOT NULL FK` | Ссылка на `price_lists(id)` (`ON DELETE CASCADE`) |
| `status` | `VARCHAR NOT NULL` | `'applied'` или `'reverted'` |
| `sourceType` / `fileName` | `VARCHAR` | Источник и имя файла |
| `summary` | `JSONB NOT NULL` | KPI-сводка (`totalRows`, `rrcUp`, `rrcDown`, `stockIn`, `stockOut`, `siteItemsTouched` и др.) |
| `appliedBy` | `VARCHAR NULL` | Email/логин администратора |
| `revertedAt` | `TIMESTAMPTZ NULL` | Дата отката (если откачен) |

#### `price_change_logs` — детальный журнал изменений
| Поле | Тип | Назначение |
|------|-----|------------|
| `id` | `INTEGER PK` | Идентификатор записи |
| `batchId` | `INTEGER NOT NULL FK` | Ссылка на `price_import_batches(id)` (`ON DELETE CASCADE`) |
| `priceListId` | `INTEGER NOT NULL FK` | Ссылка на `price_lists(id)` (`ON DELETE CASCADE`) |
| `priceListItemId` | `INTEGER NULL` | ID позиции прайса (для изменений внутри прайса) |
| `itemId` | `INTEGER NULL FK` | Ссылка на `items(id)` (`ON DELETE SET NULL`) |
| `sku` / `productName` | `VARCHAR` / `TEXT` | Артикул и название (снапшот на момент изменения) |
| `changeType` | `VARCHAR NOT NULL` | `rrc_up`, `rrc_down`, `wholesale_up`, `wholesale_down`, `stock_in`, `stock_out`, `item_added`, `item_removed`, `site_price_updated`, `site_stock_updated`, `site_visibility_updated` |
| `field` | `VARCHAR NOT NULL` | Имя изменённого поля |
| `oldValue` / `newValue` | `TEXT NULL` | Значения «было» и «стало» |
| `appliedToSite` | `BOOLEAN NOT NULL` | `true`, если запись отражает фактическое изменение таблицы `items` |
| `siteSnapshotBefore` | `JSONB NULL` | Снимок `{ price, isExist, isShowed, wholesalePrice }` до изменения — используется при откате |

### 2.3 SQL для ручной проверки / миграции (если `sync()` на проде отключён)
```sql
ALTER TABLE items ADD COLUMN IF NOT EXISTS "autoStock" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE items ADD COLUMN IF NOT EXISTS "autoRrc" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE items ADD COLUMN IF NOT EXISTS "wholesalePrice" NUMERIC(12, 2);
-- Новые таблицы price_lists, price_list_items, price_import_batches, price_change_logs
-- создаются стандартно через sequelize.sync() по моделям в server/models/models.js.
```

---

## 3. Подробный разбор бэкенда (по файлам)

### `server/package.json` / `server/package-lock.json`
- Добавлена единственная новая зависимость: **`xlsx`** (SheetJS) для чтения `.xlsx`, `.xls`, `.csv` и сборки workbook в памяти при импорте через Google Sheets API v4.

### `server/models/models.js`
- Добавлены поля `autoStock`, `autoRrc`, `wholesalePrice` в модель `Item`.
- Определены модели `PriceList`, `PriceListItem`, `PriceImportBatch`, `PriceChangeLog`.
- Настроены связи `hasMany` / `belongsTo` с `onDelete: 'CASCADE'` для внутренних сущностей прайса и `onDelete: 'SET NULL'` для ссылок на `Item` (удаление прайса никогда не удаляет товары сайта).

### `server/index.js`
- В `start()` после `sequelize.sync()` добавлены 3 идемпотентных `ALTER TABLE items ADD COLUMN IF NOT EXISTS` в отдельных `try/catch` по аналогии с `barcode`, `sortOrder`, `badgeIds`.

### `server/utils/priceListParser.js`
Чистые функции без зависимости от БД:
- `normalizeSku(raw)` — приводит к строке, `trim()`, схлопывает повторные пробелы, переводит в верхний регистр. Решает проблему ALPIN (артикулы с ведущими пробелами вроде `"  MT-120"`).
- `parsePrice(raw)` — вычищает неразрывные пробелы и валюту (`BYN`, `руб.`, `р.`, `₽`, `$`, `€`, `USD`, `EUR`, `RUB`), корректно обрабатывает десятичную запятую и разделитель тысяч, округляет до 2 знаков. Возвращает `null` для `<= 0` или нечисловых значений.
- `parseStock(raw)` — понимает:
  - числа (`0` → `inStock: false`, `> 0` → `inStock: true, stockQty: floor(n)`),
  - токены отсутствия (`-`, `–`, `—`, `нет`, `нет в наличии`, `под заказ`, `ожидается`, `0`, `н/д`),
  - токены наличия (`+`, `есть`, `в наличии`, `да`, `много`, `мало`),
  - текстовые числа (`">10"`, `"10+"`, `">=5"`, `"более 10"`, `"5 шт"`).
- `detectHeaderAndColumns(rows)` — сканирует первые 10 строк листа и ищет строку заголовков по словарям `HEADER_PATTERNS`. Включает спец-эвристику для ALPIN: если колонка сразу после `артикул` имеет пустой заголовок, но в ней строки с буквами длиной ≥ 6 — автоматически распознаёт её как `name`.
- `inspectWorkbook(buffer)` — возвращает метаданные по каждому листу (`sheetName`, `totalRows`, `columnsMeta` с буквами `A..T`, `previewRows` до 20×20, `suggestedHeaderRow`, `suggestedColumns`, `suggestedEnabled`). Инфо-листы (`О нас`, `Условия`, `Контакты` и т.п.) автоматически получают `suggestedEnabled: false`.
- `extractRowsFromWorkbook(buffer, sheetConfigs)` — проходит по включённым листам начиная с `headerRow`, отфильтровывает пустые строки и строки-разделители категорий (критерий: нет SKU **и** нет РРЦ **и** нет опта), формирует `rowKey` (при дубле внутри одного файла берёт последнюю запись).
- `parseGoogleSheetsUrl(url)` — валидирует **только** домены `docs.google.com` и `drive.google.com` (защита от SSRF), извлекает `spreadsheetId` и `gid`.
- `fetchGoogleSheetsBuffer(url)` — 3-ступенчатая загрузка с таймаутами (`AbortController`):
  1. `https://docs.google.com/spreadsheets/d/<id>/export?format=xlsx` (нативные Google-таблицы до 10 МБ).
  2. `https://drive.google.com/uc?export=download&id=<id>` (загруженные `.xlsx` на Drive, как `Прайс ALPIN.xlsx`).
  3. Если ответ вернул `exportSizeLimitExceeded` (>10 МБ, как `Прайс_ БизнесПрайд` ~21 МБ) и задана переменная `GOOGLE_SHEETS_API_KEY` — запрашивает метаданные и значения листов через Google Sheets API v4 и собирает `.xlsx` в памяти через `XLSX.utils.book_new()`.
  - Если ни один способ не сработал — бросает понятную ошибку на русском языке.

### `server/utils/priceListParser.test.js`
Unit-тесты для `normalizeSku`, `parsePrice`, `parseStock`, `parseGoogleSheetsUrl`, `formatSitePrice`, `computeEffectiveSiteState`. При наличии файлов `alpin.xlsx` / `optus.xlsx` также проверяет автодетекцию и парсинг реальных прайсов. Запуск:
```bash
cd server
node utils/priceListParser.test.js
```

### `server/services/PriceSyncService.js`
- `formatSitePrice(num)` — переводит число в строку, т.к. **`Item.price` в БД имеет тип `STRING`** (`199` → `"199"`, `43.2` → `"43.2"`).
- `computeEffectiveSiteState(item, allLinksForItem)`:
  - Игнорирует связи с `isIgnored = true`.
  - **Наличие:** если `item.autoStock !== false` и есть активные связи по остатку (`autoStockOverride === true` или `autoStockOverride === null && priceList.autoStockEnabled`), то `nextIsExist = stockLinks.some(l => l.isPresentInLastImport && l.inStock)`. Если `autoHideWhenOutOfStock = true` на всех активных связях и `nextIsExist = false` — ставит `isShowed = false`.
  - **РРЦ:** фильтрует активные связи с `isPresentInLastImport && rrcPrice > 0`, сортирует: **(1)** в наличии, **(2)** меньший `priceList.priority`, **(3)** меньшая `rrcPrice`. Если `item.autoRrc !== false` и цена отличается ≥ 0.01 — обновляет `price`.
  - **Опт:** берёт `wholesalePrice` победителя, иначе минимальную `wholesalePrice` среди позиций в наличии.
- `previewImport(...)` — строит полный дифф без записи в БД. Возвращает `summary`, до 500 `priceChanges`, до 500 `siteUpdates`, до 200 `autoMatches` (плюс точные `total*` счётчики).
- `applyImport(...)` — выполняет всё в **единой транзакции Sequelize**: upsert `price_list_items`, создание `price_import_batches`, обновление `items`, массовая вставка `price_change_logs` чанками по `500` строк (`bulkCreate`), обновление `lastImportedAt / lastFileName / lastSummary` у `PriceList`.
- `recalculateSiteItem(itemId)` / `recalculateAllLinkedItemsForPriceList(priceListId)` — мгновенный пересчёт при ручном изменении привязки или переключателей.
- `revertBatch(batchId)` — в транзакции находит все `price_change_logs` с `appliedToSite = true`, восстанавливает `price`, `isExist`, `isShowed`, `wholesalePrice` из `siteSnapshotBefore` (берёт самый ранний снимок на товар внутри батча) и помечает батч `status = 'reverted'`.

### `server/controllers/priceListController.js` и `server/routes/priceListRouter.js`
Подключены в `server/routes/index.js` по пути `/api/priceListRouter`. **Все 17 эндпоинтов защищены `authenticateToken` + `requireAdmin`.**

| Метод | Путь | Назначение |
|-------|------|------------|
| `GET` | `/api/priceListRouter/getAll` | Список поставщиков со статистикой (`total`, `matched`, `unmatched`, `ignored`, `inStock`, `missing`) |
| `POST` | `/api/priceListRouter/create` | Создать профиль прайс-листа |
| `PUT` | `/api/priceListRouter/update/:id` | Обновить настройки; при `recalculate: true` сразу пересчитывает привязанные товары |
| `DELETE` | `/api/priceListRouter/delete/:id` | Удалить прайс-лист, его позиции и логи (товары сайта сохраняются) |
| `POST` | `/api/priceListRouter/inspect` | Разобрать файл или ссылку Google Sheets (список листов, превью 20×20, автодетекция) |
| `POST` | `/api/priceListRouter/:id/preview` | Предпросмотр диффа без изменения БД |
| `POST` | `/api/priceListRouter/:id/apply` | Сохранение маппинга и транзакционное применение прайса |
| `GET` | `/api/priceListRouter/:id/items` | Позиции прайса с фильтрами (`status`, `sheet`, `search`, `page`, `limit`) |
| `POST` | `/api/priceListRouter/:id/auto-match` | Авто-сопоставление несопоставленных позиций по артикулу |
| `PUT` | `/api/priceListRouter/items/:rowId/link` | Привязать/отвязать позицию к товару сайта с пересчётом |
| `PUT` | `/api/priceListRouter/items/:rowId/ignore` | Включить/выключить игнорирование позиции |
| `PUT` | `/api/priceListRouter/items/:rowId/overrides` | Задать `autoStockOverride` / `autoRrcOverride` (`null \| true \| false`) |
| `GET` | `/api/priceListRouter/site-items/search` | Поиск и подсказки похожих товаров сайта по `q` или `priceListItemId` |
| `PUT` | `/api/priceListRouter/site-items/:itemId/auto-settings` | Переключить `autoStock` / `autoRrc` у товара сайта с пересчётом |
| `GET` | `/api/priceListRouter/history/batches` | Список загрузок (батчей) |
| `GET` | `/api/priceListRouter/history/logs` | Журнал изменений (фильтры: `priceListId`, `batchId`, `changeType`, `onlySite`, `dateFrom`, `dateTo`, `search`, пагинация) |
| `POST` | `/api/priceListRouter/history/batches/:batchId/revert` | Откатить изменения сайта по загрузке |

### `server/controllers/itemController.js`
- `getAllItems`: одним запросом подгружает неигнорируемые привязанные `PriceListItem` (с `PriceList.priority`), выбирает приоритетную позицию для каждого `itemId` (в наличии → присутствует в последнем импорте → меньший `priority` → меньшая РРЦ → меньший опт) и добавляет поле `priceSummary`:
  ```json
  {
    "linked": true,
    "wholesalePrice": 156,
    "stockRaw": ">10",
    "inStock": true,
    "isPresent": true
  }
  ```
  Для непривязанных товаров `priceSummary: null`. Запрос обёрнут в `try/catch`, чтобы `/admin/products` не падал даже если таблицы прайсов ещё не созданы.
- `updateItemById`: добавлена обработка булевых полей `autoStock` и `autoRrc`.

---

## 4. Подробный разбор фронтенда (по файлам)

### `client/src/http/priceListApi.js`
Обёртка над `$authHost` для всех 17 эндпоинтов `/api/priceListRouter`. Для `inspect`/`preview`/`apply` формирует `FormData` с увеличенными таймаутами (`60с` / `90с` / `120с`) для больших файлов вроде 21 МБ `.xlsx`.

### `client/src/pages/adminPages/shared/components/AdminSidebar.js` и `MainAdminPage.js`
- В группу **«Каталог»** добавлены пункты:
  - **Прайс-листы** → `/admin/prices` (подключён в `KEEP_ALIVE_SECTIONS`).
  - **История прайсов** → `/admin/priceHistory` (также поддерживается алиас `/admin/price-history`).

### `client/src/pages/adminPages/priceLists/PriceListManager.js` (+ `.scss`)
- Шапка с кнопками «Добавить прайс» и «Обновить».
- Сетка спокойных карточек поставщиков: название, тип источника, меню `⋯` (`Настройки`, `Авто-остаток: Вкл/Выкл`, `Авто-РРЦ: Вкл/Выкл`, `Удалить`), строка статистики (`всего · связано · без пары · В наличии`), дата последнего импорта и кнопка **«Обновить прайс»**.
- При выборе карточки ниже рендерится `PriceMatchingPanel` для этого поставщика.

### `client/src/pages/adminPages/priceLists/PriceUploadWizardModal.js` (+ `.scss`)
Трёхшаговый мастер (также работает в режиме `mode="settings"` для редактирования правил без повторной загрузки файла):
- **Шаг 1 (680px):** название, сегментный переключатель `Файл` | `Google Sheets`, drag-and-drop зона или поле URL, сворачиваемый аккордеон **«Настройки автоматизации»** (`Авто-остаток`, `Авто-РРЦ`, `Скрывать при 0`, `Приоритет цены`).
- **Шаг 2 (1060px):** верхняя полоса чипов листов с чекбоксами, поле «Строка заголовков», сводка назначенных ролей и **интерактивная таблица предпросмотра первых 15 строк** с выбором роли (`Артикул / Штрихкод`, `Наименование`, `Опт`, `РРЦ / МРЦ`, `Остаток`) прямо в заголовке каждого столбца Excel (`A`, `B`, `C`…).
- **Шаг 3 (920px):** полоса метрик (Позиций | Обновится на сайте | РРЦ ↑/↓ | Остатки +/− | Авто-привязка), 3 вкладки (`Сайт`, `Прайс`, `Привязка`), чекбокс «Авто-привязка по артикулу» и кнопка **«Применить к сайту»**.

### `client/src/pages/adminPages/priceLists/PriceMatchingPanel.js`
- Вкладки фильтрации (`Все`, `Без пары`, `Связаны`, `В наличии`, `Нет`, `Исчезли`, `Игнор`), фильтр по листу, поиск с debounce 280мс, кнопка «Авто-сопоставить».
- Таблица с 2-строчной ячейкой позиции (`Наименование` / `артикул · лист`), точкой остатка, встроенным поповером поиска/привязки товаров сайта (при открытии сразу подгружает похожие товары), тихими переключателями переопределений (`РРЦ`, `Ост`: `авто → ВКЛ → ВЫКЛ`) и кнопкой игнорирования.

### `client/src/pages/adminPages/priceHistory/PriceHistoryPage.js` (+ `.scss`)
- Вверху — компактная горизонтальная лента последних загрузок (клик фильтрует журнал по загрузке и открывает контекстную панель со сводкой и кнопкой **«Откатить изменения сайта»**).
- Основной экран — 5-колоночный журнал (`Время` в 2 строки, `Товар` в 2 строки, `Событие`, `Изменение`, `Загрузка`) с фильтрами по поставщику, типу события, диапазону дат, чекбоксу `Только сайт` и поиску.

### Интеграция в `/admin/products`
- **`ItemTable.js`:** добавлен столбец `{ label: 'Прайс', width: '164px' }` **слева от «Цены»**, подключён обработчик `handleInlineAutoSettingToggle` (оптимистичное обновление с сохранением `priceSummary` и откатом при ошибке), в `serializeFormSnapshot` и `FormData` добавлены `autoStock` и `autoRrc`.
- **`ItemTableRow.js` (+ `.scss`):** в столбце «Прайс» для непривязанных товаров выводится `—`, для привязанных — 2 строки: опт (`156 BYN`) + цветная точка остатка (`● >10` / `● Нет`) и тихая кнопка (`Авто: РРЦ, Ост`), открывающая плавающий поповер с тумблерами `Авто-РРЦ` и `Авто-остаток`. **Важно:** поповер рендерится через `ReactDOM.createPortal(..., document.body)` с расчётом `getBoundingClientRect()` и авто-разворотом вверх, т.к. `.admin-table-container` имеет `overflow: hidden`.
- **`ItemModal.js`:** добавлены чекбоксы `Авто-РРЦ из прайсов` и `Авто-остаток из прайсов` + справочная подпись `Опт`.

---

## 5. Особенности реальных прайс-листов (проверено автотестом)

- **`Прайс ALPIN.xlsx`** (1 лист `Лист1`): артикулы содержат ведущие пробелы (`"  MT-120"`), у колонки наименования пустой заголовок, остаток бывает `">10"` и `0`, присутствуют строки-разделители категорий (`"тренажеры ALPIN"`). Парсер автоматически распознаёт 240 позиций и пропускает 12 разделителей.
- **`Прайс_OPTUS.BY`** (4 листа: `О нас`, `Условия работы`, `Общий прайс`, `Кресла`): лист `О нас` автоматически выключается, на `Общий прайс` остаток бывает `"+"`, `"-"`, число. Автоматически извлекается 308 позиций.
- **`Прайс_ БизнесПрайд`** (~21 МБ): Google Drive отклоняет прямой экспорт таблиц >10 МБ с ошибкой `exportSizeLimitExceeded`. Варианты работы:
  1. Загружать скачанным файлом `.xlsx` (лимит `express-fileupload` — 50 МБ, уже настроен в `server/index.js`).
  2. Либо добавить переменную `GOOGLE_SHEETS_API_KEY` в `server/.env` (см. ниже).

---

## 6. Деплой на продакшн и `.env`

### 6.1 Переменные окружения (`server/.env`)
- **Обязательных новых переменных нет.**
- **Опционально** (для импорта Google-таблиц >10 МБ по ссылке, напр. «БизнесПрайд»):
  ```env
  GOOGLE_SHEETS_API_KEY=<ключ_Google_Cloud_с_включённым_Google_Sheets_API>
  ```
  Для таблиц до 10 МБ (OPTUS.BY, ALPIN) достаточно открытого доступа «Все, у кого есть ссылка».

### 6.2 Пошаговые команды выкладки
```bash
git fetch origin development
git checkout development
git pull origin development

# 1. Бэкенд: установить новую зависимость xlsx
cd server
npm install

# (Опционально) проверить парсер
node utils/priceListParser.test.js

# 2. Перезапустить бэкенд (pm2 / docker / systemd)
# При старте автоматически создадутся 4 таблицы и 3 колонки в items

# 3. Фронтенд: пересобрать бандл (или пересобрать Docker-образ client)
cd ../client
npm run build
```

### 6.3 Чеклист проверки после деплоя
1. В логах бэкенда нет ошибок `sequelize.sync()` и `ALTER TABLE items`.
2. Открывается `/admin/prices`: создать поставщика `ALPIN` (файлом или ссылкой) и `OPTUS.BY`, проверить выбор листов и колонок, шаг предпросмотра и применение.
3. Проверить сопоставление товаров (авто по артикулу, ручная привязка, статус «Игнор»).
4. Открыть `/admin/products`: у привязанных товаров слева от цены появился столбец **«Прайс»** с оптом, точкой остатка и работающим поповером `Авто-РРЦ` / `Авто-остаток`; у непривязанных — `—`.
5. Открыть `/admin/priceHistory`: отображается лента загрузок и журнал изменений; проверить кнопку «Откатить изменения сайта» на тестовой загрузке.

### 6.4 Если понадобится автосинхронизация по расписанию (cron)
В коде всё уже подготовлено для подключения cron-задачи (например, через `node-cron` или системный `cron`):
```js
const { PriceList } = require('./models/models');
const { fetchGoogleSheetsBuffer, extractRowsFromWorkbook } = require('./utils/priceListParser');
const { applyImport } = require('./services/PriceSyncService');

// Для каждого прайса с sourceType === 'google_sheets' и заполненным googleUrl:
const lists = await PriceList.findAll({ where: { sourceType: 'google_sheets' } });
for (const priceList of lists) {
    if (!priceList.googleUrl || !priceList.sheetConfigs?.some((s) => s.enabled)) continue;
    const { buffer, fileName } = await fetchGoogleSheetsBuffer(priceList.googleUrl);
    const { rows } = extractRowsFromWorkbook(buffer, priceList.sheetConfigs);
    await applyImport({ priceList, parsedRows: rows, fileName, sourceType: 'google_sheets', appliedBy: 'cron' });
}
```
