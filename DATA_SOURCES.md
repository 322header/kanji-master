# DATA_SOURCES — KANJI MASTER

Все учебные данные хранятся локально в `public/data/kanji-db.json`.

## 1. Порядок и SVG-траектории черт

- **Источник:** [KanjiVG](https://github.com/KanjiVG/kanjivg) (http://kanjivg.tagaini.net)
- **Лицензия:** Creative Commons Attribution-Share Alike 3.0 (CC BY-SA 3.0)
- **Что берём:** элементы `<path>` из группы `StrokePaths`, атрибут `kvg:type`, viewBox `0 0 109 109`
- **Что не делаем:** не рисуем порядок вручную и не генерируем координаты

### Атрибуция KanjiVG

Stroke-order data derived from KanjiVG (https://kanjivg.tagaini.net), © Ulrich Apel et al., licensed under CC BY-SA 3.0.

Производная база (`kanji-db.json`) распространяется на условиях совместимой лицензии ShareAlike для stroke-пути.

## 2. Членство в уровнях JLPT N5 / N4

- **Источник:** [AnchorI/jlpt-kanji-dictionary](https://github.com/AnchorI/jlpt-kanji-dictionary) → `jlpt-kanji.json`
- **Лицензия:** MIT
- **Факт базы:** N5 = 80, N4 = 170 (учебный распространённый список; у JLPT нет единого официального закрытого списка кандзи)

## 3. Чтения и английские значения

- **Источник:** [davidluzgouveia/kanji-data](https://github.com/davidluzgouveia/kanji-data) → `kanji.json`
- **Лицензия:** MIT
- **Происхождение полей:** KANJIDIC-derived on/kun readings и meanings
- **Поля:** `readings_on`, `readings_kun`, `meanings`, `freq`

## 4. Русские значения кандзи

- **Файл проекта:** `scripts/ru-meanings.mjs`
- **Метод:** образовательные русские глоссы, выровненные по первичным английским значениям из п.3
- **Статус в БД:** `validationStatus: "verified"` для всех импортированных N5/N4 после покрытия глоссами
- **Правило:** если достоверного соответствия нет — символ помечался бы `strokes-only` / `unverified` и не выдавался бы как «готовый» без траектории

## 5. Примеры слов

- **Источник:** AnchorI dictionary parts (`dictionary_part_1..4.json`)
- **Лицензия:** MIT
- **Поля:** `kanji`, `reading`, `glossary_ru`, `glossary_en`
- **Отбор:** до 3 слов на символ; только строки с русским глоссом; без выдуманных чтений/значений
- **Ранжирование:** короткие учебные слова / okurigana, совпадение он/кун, составы только из N5+N4, наличие примерного предложения, boost известных учебниковских лексем (если строка есть в словаре)
- **Метаданные примера:** `source`, `verified: true`
- **Обновление без stroke-reimport:** `npm run examples:refresh`

## 6. Процесс импорта

Исходники по умолчанию (Windows):

```
C:\Users\322he\tmp\kanjivg\kanji\*.svg
C:\Users\322he\tmp\kanji-data\kanji.json
C:\Users\322he\tmp\jlpt-kanji-dictionary\jlpt-kanji.json
C:\Users\322he\tmp\jlpt-kanji-dictionary\dictionary_part_*.json
```

Переопределение: `KANJI_SRC_ROOT`, `KANJIVG`, `KANJI_META`, `JLPT_LIST`, `DICT_ROOT`.

```bash
npm run import:seed   # 20 разнообразных символов
npm test              # квалификация валидации
npm run import:full   # полная N5+N4 база
npm run examples:refresh
```

Импортёр: `scripts/import-kanji.mjs`.

## 7. Непроверенные / пропущенные символы

Текущий полный импорт: **0 skipped**, все 250 символов имеют KanjiVG-пути.

Поле `skipped` в `kanji-db.json` зарезервировано для символов без SVG.

## 8. Шрифты UI (офлайн)

Пакеты `@fontsource/*` в зависимостях; CSS импортируется из `src/main.tsx`. CDN не используется.

- Bricolage Grotesque (latin 500/700/800)
- IBM Plex Sans (latin + cyrillic 400/500/600)
- Noto Sans JP (japanese subset 400/500/700)

После `npm install` сеть для шрифтов не нужна.

## 9. Словарь Minna «Новые слова» (раздел /napisanie)

- **Файл:** `public/data/minna-words.json`
- **Источник:** личный скан `C:\Users\322he\Downloads\Минна (РУССКИЙ).pdf` — *みんなの日本語 初級I 第2版 翻訳・文法解説 ロシア語版（新版）* (3A Network)
- **Раздел учебника:** «I. Новые слова» по урокам 1–25
- **Поля:** `reading` (кана), `kanjiForm` (средний столбец), `meaningRu` (русский перевод), `kanjiChars`
- **Назначение:** только личное обучение владельца PDF на локальном устройстве; **не для распространения** и не как публикация учебника
- **Скрипты:** `scripts/extract-minna-words.py` (OCR-черновик), `scripts/merge-minna-vision.mjs` (сборка JSON)
- **Практика:** на `/napisanie` показываются только слова, у которых все кандзи из `kanjiChars` имеют статус «Изучен» в прогрессе N5/N4
