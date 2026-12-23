# Архитектура BIMPulse

## 1. Навигация и категории (SPA внутри `index.html`)
Все разделы переключаются мгновенно через нижнюю панель навигации (`switchView(viewName)`) без перезагрузки страницы:
1. **Радар (`view-radar`)** — список коллизий с живыми превью фото, поиском, фильтрами по тегам (`JOM`, `COON`, `HKG`, `COOB`, `WILP`, `ZAU`, `MBA`) и статусам (`REVIEW`, `APPROVED`, `WITH_PHOTO`). При клике открывается шторка карточки (`openIssueSheet`) с полноразмерным фото, полями `customFields`, лентой комментариев и слайдером **Manager Gate**.
2. **Планер (`view-planner`)** — чеклист координационных задач на неделю с сохранением в `localStorage`.
3. **Импорт / Data Bridge (`view-bridge`)** — единая точка входа для данных:
   - вставка JSON из буфера обмена (iOS «Команды» / Chrome-расширение);
   - загрузка `.json` бандлов и пачек фотографий с автопривязкой по ID в имени файла (например `908.jpg`);
   - загрузка тестового файла `./data/sample_issues.json`;
   - темы (`Obsidian`, `Emerald MEP`, `Steel Blue`), загрузка пользовательского **SVG-логотипа** и **CSS**.
4. **Поле (`view-field`)** — голосовой ввод **Voice-to-BIM** (Web Speech API) для создания черновика issue + инженерный **MEP-калькулятор** (уклон `1.5% / 10м`, конвертация `CFM → м³/ч`).
5. **База (`view-cloud`)** — статус локального хранилища, проект Revizto `877950` (`ZRH088`), настройки подключения **Supabase** (`URL` + `anon key`) для будущего режима Team Pro.

## 2. Как вставлять issues из Revizto / ACC / BIM Grabber
Единый JSON-формат для импорта в `mergeIssues()`:
```json
{
  "source": "Revizto",
  "issues": [
    {
      "id": "REV-908",
      "rawId": "908",
      "source": "Revizto",
      "discipline": "Sprinkler",
      "status": "REVIEW",
      "priority": "Critical",
      "title": "Sprinkler clash with main HVAC duct (JOM)",
      "assignee": "stefanie fuchs",
      "level": "JOM",
      "customFields": {"Revizto Status": "Open", "Team/Tag": "JOM"},
      "comments": [{"author": "stefanie fuchs", "date": "10m ago", "text": "..."}],
      "photos": [{"url": "https://...", "caption": "Revizto #908"}]
    }
  ]
}
```

## 3. Переход на Chrome-расширение
В папке `chrome-extension/` лежит готовый `manifest.json` (Manifest V3) с разрешениями для `ws.revizto.com` и `acc.autodesk.com`. Расширение будет собирать issues пачками в фоновом режиме без таймаутов iOS Safari и отправлять их в BIMPulse через буфер обмена, скачиваемый `.json`-бандл или напрямую в Supabase.
