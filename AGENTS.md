# Persistent Instructions for The Daily Logos

## Bible Translations
- The user selects a version in Settings (`bibleVersion`, device-local). `getChapterText()`
  in `src/lib/chapterText.ts` is the single source of truth for ALL scripture text —
  the daily proverb, card previews, and the reader all go through it.
- **Two backends, chosen per-version by the `source` field in `src/constants.ts`:**
  - `bibleapi` — public-domain texts (WEB default, KJV) from bible-api.com (keyless, CORS-friendly).
  - `bolls` — modern, copyrighted texts served from **same-origin static JSON files** under
    `public/bible/{CODE}/{bookId}/{chapter}.json`. (`source: 'bolls'` just means "served from
    those static files"; the file's *origin* depends on the version — see below.)
- **Why static files:** bolls.life blocks runtime access — the GCP Cloud Function proxy
  gets Cloudflare 403, the dev sandbox is allowlist-blocked, and direct browser fetch has
  no CORS. Public CORS proxies don't help (they're datacenter IPs too). So the text is
  fetched ONCE and committed. Do NOT reintroduce a runtime bolls.life or proxy fetch for
  Bible text; it does not work in production.
- **Where each version's static files come from (verified):**
  - bolls.life was the first source for NIV/NLT/ESV/NKJV and is no longer used: its scraper
    and workflows were removed in Nov 2026 (see "All six modern translations" below for why).
  - **NCV** → scraped from **BibleGateway** (`scripts/fetch-biblegateway.py`,
    requests+BeautifulSoup). bolls lacks it and the `meaningless` lib rejects it. 1189/1189 files
    (they were all present yet 38 were missing combined passages until Oct 2026: "all files exist"
    is not "all verses exist", which is why the integrity test counts verses).
  - **CSB** → same BibleGateway scraper, `BG_VERSION=CSB`. bolls returns `[]` for it. The
    verse-span classes are identical across versions (runner-verified: `text John-3-1`,
    `text Ps-23-1`, `text 3John-1-1`, `text Obad-1-1`, and range classes like `Gen-8-3-Gen-8-4`
    for combined verses), so one parser serves both.
  - **BSB** → NOT scraped. bereanbible.com publishes the whole text as ONE tab-separated
    file (`https://bereanbible.com/bsb.txt`, ~4.3 MB, ~31k verses) dedicated to the **public
    domain**, so `scripts/fetch-bsb-berean.mjs` does one request instead of 1189 — no rate
    limiting, nothing to resume. Runner-verified quirks the parser handles: a 3-line
    preamble, books named **"Psalm"** (singular → mapped to "Psalms"), single-chapter books
    as `Obadiah 1:1`, and 16 intentionally empty verses (Matt 17:21, Mark 7:16, …) that are
    skipped. It refuses to write unless all 1189 chapters parse, so a truncated download
    can't commit a half-Bible. Parser is unit-tested offline (`scripts/test-bsb-parser.mts`).
  - Probing a new source: the repo's pattern is a throwaway workflow on a branch that runs the
    requests on a GitHub runner (the sandbox reaches none of these hosts). It established that
    bolls, getbible.net and bible-api.com all 404 for BSB **and** CSB, and that BibleGateway
    serves no verse spans for BSB — so don't retry those routes.
  - **NIV / NLT / ESV / NKJV** → BibleGateway since Oct 2026 (same scraper, `BG_VERSION=NIV` …);
    they came from bolls.life before (see "All six modern translations" below for why that
    stopped). All seven stored versions (NCV, CSB, NIV, NLT, ESV, NKJV, BSB) have 1189/1189
    complete chapters, enforced by `scripts/test-bible-integrity.mts`.
- **Regenerating static text (no local machine needed):** GitHub Actions runs the scrapers
  ON GITHUB'S RUNNERS, which CAN reach bolls.life / BibleGateway (the sandbox can't).
  - NCV: `.github/workflows/scrape-ncv-bg.yml` (BibleGateway). Has a fail-fast smoke test,
    is time-bounded + always-commits + resumable (re-run fills gaps), reports completeness.
  - Changing what a scraper writes: both take a `refetch` input / `REFETCH=1` that re-downloads
    only files below the current `textVersion`.
- **Every stored chapter must be complete (Oct 2026).** NCV Numbers 7 shipped with 17 of its
  89 verses and nothing noticed. `scripts/test-bible-integrity.mts` (in `npm test` AND run by
  `deploy.yml` / `daily-devotional-deploy.yml` before building) reads all 1,189 chapters of
  every stored translation and fails on a missing, duplicated or out-of-order verse, empty
  text, leftover markers ("[a]", "(A)", "[20-21]", a leaked chapter number, HTML), a space
  before punctuation, or a translation whose signature verses read like a different one.
  Verse counts come from `scripts/lib/verse-counts.json` (1,189 chapters, 31,103 verses,
  ESV-style versification, two independent sources agree). Legitimate differences are listed
  there and nowhere else: alternate last verses (3 John 14/15, 2 Cor 13 13/14, Rev 12 17/18)
  and the footnoted verses critical-text translations omit (Matt 17:21 …); each translation's
  exact omission list is pinned in the test. Both scrapers run the same check
  (`scripts/lib/bible-check.mjs`, mirrored in Python) and refuse to write a chapter that fails.
  The test also compares every verse's length with the same verse in the other six
  translations (a cut-short verse keeps its number, so only its length gives it away): under
  0.4x or over 2.6x the median fails unless the verse is in `scripts/lib/verse-length-exceptions.json`,
  where each of the 79 reviewed outliers (NLT census tables, NCV city lists, manuscript
  additions like NKJV 1 John 5:7) is grouped under its reason. Add to that file only after
  reading the verse against the other translations.
- **Three checks run every day (Oct 2026), so a broken chapter is caught even if it gets past a
  deploy:**
  1. **On the phone, every time a chapter loads** (`src/lib/chapterCheck.ts`, same rules as
     `bible-check.mjs`; `scripts/test-chapter-check.mts` proves they agree on all 8,323 stored
     chapters). `getChapterText` checks every copy, including copies saved in IndexedDB: one
     that fails is deleted and downloaded again, and only a passing copy is ever saved. The
     prefetch loads the next 7 chapters per part on every launch, so those are re-checked daily.
     Results go to `src/lib/textCheckLog.ts` (localStorage `dl_text_checks_v1`).
  2. **On screen:** the reader and the daily proverb show "All N verses checked" under the
     title, or a red notice naming the missing verses with a "Download again" button
     (`refetchChapterText` skips every saved copy). A KJV fallback counts as a failed check.
     The dashboard's `TextCheckSummary` (in the Today card)
     says whether all preloaded chapters (next 7 per part + today's proverb) passed.
  3. **On GitHub every morning** (`.github/workflows/daily-bible-check.yml`, 22:47 UTC): the
     integrity test, then `scripts/check-live-bible.mts`, which downloads every NCV chapter and
     a rotating 1/30 of each other translation from the live site (FULL=1: all 8,323) and fails
     if any differs from the repo, fails the verse check, or comes back as `index.html`. A failed
     run is how Patrick gets emailed; its summary lists each problem in plain words.
- **Combined verses.** Some translations print several verses as one passage: NCV Genesis 8:3-4
  and Numbers 7:12-83 (38 chapters), NLT Numbers 1:20-21. A file stores it once as
  `{ verse: 12, verseEnd: 83, text }`. The reader, the daily proverb, copy-verse and the header
  range all go through `src/lib/verseLabel.ts`, so it reads "12–83" and copies as "Num 7:12-83".
  Never split a combined passage or invent per-verse text for it.
- **How BibleGateway marks things up** (runner probe, Oct 2026; `scripts/test-biblegateway-parser.py`
  replays the structure offline): verse text is `span.text` with class `Gen-8-2`; a combined
  verse's class is a RANGE, `Gen-8-3-Gen-8-4` (the old parser's single-verse regex dropped
  these, text and all); two NCV verses (1 Cor 6:9, 1 John 3:19) are a "-" placeholder whose text
  is in the next verse, merged into one combined verse; headings are `h3` (dropped), psalm
  superscriptions `h4.psalm-title` (kept, they open verse 1; the NIV marks them as a bare
  `<h4>` with no class, kept only in Psalms and only when it holds verse text, which is what
  restored 116 NIV psalm titles in Oct 2026); the divine name is
  `span.small-caps`, so text inside a span is joined with NO separator (joining with " " wrote
  "the Lord ." into ~5,000 NCV/CSB verses); NLT census tables are `tr` rows, joined "cell — cell".
- **All six modern translations come from BibleGateway (Oct 2026).** NCV and CSB always did;
  NIV, NLT, ESV and NKJV moved off bolls.life because (1) bolls now answers NIV requests with a
  statement from its owner in place of every verse (every verse number still present, so only a
  content check catches it), and (2) bolls separates headings and poetry lines with the same
  `<br/>`, which no rule separates reliably: the original rule deleted the unpunctuated first line
  of ~1,200 NLT verses in 413 sampled chapters (Amos 1:4 lost "I will send fire on the house of
  Hazael"), and a title-case rule still deleted lines like "The LORD of Heaven's Armies" and left
  headings, speaker labels ("Young Woman") and an editor's note (NLT Mark 16:8) inside verses.
  BibleGateway marks headings as `h3`, so there is nothing to guess. Before switching, a second
  BibleGateway copy of 413 chapters was compared word for word: NKJV matched 8,985 of 8,990 verses
  (the rest are bolls placing "before the LORD" in the wrong verse). The bolls scraper is gone;
  do not rebuild it for NIV.
- **The NIV is now the 2011 text** (BibleGateway's NIV; Ps 23:1 "I lack nothing"). The app used to
  ship bolls' 1984 NIV, which had lost poetry lines and can no longer be re-downloaded anywhere.
  The ESV is BibleGateway's current text, which differs from the old bolls copy in a handful of
  words (Job 7:4, Lam 3:32 …): those are ESV revisions, not errors.
- **`textVersion` in each file** records which parser wrote it (2 = the Oct 2026 fixes). Run a
  scraper with `REFETCH=1` to re-download only files below the current version; it resumes
  where an interrupted run stopped. Changing what the parser writes means bumping
  `TEXT_VERSION` in the scraper AND `CACHE_PREFIX` (`chapter_text_v8_`) plus `STATIC_CACHE_BUST` in
  `chapterText.ts`: a phone otherwise keeps the chapter it cached from the old text forever.
  (Card previews and reading times are derived from that same cached text, `bibleCache.ts`; the
  separate `bible_chapter_cache_v13_` localStorage cache was removed in Dec 2026.)
- **WEB and KJV come from bible-api.com and need two accommodations (verified against the live
  service, Nov 2026).** (1) Every request carries `single_chapter_book_matching=indifferent`:
  without it "Jude 1" means verse 1, so Obadiah, Philemon, 2 John, 3 John and Jude loaded ONE
  verse. (2) WEB numbers Romans 14 (26 verses) and Romans 16 (25) differently from the verse table;
  `WEB_LAST_VERSE` in `chapterCheck.ts` allows that for WEB only (the stored translations are
  checked exactly as strictly as before). The rest of WEB has not been surveyed chapter by chapter
  (the service asks not to be used to download a whole Bible and allows 15 requests per 30
  seconds): a WEB chapter that differs shows the red notice, never wrong text.
- **Honest fallback:** if a chapter fails to load, `getChapterText()` falls back to
  public-domain KJV but labels it "King James Version" (never mislabeled) and flags the
  result `_fallback`. **Fallbacks are memory-only — NEVER persisted to IndexedDB/localStorage**
  — so the instant a missing modern version's static files deploy, the next reload fetches
  the real text instead of a stuck KJV.

## Devotionals
- **Two kinds, routed at runtime by `id`** in `src/lib/devotionalCatalog.ts`
  (`resolveDevotionalKind`): **internal** = native in-app reader; **external** (the default
  for any id not in the catalog) = opens the source site in the browser at the day's reading.
- **Why `id`-based and not stored fields:** `firestore.rules` `isValidDevotional()` requires
  devotionals to have **exactly** `name`/`description`/`url` (3 keys). So `source`/`slug` are
  NEVER persisted — they're derived from `id` at runtime. Zero migration; returning users
  (local or cloud) route correctly because routing keys off `id`.
- **Internal devotionals** are same-origin static JSON at
  `public/devotionals/{slug}/{MM-DD}.json`, selected by **local** device date (rolls over at
  local midnight — correct regardless of timezone). Schema: `{slug,date,title,entries:[{period?,
  scripture?,reference?,body:[…paragraphs]}],author,source}`. Fetched via
  `src/lib/devotionalContent.ts` (memory + IndexedDB cache, `devotional_v1_…`, `?b=`
  cache-bust, 02-29→02-28 fallback), rendered by
  `DevotionalReaderModal.tsx`. Prefetches yesterday/today/tomorrow on load/online
  (`useBackgroundWork.ts`). Scroll-to-bottom or close logs a once-per-day read (`logDevotional`,
  `categoryId:'devotional'`, `chapter:0` — counts toward streak, not plan progress).
- **Currently internal (4):**
  - **Spurgeon's Morning & Evening** (`morning-evening`, 2 readings/day) — CCEL,
    `morneve.d{MMDD}{am|pm}.html`; scripture `<p class=passage>`, reference
    `<h3 class=scripPassage>`, body `<p class=normal>` in `<div id=book-section>`.
  - **My Utmost for His Highest** (`my-utmost`, Chambers) — utmost.org WP REST API
    (`/wp-json/wp/v2/classic`) maps each post's `date` → MM-DD; page HTML parsed for body.
  - **Streams in the Desert** (`streams-in-the-desert`, Cowman) — crosswalk.com per-day URL
    (`streams-in-the-desert-{month}-{ordinal}.html`).
  - **Insight for Living** (`insight-for-living`, Swindoll) — insight.org WP REST API
    (`/wp-json/wp/v2/daily-devotional`) returns content HTML directly; scripture from
    `<blockquote>`, body from `<p class=wp-block-paragraph>`. **Rolling ~93-day window** —
    only recent dates are available (not a full 366), unlike the other three. It is the only
    non-perennial one, so it is handled differently in three places (Nov 2026):
    the scraper REFRESHES its files instead of skipping existing ones (files are named by
    month-day, so next March's post must replace this March's; `scripts/test-insight-refresh.py`),
    the phone treats a saved Insight copy as stale after 20 hours (`ROLLING_SLUGS` in
    `devotionalContent.ts`; an old copy is still shown offline), and the daily run is at
    **06:30 UTC**, because insight.org posts a day's devotional at midnight US Central (06:00
    UTC) and the old 22:00 UTC run fetched the previous day's post every time. Insight follows
    the US date: in Vietnam the newest file is yesterday's until the afternoon, and the reader
    walks back to it (from the saved copy, with no request).
- **Content pipeline:** `scripts/fetch-devotionals.py` + `.github/workflows/scrape-devotionals.yml`
  (GitHub Actions — the sandbox/WebFetch can't reach these sites but the runner can; some block
  bot UAs so a Chrome UA `bg_session` is used). Fail-fast smoke (Jan 1, or today for Insight's
  rolling window), resumable, commits `public/devotionals/**`. A `PROBE=insight` mode dumps a
  site's URL scheme + HTML/API structure into the logs (how parsers are derived without local
  access). Same GITHUB_TOKEN-doesn't-deploy caveat as the Bible scrapers (see Deployment).
- **"My Devotionals" in Settings syncs across devices (Nov 2026)** — `src/lib/devotionalSync.ts`.
  The list holds the five built-in entries (`DEFAULT_DEVOTIONALS` in `storage.ts`) plus ones added
  in Settings. Before, it was device-only: the listener and rules existed but nothing wrote. The
  cloud copy is now the master list and the built-ins are stored in it like any other entry
  (deleting one on a phone removes it on the iPad). On the first snapshot after launch
  (`listenToCloud` in `src/lib/cloud.ts`) `devotionalsToUpload` seeds an EMPTY cloud with everything on the device; when the cloud has
  entries it wins, and only the user's own additions are uploaded (a built-in missing from the
  cloud was deleted elsewhere and must not come back). Order is fixed by `orderDevotionals`
  (built-ins in their usual order, then the user's by name) because a snapshot arrives sorted by
  random UUID. The stored document is EXACTLY `{name, description, url}` — the id is the document
  name — and a URL over 500 characters is refused in Settings before any write (a rejected write
  latches the sync badge red). `test-devotional-sync.mts` is offline; `npm run
  test:rules-devotionals` runs the real rules in the emulator.
- **External `{{date}}` interpolation** (`interpolateDevotionalUrl`): `{{date}}`→`yyyy-MM-dd`,
  plus `{{YYYY}}`/`{{MM}}`/`{{DD}}`, all local time, applied at click time. The old blocked
  `<iframe>` is gone — external devotionals open in a new tab via a clean launch screen.
- **SW/headers:** `firebase.json` serves `/devotionals/**` `no-cache`; the SW rule is
  NetworkFirst (`static-devotional-text-v1`) — same anti-poisoning reasoning as `/bible/**`.

## Caching & Prefetch
- **Text cache:** memory Map → IndexedDB (idb-keyval, through `src/lib/idb.ts`, which never
  throws), keyed by version+book+chapter (`chapter_text_v8_…`). Once read, a complete chapter is
  kept and works offline; every read re-checks it (see "Three checks run every day"). Fallbacks
  are memory-only. Bump the prefix when the cache could hold stale entries; `purgeOldCaches`
  deletes older prefixes once.
- **Look-ahead prefetch:** `src/lib/prefetchBible.ts` warms the next 7 chapters per
  part in the selected version on app start / progress change / reconnect (wired in
  `src/hooks/useBackgroundWork.ts`). It's best-effort and idempotent. "The next 7" comes from the
  plan itself: `upcoming` in `src/lib/plan.ts` repeats `advance`, i.e. exactly what seven
  presses of `+` would log (skips finished books, wraps to the first unread
  book at the end of a part, resumes a half-read book at its saved chapter). Do not walk the
  book list by hand here: the old hand-rolled walk preloaded finished books and stopped at the
  end of a part (Nov 2026).
- **Static-file caching (important):** a chapter URL may not exist yet (a version not
  scraped), and Firebase's SPA rewrite answers a missing file with `index.html` (HTTP 200).
  To stop that poisoning caches: `firebase.json` serves `/bible/**` as `no-cache`; the SW
  rule is **NetworkFirst** (`static-bible-text-v2`), not CacheFirst, so a missing-then-added
  file is picked up immediately; and `fetchFromStatic()` appends a `?b=N` cache-bust to
  escape any entries an earlier `immutable` header already poisoned (bump `STATIC_CACHE_BUST`
  if it recurs). Files are NOT precached — only chapters opened or prefetched get stored.

## Deployment & Syncing
- Firebase Hosting auto-deploys on push to `main` (the `dist/` build). There are no Cloud
  Functions: the `functions/` folder held only the bolls.life `bibleProxy`, which nothing had
  called since the text moved to static files, and was removed from the repo in Nov 2026 (if
  a copy is still deployed, delete it in the Firebase console). `.github/workflows/deploy.yml` is the ONLY push-triggered deploy, and it
  publishes the Firestore rules before hosting. A duplicate `firebase-hosting-deploy.yml`
  ran alongside it on every push (Node 20, no rules step) until it was removed in Oct 2026;
  don't add another. `daily-devotional-deploy.yml` also builds and deploys whenever its
  morning refresh commits new devotional files (or on manual `workflow_dispatch`).
- **There is no reMarkable feature.** A nightly EPUB for a reMarkable tablet was built and
  removed in Nov 2026 (never configured, never ran successfully; recoverable from git history
  before that month's removal commit). Don't re-add its dependencies (`rmapi-js`, `jszip`,
  `firebase-admin`).
- **Pin `firebaseToolsVersion: '15.34.0'` in `FirebaseExtended/action-hosting-deploy@v0`:**
  `firebase-tools@15.34.1` added a mandatory `serviceusage.services.get` preflight check on
  `firebasehosting.googleapis.com` that fails with `403 PERMISSION_DENIED` unless the CI
  service account has `roles/serviceusage.serviceUsageViewer`. Keep `firebaseToolsVersion`
  pinned to `'15.34.0'` in both `deploy.yml` and `daily-devotional-deploy.yml` unless that
  IAM role has been granted.
- **IMPORTANT — scraper commits don't auto-deploy:** when a scrape workflow commits
  `public/bible/**` to `main`, that push uses `GITHUB_TOKEN`, and GitHub does NOT trigger
  workflows for `GITHUB_TOKEN` pushes (anti-recursion). So the Firebase deploy does NOT fire
  on the bot's commit. After a scrape lands, push any follow-up commit to `main` (a normal
  user push) to deploy the new static files.
- **State and sync (Dec 2026 rewrite).** There is no React context for data. `src/state/store.ts`
  holds the app state outside React (`useAppState()` reads it; `send(action)` runs the reducer and
  saves to localStorage synchronously, so first paint always has the latest progress) and exports
  every user action as a plain function (`readNext`, `stepBack`, `jumpToBook`, `undoFinish`,
  `toggleBook`, `logProverb`, …). A plan action builds ONE `PlanChange` (`src/state/reducer.ts`)
  that is applied locally and written to Firestore as one batch, so the two never disagree.
  UI state is `src/state/ui.ts`: one `Overlay` union (only one full-screen surface open at a time),
  plus confirm and toast. **Signed in, Firestore is the source of truth:** its persistent cache
  keeps unsent writes across launches and shows them in every snapshot immediately, so a snapshot
  simply replaces local history, finished books, settings, journals, devotionals and sprints.
  Progress alone is merged (`resolveProgress`, below), because a device can change it offline from
  a stale position. All Firestore code is `src/lib/cloud.ts`.
- **App updates must never reload mid-read, and devotional-only commits must not trigger app reloads.**
  The service worker is `registerType: 'prompt'`
  and `vite.config.ts` must NOT set `workbox.skipWaiting`. `autoUpdate` hard-reloads the page
  the instant a new worker activates (`wb.on('activated', () => location.reload())`, no hook
  to intercept) and `main.tsx` checks for updates on every foreground — so a deploy reloaded
  the app a second after launch, right as you tapped into a chapter. It read as the reader
  closing itself. Now the worker parks in `waiting`, `onNeedRefresh` hands the activate
  function to `src/lib/appUpdate.ts`, which applies it when no overlay or confirm dialog is open
  (`setBusy`, from App.tsx) or the app is backgrounded. Re-adding `skipWaiting: true` breaks this **silently** (the
  worker never waits, so `onNeedRefresh` never fires) — `scripts/test-app-update.mts` guards it.
  Furthermore, `vite.config.ts` stamps `__APP_VERSION__` from a SHA-256 hash of the app's own
  source files (`src/`, `index.html`, `package.json`, `vite.config.ts`) rather than
  `git rev-parse --short HEAD`, so morning devotional refreshes under `public/devotionals/`
  don't alter `index.html` or trigger an app update prompt.
- **Settings → App → "Force app refresh" stays** (`forceRefresh` in `src/lib/appUpdate.ts`). Patrick
  uses it to get an update at once. It asks the site first (offline it changes nothing), then drops
  the service worker and its caches and reloads; progress, settings and saved chapters are kept.
  The Dec 2026 rewrite deleted it by mistake; `test-app-update.mts` now checks it is there.
- **Launch stability & single auth/sync state:**
  - `useAuth()` (`src/hooks/useAuth.ts`) is one module-level `onAuthStateChanged` subscription
    returning `{kind: 'loading' | 'signedOut' | 'signedIn'}`; it stays `loading` until Firebase
    restores the session, so signed-out UI never flashes.
  - The sync badge (`src/lib/syncStatus.ts`) shows "Syncing…" only when a write is pending for
    over a second. A transient error clears on the next snapshot; a terminal one (permission
    denied …) stays red until a write succeeds.

## Reading Plan, Book Completion & Multi-Device Sync Rules
- **Proverbs is `dailyOnly: true` at `wisdom.books[1]` (never delete from the array):**
  - Each category's progress in Firestore (`users/{uid}/progress/{partId}`) stores `bookIndex`
    (position in `category.books`). Removing Proverbs from `wisdom.books` in `src/constants.ts`
    would shift Ecclesiastes (`bookIndex: 2`) and Song of Solomon (`bookIndex: 3`) down by one
    and corrupt saved positions across devices.
  - Keep Proverbs at `wisdom.books[1]` with `dailyOnly: true` and skip `dailyOnly` books
    everywhere (all of `src/lib/plan.ts` goes through `isOpen`; `computeProgressStats`,
    `BookSelectorModal`, `CategoryPlanModal`).
  - Plan totals are **65 books** and **1,158 chapters** (`TOTAL_PLAN_BOOKS = 65`,
    `TOTAL_PLAN_CHAPTERS = 1158`; Wisdom = Job 42 + Ecclesiastes 12 + Song of Solomon 8 = 62).
  - If a saved Wisdom position ever points at `bookIndex: 1` (Proverbs), `toProgress`
    (which reads every stored or synced progress doc) normalizes it to Ecclesiastes chapter 1 (`bookIndex: 2, chapter: 1`). Legacy
    `wisdom:Proverbs` completion docs and old history entries remain untouched in storage/cloud
    and are ignored by plan progress math.
  - Daily Proverb reads (`logProverb`) record `categoryName: 'Daily Proverb'`, keep
    `bookName: 'Proverbs'`, and store the real chapter `readTime`.
- **Finishing a book, switching books & completed parts:**
  - Finishing a book's last chapter (via card `+` or reader primary button) logs that chapter
    **once**, marks the book completed, advances the part to the recommended next unread book
    (first unread plan book after the finished book, or wrapping to the first unread plan book
    from the start of the part), and opens `BookFinishedModal` (`"You finished X. Up next: Y
    (recommended)."` with unread book choices and `"Undo, I'm not done with X"`).
  - Switching away from a book partway (`moveTo` / `jumpToBook`) saves the
    current chapter in `progress.partialChapters[bookName]` so read chapters continue to count
    in `computeProgressStats` and resuming that book later starts at the saved chapter.
  - Stepping backward with `-` stays inside the current book (stops at chapter 1). Undoing a
    finished book goes through `BookFinishedModal`'s Undo action (`undoFinish`) or
    Full Plan (`CategoryPlanModal`, which requires confirmation before toggling completion).
  - When all plan books in a part are completed (`isCategoryComplete`), it shows as one slim
    row under "Finished" (not a full card), and the Today card counts only active parts
    (`"X of 6 parts today"`).
  - **The daily proverb counts as the Wisdom part for the day** (`partsReadToday` in
    `src/lib/stats.ts`, Nov 2026). Proverbs is Wisdom's daily-only book, read every day instead
    of in the plan, so a Proverbs history entry dated today fills Wisdom's segment in "X of 6
    parts today", and the Wisdom card shows done-for-today ("✓ Proverbs 3 read today", sorted
    after unread parts). It never moves Wisdom's plan pointer. `scripts/test-plan.mts`.
    A part counts as read today only when TODAY'S HISTORY has an entry for it, never because its
    pointer's `localDate` is today: the reducer stamps that on every change to the position (minus,
    switching books, finishing or undoing a book), which made a part look done with 0 chapters read
    (changed Nov 2026).
- **Revision-aware progress (`src/lib/plan.ts`):**
  - `Progress` docs carry a `revision`; every change sets it to the previous one + 1. In
    `resolveProgress` the higher revision wins whole, bookmarks included (so an Undo or a
    backward book choice holds across devices without trusting clocks); on a tie, the further
    position. After each progress snapshot, `progressToSave` writes back any local position the
    cloud lacks (a change made offline). `scripts/test-plan.mts` simulates three devices going
    on and offline and checks they converge and never lose a read chapter.
  - Until Dec 2026 the loser's bookmarks were merged into the winner's, so a stale "1 Chronicles:
    15" bookmark spread to every device and could never be cleared; and the stored pointer could
    rest on a finished book, which the History card showed solid blue every day. Cards and the
    reader now show `readingPosition` (the book the next `+` reads), never a finished book.
  - Signed out, everything stays on the device. Signing in takes the cloud's history and
    finished books as they are (completions made while signed out are not uploaded).
- **Per-book reading time fallback table (`BOOK_READ_MINUTES`):**
  - Generated from the committed NCV Bible text (`public/bible/NCV/{bookId}/{chapter}.json`) at
    225 words per minute by `scripts/compute-read-minutes.mts` and verified in
    `scripts/test-accurate-numbers.mts`.
- **The reader reserves space for its action bar** (`src/lib/readerLayout.ts`). The bar is a
  flex sibling of the scroller, so revealing it shortens the scroller. Nothing moves (shrinking
  a scroller RAISES max scrollTop), but the bottom strip becomes bar instead of text — so the
  tail below the last verse is kept >= bar height + scroll-end slop, proved for every safe-area
  inset by `scripts/test-tap-guard.mts`. Do not "fix" this by scrolling the text out of the
  way instead; that is a visible ~100px jump and fights iOS momentum scrolling.
- **There is an ErrorBoundary now** (`src/components/ErrorBoundary.tsx`), around each lazy
  `Suspense` in App.tsx and the whole tree in main.tsx. React unmounts everything on an
  uncaught render error, so before this a lazy chunk deleted by a deploy was a white screen
  with no way back. A stale chunk self-heals: `src/lib/chunkRecovery.ts` reloads once per tab
  session (a loop is worse than the error), re-armed 10s after a good boot. Do NOT call
  `preventDefault()` on `vite:preloadError` — that makes Vite continue, so the import resolves
  `undefined` and the failure resurfaces as an unrecognisable `Cannot read properties of
  undefined`; `scripts/test-chunk-recovery.mts` asserts it stays out.
- **Full-bleed modals must guard their own close buttons.** A backdrop tap guard only covers the
  backdrop, which assumes the iOS ghost click lands there. That holds for an `inset-4` modal;
  it does not for the reader or sprint sheet, which are `fixed inset-0` on a phone — the ghost
  click lands *inside* the window, on whatever was under the tap. Those use `useTapGuard` on
  every handler that closes the modal or moves progress. `scripts/test-tap-guard.mts` detects
  full-bleed modals from their container class, so a new one that forgets fails the suite.
- **The daily proverb and devotional reader use the Bible reader's layout** (`ProverbModal.tsx`,
  `DevotionalReaderModal.tsx`): full-bleed on a phone, header padded with
  `env(safe-area-inset-top)`, text in the reader's centered `max-w-[680px]` column and type,
  scroller tail padded for the home indicator. Both were `inset-4` cards with a plain `py-6`
  header, and in the home-screen app (`black-translucent` status bar) the title and Done button
  sat under the clock and Dynamic Island — "off-centered, top cut off." Any new overlay needs
  the same top padding; a 16px inset does not clear the status bar. The devotional's Done
  button sits at the end of the reading, not in a permanent bottom bar (same reasoning as the
  reader's action bar). Its heading is the day's own title (My Utmost, Insight); titles that
  are just a date (Morning & Evening, Streams) are skipped since the header shows the date.
- **Weather never asks for location on launch** (`resolveWeatherLocation` in
  `src/lib/weather.ts`). The location is saved once (localStorage `dl_weather_location_v1`,
  migrated from the old IndexedDB `weather-coords`) with **no expiry**; the browser is asked
  only on the very first run or when the user taps the weather. The old code re-requested
  geolocation whenever the coords were over an hour old, and an iOS home-screen app forgets
  the grant every time it closes — so it prompted on nearly every open. Do not add an age
  limit or a launch/visibility-time geolocation call back; `scripts/test-weather-location.mts`
  fails if you do.
- **Two looks, picked in Settings → Theme (Dec 2026).** "Full blue" (default) and "Blackout", each
  with a light and a dark side: `settings.style` (`'blue' | 'blackout'`, device-local like
  `bibleVersion`, never synced: the Firestore rules allow no such key) becomes `data-style` on
  `<html>`, next to the `.dark`/`.light` class. ALL colours, corner sizes and lettering live in
  `src/index.css` as tokens; a component names a surface (`.sf`, plus `.sf-hot` for the one to act on
  next, `.sf-today`, `.sf-line`, `.sf-done`) and `.btn`/`.field`/`.display`, never a colour or a
  style, so a third look is one more block of tokens. The Settings previews nest `data-style`, which
  is why the tokens are also declared on `[data-style="blue"]`. A surface's own variables are
  `--s-*`; `bg-brand`/`text-on-brand` are fills, `text-accent` is the readable text version.
  Labels are sentence case: no small tracked capitals. Bible and devotional text is always Source
  Serif 4. Fonts are bundled (`@fontsource-variable/*`, Latin files precached), so nothing is loaded
  from Google. This replaced the "Typography" setting.
- **A book name beside a huge chapter number is `BigTitle`** (`.fit` in `index.css`): both sizes come
  from the card's width and the name's length, so "1 Corinthians 16" fits a 320px phone. If a
  display font or its spacing changes, re-measure `--char-em`/`--digit-em` against every book.
- **The dashboard's phone order is set with `order-*`** (`src/components/Dashboard.tsx`,
  cards in `src/components/DashboardCards.tsx`). Below `lg` the page is one column: today's proverb
  (`order-1`, always first because it doubles as the date, Proverbs 30 on the 30th; it stays full
  size and says "Read today" once read), the Today card (`order-2`: day number, parts read
  today, streak with the last 7 days, minutes read today, whole-Bible progress, the text check,
  Full Plan and the 24-hour sprint), Resume Reading (`order-3`), the reading parts (`order-4`: the
  first unread one is `.sf-hot`, parts read today are `.sf-done` and sort last), finished parts
  as one slim row each (`order-5`; tapping opens the part's Full Plan), then the devotionals last
  (`order-6`, with a check on any read today). On desktop the left column holds the proverb,
  Today, Resume and devotionals, the right column the parts. The two column wrappers are
  `display: contents` below `lg`, so a new block needs its own `order-*` plus `lg:order-none`, or
  on a phone it lands at order 0, above everything.
- **The daily proverb has no journal** (removed Oct 2026: never used). It ends with "Done reading",
  which also logs the read (so a chapter that fits without scrolling still counts); the header ✓
  only closes. Settings shows the Journals tab only while old entries exist (read, export, delete).
