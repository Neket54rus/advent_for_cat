# 🎄 Адвент-календарь — Telegram Mini App + бот

Персональный новогодний адвент-календарь на 7 дней (25–31 декабря) в формате Telegram Mini App с защитой от подсматривания: контент закрытых дней существует **только на сервере** и физически не попадает на клиент до 00:00 (UTC+7) нужного дня.

---

## 1. Подготовка в Telegram

### Создать бота
1. Открой `@BotFather` в Telegram и отправь `/newbot`.
2. Задай имя и username бота — получишь `BOT_TOKEN`.
3. (Опционально) через `/mybots` → **Bot Settings** → **Menu Button** можно проверить кнопку меню, но сервер сам выставляет её при старте через `setChatMenuButton`.

### Узнать свой Telegram ID и ID девушки
- Отправь любое сообщение боту `@userinfobot` (или `@getmyid_bot`) — он вернёт твой числовой ID (`ADMIN_TG_ID`).
- Попроси девушку сделать то же самое или перешли её сообщение в `@userinfobot`, чтобы узнать `OWNER_TG_ID`.

---

## 2. Подготовка контента (`content.json`)

1. Скопируй шаблон:
   ```bash
   cp content/content.example.json content/content.json
   ```
2. Отредактируй `content/content.json`:
   - заполни текст письма в дне 6 (`[ТЕКСТ ПИСЬМА — ЗАПОЛНИТЬ]`);
   - при желании поправь описания и `dateRange.max`;
   - флаг `"guestHidden": true` скрывает содержимое подарка от гостей (они увидят «🔒 Это только для неё 💌»).
3. Файл `content/content.json` добавлен в `.gitignore` и не попадёт в git.

### Кодирование `content.json` в base64 (для Railway)
- **macOS / Linux:**
  ```bash
  base64 -w 0 content/content.json
  ```
- **Windows PowerShell:**
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("content\content.json"))
  ```
Полученную строку вставь в переменную окружения `CONTENT_JSON_B64`.

---

## 3. Локальный запуск для разработки

1. Скопируй `.env.example` в `.env`:
   ```bash
   cp .env.example .env
   ```
2. В `.env` раскомментируй и задай:
   ```env
   NODE_ENV=development
   DEV_USER_ID=111111111              # равен OWNER_TG_ID для роли девушки (или другой id для гостя)
   FAKE_NOW=2026-12-25T10:00:00+07:00 # нужное время для проверки любого дня
   ```
3. Установи зависимости и запусти dev-сервер:
   ```bash
   npm install
   npm run dev
   ```
4. Открой `http://localhost:5173`. Скрипт автоматически скопирует `content.example.json` в `data/content.json`, если его ещё нет.

---

## 4. Деплой

### Вариант A: Railway (самый быстрый)
1. Залей приватный репозиторий на GitHub и подключи его в Railway (Railway автоматически определит `Dockerfile`).
2. Добавь **Volume**, смонтированный в `/data`.
3. В разделе **Variables** задай:
   - `BOT_TOKEN`
   - `OWNER_TG_ID`
   - `ADMIN_TG_ID`
   - `WEBAPP_URL` = публичный HTTPS-домен от Railway (например `https://advent-xxx.up.railway.app`)
   - `TZ_OFFSET=+07:00`
   - `DATA_DIR=/data`
   - `NODE_ENV=production`
   - `CONTENT_JSON_B64` = base64-строка из `content.json`
4. Убедись, что `FAKE_NOW` и `DEV_USER_ID` **не заданы** (в production сервер откажется стартовать, если они есть).
5. Проверь healthcheck `https://<домен>/healthz` → `{"ok":true}`.

### Вариант B: VPS с Docker (Timeweb Cloud и др.)
1. Направь A-запись домена (например `advent.example.com`) на IP сервера.
2. Скопируй проект на сервер, создай `.env` на основе `.env.example` (`NODE_ENV=production`, `WEBAPP_URL=https://advent.example.com`, плюс `DOMAIN=advent.example.com`, без `FAKE_NOW` и `DEV_USER_ID`).
3. Подними стек одной командой:
   ```bash
   docker compose up -d --build
   ```
4. Положи реальный `content.json` внутрь volume `/data` (либо передай через `CONTENT_JSON_B64` в `.env`):
   ```bash
   docker compose cp content/content.json app:/data/content.json
   docker compose restart app
   ```
Caddy сам получит TLS-сертификат Let's Encrypt; наружу открыты только порты `80` и `443`.

---

## 5. Проверка и чек-лист перед запуском (25 декабря)

1. Открой бота в Telegram, нажми `/start` и проверь, что кнопка «Открыть календарь 🎄» (и кнопка меню) открывает Mini App.
2. **Боевая репетиция на себе:**
   - временно укажи `OWNER_TG_ID` = свой Telegram ID и перезапусти контейнер;
   - открой Mini App, проверь календарь, открытие, выбор даты и уведомления админу;
   - проверь команды админа в боте: `/status`, `/used 1`;
   - верни настоящий `OWNER_TG_ID` (ID девушки) и перезапусти;
   - отправь боту `/reset confirm`, чтобы очистить все тестовые открытия, активации и отметки уведомлений.
3. Попроси девушку нажать `/start` в боте, чтобы ей приходили уведомления о новых дверцах в 00:00 UTC+7.

---

## 6. Команды бота (только для `ADMIN_TG_ID`)

- `/status` — какие дверцы открыты, какие даты сертификатов выбраны (контент закрытых дней не показывается).
- `/date N YYYY-MM-DD` — назначить (или изменить) дату сертификата дня `N` (1–7) и отправить девушке уведомление.
- `/used N` — пометить сертификат дня `N` (1–7) использованным (у девушки на карточке появится штамп «ИСПОЛЬЗОВАН»).
- `/reset confirm` — полностью очистить `openings`, `activations`, `notified`.
- `/help` — шпаргалка по всем админским командам с примерами.

---

## 7. Тесты, проверка безопасности и бэкап

```bash
# Unit-тесты бэкенда и API
npm test

# Сборка фронта + проверка, что в web/dist нет текстов подарков и sourcemaps
npm run security-check
```

### Бэкап базы данных
Все данные лежат в одном файле `/data/advent.db` внутри Docker volume:
```bash
docker compose cp app:/data/advent.db ./backup-advent-$(date +%F).db
```
