/**
 * FocusForces — LeetCode Daily Utilities
 *
 * Pure helper functions for fetching, validating, caching, and tracking
 * the daily LeetCode coding challenge.
 * Shared between popup.js and Jest test suites via CommonJS exports.
 */

const LEETCODE_DAILY_QUERY = `
query questionOfToday {
  activeDailyCodingChallengeQuestion {
    date
    link
    question {
      frontendQuestionId: questionFrontendId
      title
      titleSlug
      difficulty
      topicTags {
        name
        slug
      }
    }
  }
}`.trim();

const LEETCODE_DAILY_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const LEETCODE_SOLVED_RETENTION_DAYS = 60;

/**
 * Return the UTC calendar day key (YYYY-MM-DD) used by LeetCode Daily.
 *
 * @param {Date|number} [input]
 * @returns {string}
 */
function utcDateKey(input = new Date()) {
    const d = input instanceof Date ? input : new Date(input);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
}

/**
 * Build a safe https://leetcode.com/problems/... URL from API fields.
 *
 * @param {string} [link]
 * @param {string} [titleSlug]
 * @returns {string}
 */
function sanitizeLeetCodeProblemUrl(link, titleSlug) {
    const rawLink = String(link || '').trim();
    if (rawLink.startsWith('/problems/')) {
        const cleanPath = rawLink.replace(/[^a-zA-Z0-9/_-]/g, '');
        if (cleanPath.startsWith('/problems/') && cleanPath.length > '/problems/'.length) {
            return `https://leetcode.com${cleanPath}`;
        }
    }

    const slug = String(titleSlug || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (slug) {
        return `https://leetcode.com/problems/${encodeURIComponent(slug)}/`;
    }

    return 'https://leetcode.com/problemset/';
}

/**
 * Normalize difficulty string into one of Easy | Medium | Hard | Unknown.
 *
 * @param {string} difficulty
 * @returns {'Easy'|'Medium'|'Hard'|'Unknown'}
 */
function normalizeLeetCodeDifficulty(difficulty) {
    const val = String(difficulty || '').trim().toLowerCase();
    if (val === 'easy') return 'Easy';
    if (val === 'medium') return 'Medium';
    if (val === 'hard') return 'Hard';
    return 'Unknown';
}

/**
 * Parse and validate a LeetCode GraphQL response for the daily problem.
 *
 * @param {object|null|undefined} payload
 * @returns {{
 *   date: string,
 *   id: string,
 *   title: string,
 *   titleSlug: string,
 *   url: string,
 *   difficulty: 'Easy'|'Medium'|'Hard'|'Unknown',
 *   tags: string[]
 * }|null}
 */
function parseLeetCodeDailyResponse(payload) {
    const challenge = payload?.data?.activeDailyCodingChallengeQuestion;
    const q = challenge?.question;
    if (!challenge || !q || typeof q !== 'object') return null;

    const title = String(q.title || '').trim();
    const titleSlug = String(q.titleSlug || '').trim();
    if (!title || !titleSlug) return null;

    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(challenge.date || ''))
        ? String(challenge.date)
        : utcDateKey();

    const id = String(q.frontendQuestionId || '').trim();
    const url = sanitizeLeetCodeProblemUrl(challenge.link, titleSlug);
    const difficulty = normalizeLeetCodeDifficulty(q.difficulty);
    const tags = Array.isArray(q.topicTags)
        ? q.topicTags
            .map(t => String(t?.name || '').trim())
            .filter(Boolean)
            .slice(0, 4)
        : [];

    return {
        date,
        id,
        title,
        titleSlug,
        url,
        difficulty,
        tags
    };
}

/**
 * Check whether a cached daily problem matches today's UTC date and TTL.
 *
 * @param {object|null|undefined} cache
 * @param {number} [nowMs]
 * @param {number} [ttlMs]
 * @returns {boolean}
 */
function isDailyCacheFresh(cache, nowMs = Date.now(), ttlMs = LEETCODE_DAILY_CACHE_TTL_MS) {
    if (!cache || typeof cache !== 'object') return false;
    const today = utcDateKey(nowMs);
    if (!today || cache.date !== today) return false;
    if (!Number.isFinite(cache.fetchedAt)) return false;
    return (nowMs - cache.fetchedAt) >= 0 && (nowMs - cache.fetchedAt) < ttlMs;
}

/**
 * Prune solved daily records older than maxDays UTC days.
 *
 * @param {Record<string, object|boolean>} solvedMap
 * @param {number} [maxDays]
 * @param {number} [nowMs]
 * @returns {Record<string, object|boolean>}
 */
function pruneDailySolvedMap(solvedMap, maxDays = LEETCODE_SOLVED_RETENTION_DAYS, nowMs = Date.now()) {
    if (!solvedMap || typeof solvedMap !== 'object' || Array.isArray(solvedMap)) return {};
    const cutoffMs = nowMs - maxDays * 24 * 60 * 60 * 1000;
    const cutoffKey = utcDateKey(cutoffMs);
    const next = {};

    for (const [dateKey, entry] of Object.entries(solvedMap)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
        if (!entry) continue;
        if (cutoffKey && dateKey < cutoffKey) continue;
        next[dateKey] = entry;
    }
    return next;
}

/**
 * Compute the current consecutive UTC-day solved streak.
 * If today is not yet solved, counts consecutive days ending yesterday.
 *
 * @param {Record<string, object|boolean>} solvedMap
 * @param {string} [todayKey]
 * @returns {number}
 */
function computeDailyStreak(solvedMap, todayKey = utcDateKey()) {
    if (!solvedMap || typeof solvedMap !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(todayKey)) {
        return 0;
    }

    const shiftDay = (dateKey, deltaDays) => {
        const [y, m, d] = dateKey.split('-').map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
        return utcDateKey(dt);
    };

    let cursor = solvedMap[todayKey] ? todayKey : shiftDay(todayKey, -1);
    let streak = 0;
    while (solvedMap[cursor]) {
        streak += 1;
        cursor = shiftDay(cursor, -1);
    }
    return streak;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        LEETCODE_DAILY_QUERY,
        LEETCODE_DAILY_CACHE_TTL_MS,
        LEETCODE_SOLVED_RETENTION_DAYS,
        utcDateKey,
        sanitizeLeetCodeProblemUrl,
        normalizeLeetCodeDifficulty,
        parseLeetCodeDailyResponse,
        isDailyCacheFresh,
        pruneDailySolvedMap,
        computeDailyStreak
    };
}
