(async function () {
  const MAX_LIST_ISSUES = 30;
  const MAX_OPEN_DETAILS = 3;
  const WAIT_AFTER_CLICK_MS = 650;
  const BUDGET_MS = 7500;
  const startedAt = Date.now();
  const timeLeft = () => BUDGET_MS - (Date.now() - startedAt);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();

  function collectPhotos(root, issueId) {
    const photos = [], seen = new Set();
    (root || document).querySelectorAll('img.ws-image, img[src*="/issues/"]').forEach((img) => {
      const src = img.currentSrc || img.src || img.getAttribute('data-src') || '';
      if (!src || seen.has(src) || /avatar|SK_170|SF_170/i.test(src)) return;
      seen.add(src);
      const m = src.match(/\/issues\/(\d+)\//);
      const pid = m ? m[1] : issueId;
      photos.push({ url: src, issueId: pid, caption: `Revizto #${pid}` });
    });
    return photos;
  }

  const lines = (document.body.innerText || '').split('\n').map(clean).filter(Boolean);
  const issuesMap = new Map(), orderedIds = [];
  for (let i = 0; i < lines.length && orderedIds.length < MAX_LIST_ISSUES; i++) {
    if (lines[i] !== 'ID') continue;
    const rawId = lines[i + 1] || '';
    if (!/^\d{1,6}$/.test(rawId) || issuesMap.has(rawId)) continue;
    const assignee = lines[i + 2] || '', tag = lines[i + 3] || '', statusRaw = lines[i + 4] || 'Open', title = lines[i + 5] || `Issue ${rawId}`;
    orderedIds.push(rawId);
    issuesMap.set(rawId, {
      id: `REV-${rawId}`, rawId, source: 'Revizto', discipline: title,
      status: /solved|closed/i.test(statusRaw) ? 'APPROVED' : 'REVIEW',
      priority: 'Medium', title: `${title} (${tag})`, assignee, level: tag,
      createdAt: new Date().toISOString().slice(0, 10),
      customFields: { 'Revizto Status': statusRaw, 'Team/Tag': tag, 'Assignee': assignee },
      comments: [], photos: []
    });
  }

  collectPhotos(document, null).forEach((p) => {
    const t = p.issueId && issuesMap.get(p.issueId);
    if (t && !t.photos.some(x => x.url === p.url)) t.photos.push({ url: p.url, caption: p.caption });
  });

  let openedDetails = 0;
  for (const rawId of orderedIds.slice(0, MAX_OPEN_DETAILS)) {
    if (timeLeft() < 1500) break;
    const el = Array.from(document.querySelectorAll('div, li, a, tr')).find((n) => {
      const t = clean(n.textContent); return t.includes(`ID ${rawId}`) && t.length < 180 && n.offsetParent !== null;
    });
    if (el) {
      el.click(); await sleep(WAIT_AFTER_CLICK_MS); openedDetails++;
      const t = issuesMap.get(rawId);
      collectPhotos(document, rawId).forEach((p) => {
        const d = (p.issueId && issuesMap.get(p.issueId)) || t;
        if (d && !d.photos.some(x => x.url === p.url)) d.photos.push({ url: p.url, caption: p.caption });
      });
    }
  }

  const issues = Array.from(issuesMap.values());
  completion(JSON.stringify({
    source: 'Revizto', exportedAt: new Date().toISOString(), url: location.href,
    count: issues.length, openedDetails, photosFound: issues.reduce((s, x) => s + x.photos.length, 0), issues
  }));
})();
