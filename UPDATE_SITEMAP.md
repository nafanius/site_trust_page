# Как обновлять sitemap.xml

Сайт размещён на **GitHub Pages** — это статический хостинг, на нём **нет сервера**
и нет Python-эндпоинтов. Контент берётся из **Google Sheets** через
Google Apps Script (JSON API). Файл `sitemap.xml` — статический файл в репозитории,
его нужно перегенерировать и закоммитить при изменении структуры сайта.
class="button-new inline-flex justify-center px-8 py-3 rounded-md bg-[#f9794c] font-semibold hover:bg-[#e56a3f]"
class="button-new inline-flex justify-center px-8 py-3 rounded-md bg-[#f9794c] font-semibold hover:bg-[#e56a3f]"
## Что делает generate_sitemap.py

`generate_sitemap.py` вызывает Apps Script endpoint `?action=sitemap`, который
читает листы `settings`, `pages`, `news` из Google Sheets и возвращает список
публичных маршрутов (route + язык). Скрипт renders `sitemap.xml` с:

- одним `<url>` на каждый язык (en / ru / pl),
- `xhtml:link hreflang` для всех языковых вариантов (международное SEO),
- `changefreq` и `priority` (главная — weekly 1.0, новости — daily 0.9, прочее — monthly).

Если развёрнутый Apps Script ещё не поддерживает `action=sitemap` (нужно сделать
новое развёртывание — см. ниже), скрипт использует запасной набор структурных
маршрутов (`/`, `/news`, `/about`, `/contacts` на 3 языка).

## Когда перегенерировать sitemap

Перегенерируйте и закоммитьте `sitemap.xml` (и `robots.txt`) в этих случаях:

1. Добавлена новая страница в лист `pages` (slug).
2. Добавлена новая новость в лист `news`.
3. Добавлен или удалён язык в настройках (`available_languages`).
4. Изменён `DOMAIN_NAME` в `js/config.js`.

Обычные правки текстов/переводов в существующих страницах **не** требуют
перегенерации sitemap — URL не меняются.

## Пошаговая инструкция

### Шаг 1. Разверните обновлённый Apps Script (один раз)

Файл `apps-script/Code.gs` уже содержит новое действие `?action=sitemap`
(функция `getSitemapRoutes()`). Чтобы оно заработало:

1. Откройте https://script.google.com → ваш проект Apps Script.
2. Замените код в `Code.gs` актуальным содержимым из репозитория
   (`apps-script/Code.gs`).
3. Сохраните проект.
4. **Deploy → New deployment** (не "Manage deployments" → edit!).
   - Type: Web app
   - Execute as: Me
   - Who has access: Anyone (or "Anyone, even anonymous")
5. Deploy → скопируйте новый Web App URL.
6. Вставьте URL в `js/config.js` → `API_URL`.

> Важно: без нового развёртывания изменения в Code.gs не вступают в силу.
> Скрипт sitemap продолжит работать с запасными маршрутами, но CMS-страницы
> из Sheets не появятся в sitemap.

### Шаг 2. Запустите генерацию sitemap

В терминале в корне проекта:

```bash
python generate_sitemap.py
```

Ожидаемый вывод:

```
Generated sitemap.xml (https://nafanius.github.io/site_trust_page) with 4 routes x languages = 12 URLs.
Updated robots.txt Sitemap directive.
```

Если Apps Script развёрнут с `action=sitemap`, маршруты подтянутся из Google Sheets
(страницы + новости). Если нет — используется структурный запасной набор.

### Шаг 3. Проверьте результат

```bash
# Валидность XML
python -c "import xml.dom.minidom as m; d=m.parse('sitemap.xml'); print('URLs:', len(d.getElementsByTagName('url')))"

# Посмотреть содержимое
cat sitemap.xml
cat robots.txt
```

`sitemap.xml` должен содержать реальные URL вида:
`https://nafanius.github.io/site_trust_page/ru/about` и т.д., а не
`YOUR_USERNAME.github.io/YOUR_REPO`.

### Шаг 4. Закоммитьте и запушьте

```bash
git add sitemap.xml robots.txt
git commit -m "chore: regenerate sitemap.xml for CMS content"
git push
```

После push GitHub Pages обновит `sitemap.xml` и `robots.txt` автоматически.

## Автоматизация (рекомендация)

Поскольку контент правится в Google Sheets (без коммитов в GitHub), sitemap
может устареть. Рекомендуемые варианты:

1. **GitHub Action по расписанию** — ежедневно/еженедельно запускает
   `python generate_sitemap.py` и коммитит изменения в репозиторий
   (нужен `GITHUB_TOKEN` с правом записи).
2. **Ручной запуск** после bedeutenden изменений структуры (добавление
   страниц/новостей/языков) менеджером контента с доступом к репозиторию.

## Файлы

- `generate_sitemap.py` — генератор sitemap (берет домен из `js/config.js`, маршруты — из Apps Script API).
- `sitemap.xml` — готовый файл sitemap (коммитится в репозиторий).
- `robots.txt` — содержит директиву `Sitemap:` (синхронизируется скриптом).
- `apps-script/Code.gs` — бэкенд; функция `getSitemapRoutes()` + действие `action=sitemap`.
- `js/config.js` — `DOMAIN_NAME` и `API_URL`.
