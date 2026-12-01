const {
    LEETCODE_DAILY_QUERY,
    utcDateKey,
    sanitizeLeetCodeProblemUrl,
    normalizeLeetCodeDifficulty,
    parseLeetCodeDailyResponse,
    isDailyCacheFresh,
    pruneDailySolvedMap,
    computeDailyStreak
} = require('../leetcode-utils.js');

describe('leetcode-utils', () => {
    describe('utcDateKey', () => {
        test('formats UTC date as YYYY-MM-DD', () => {
            const d = new Date('2026-12-01T23:45:00.000Z');
            expect(utcDateKey(d)).toBe('2026-12-01');
        });

        test('returns empty string for invalid date', () => {
            expect(utcDateKey(new Date('invalid'))).toBe('');
        });
    });

    describe('sanitizeLeetCodeProblemUrl', () => {
        test('accepts relative /problems/ links', () => {
            expect(sanitizeLeetCodeProblemUrl('/problems/two-sum/', 'two-sum'))
                .toBe('https://leetcode.com/problems/two-sum/');
        });

        test('falls back to titleSlug when link is unsafe or missing', () => {
            expect(sanitizeLeetCodeProblemUrl('javascript:alert(1)', 'valid-slug'))
                .toBe('https://leetcode.com/problems/valid-slug/');
            expect(sanitizeLeetCodeProblemUrl('https://evil.com/phish', 'two-sum'))
                .toBe('https://leetcode.com/problems/two-sum/');
        });

        test('falls back to problemset when both are missing', () => {
            expect(sanitizeLeetCodeProblemUrl('', '')).toBe('https://leetcode.com/problemset/');
        });
    });

    describe('normalizeLeetCodeDifficulty', () => {
        test('normalizes known difficulties case-insensitively', () => {
            expect(normalizeLeetCodeDifficulty('easy')).toBe('Easy');
            expect(normalizeLeetCodeDifficulty('MEDIUM')).toBe('Medium');
            expect(normalizeLeetCodeDifficulty('Hard')).toBe('Hard');
        });

        test('returns Unknown for unrecognized values', () => {
            expect(normalizeLeetCodeDifficulty('')).toBe('Unknown');
            expect(normalizeLeetCodeDifficulty('Extreme')).toBe('Unknown');
        });
    });

    describe('parseLeetCodeDailyResponse', () => {
        test('parses valid GraphQL daily problem response', () => {
            const payload = {
                data: {
                    activeDailyCodingChallengeQuestion: {
                        date: '2026-12-01',
                        link: '/problems/two-sum/',
                        question: {
                            frontendQuestionId: '1',
                            title: 'Two Sum',
                            titleSlug: 'two-sum',
                            difficulty: 'Easy',
                            topicTags: [
                                { name: 'Array', slug: 'array' },
                                { name: 'Hash Table', slug: 'hash-table' },
                                { name: 'Math', slug: 'math' },
                                { name: 'Greedy', slug: 'greedy' },
                                { name: 'Extra', slug: 'extra' }
                            ]
                        }
                    }
                }
            };

            expect(parseLeetCodeDailyResponse(payload)).toEqual({
                date: '2026-12-01',
                id: '1',
                title: 'Two Sum',
                titleSlug: 'two-sum',
                url: 'https://leetcode.com/problems/two-sum/',
                difficulty: 'Easy',
                tags: ['Array', 'Hash Table', 'Math', 'Greedy']
            });
        });

        test('returns null for malformed or missing responses', () => {
            expect(parseLeetCodeDailyResponse(null)).toBeNull();
            expect(parseLeetCodeDailyResponse({ data: {} })).toBeNull();
            expect(parseLeetCodeDailyResponse({
                data: { activeDailyCodingChallengeQuestion: { question: { title: '' } } }
            })).toBeNull();
        });
    });

    describe('isDailyCacheFresh', () => {
        test('returns true when cache matches today UTC date and TTL', () => {
            const now = Date.parse('2026-12-01T12:00:00Z');
            expect(isDailyCacheFresh({
                date: '2026-12-01',
                fetchedAt: now - 60 * 1000
            }, now)).toBe(true);
        });

        test('returns false when date rolled over or TTL expired', () => {
            const now = Date.parse('2026-12-02T00:05:00Z');
            expect(isDailyCacheFresh({
                date: '2026-12-01',
                fetchedAt: now - 10 * 60 * 1000
            }, now)).toBe(false);

            expect(isDailyCacheFresh({
                date: '2026-12-02',
                fetchedAt: now - 7 * 60 * 60 * 1000
            }, now)).toBe(false);
        });
    });

    describe('pruneDailySolvedMap', () => {
        test('removes entries older than maxDays and invalid keys', () => {
            const now = Date.parse('2026-12-01T10:00:00Z');
            const pruned = pruneDailySolvedMap({
                '2026-12-01': { solved: true },
                '2026-11-15': { solved: true },
                '2026-08-01': { solved: true },
                'bad-key': { solved: true },
                '2026-11-30': false
            }, 60, now);

            expect(Object.keys(pruned)).toEqual(['2026-12-01', '2026-11-15']);
        });
    });

    describe('computeDailyStreak', () => {
        test('counts consecutive days including today when today is solved', () => {
            const map = {
                '2026-11-29': true,
                '2026-11-30': true,
                '2026-12-01': true
            };
            expect(computeDailyStreak(map, '2026-12-01')).toBe(3);
        });

        test('preserves streak ending yesterday if today is not solved yet', () => {
            const map = {
                '2026-11-28': true,
                '2026-11-29': true,
                '2026-11-30': true
            };
            expect(computeDailyStreak(map, '2026-12-01')).toBe(3);
        });

        test('returns 0 when neither today nor yesterday is solved', () => {
            expect(computeDailyStreak({ '2026-11-20': true }, '2026-12-01')).toBe(0);
            expect(computeDailyStreak({}, '2026-12-01')).toBe(0);
        });
    });

    test('exports non-empty GraphQL daily query', () => {
        expect(LEETCODE_DAILY_QUERY).toContain('activeDailyCodingChallengeQuestion');
    });
});
