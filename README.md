# BIMPulse — GitHub + Vercel Repository Bundle

Полный комплект файлов для запуска **BIMPulse** как PWA-приложения на GitHub + Vercel с поддержкой импорта из **Revizto**, **ACC**, **BIM Grabber (iOS Shortcuts)** и будущего **Chrome-расширения**.

## Структура папки
- `index.html` — главное SPA-приложение (все категории внутри: Радар, Планер, Импорт/Data Bridge, Поле/Voice-to-BIM & MEP-калькулятор, База/Supabase).
- `manifest.json` — манифест PWA для установки на экран «Домой» в iOS Safari.
- `vercel.json` — маршрутизация для Vercel (Static SPA).
- `data/sample_issues.json` — тестовая база issues с Revizto (`877950`, `ZRH088`).
- `grabbers/revizto_ios_shortcut.js` — скрипт для iOS «Команды» (выгрузка списка до 30 issues + автооткрытие 3 карточек для S3-фото).
- `chrome-extension/manifest.json` — каркас будущего Chrome-расширения (Manifest V3) для пакетной выгрузки без таймаутов iOS.
- `docs/ARCHITECTURE.md` — подробное описание всех категорий, переходов, форматов данных, связки с Revizto/ACC, BIM Grabber и Chrome-расширением.

## Быстрый старт (GitHub → Vercel)
1. Распакуй архив и загрузи содержимое папки в корень нового репозитория на GitHub.
2. В Vercel выбери этот репозиторий (`Framework Preset: Other`, build command не нужна) и нажми **Deploy**.
3. Открой выданный URL в Safari на iPhone → **Поделиться → На экран «Домой»**.

## Revizto iOS Grabber → Supabase

The Supabase Edge Function source is maintained at `supabase/functions/revizto-grabber-ingest/index.ts`.

- Endpoint: `https://lgygmgthomfrzvpieomy.supabase.co/functions/v1/revizto-grabber-ingest`
- Method: `POST`
- Headers: `apikey: <Supabase publishable key>`, `Content-Type: application/json`, `x-bimpulse-token: <device token>`
- Body: the existing `BIMPulse-Revizto` JSON envelope with `projectId` and an `issues` array.
- The device token is stored as a SHA-256 hash in `public.grabber_api_tokens`, is restricted to Revizto project `877950`, and is never committed to this repository.
- The function upserts source issues into the token's workspace, preserving internal approval/status fields on updates. Revizto comments are stored both in `source_payload.rev_comments` and in `public.comments` (with stable external IDs, original authors, and source timestamps) so the current web app can display the history without duplicates. Photo URLs are indexed in `photo_urls`.

The deployed function uses a custom token check, so its Supabase JWT verification setting is intentionally disabled. Never put a Supabase service-role/secret key in the iOS Shortcut or browser-side JavaScript.
