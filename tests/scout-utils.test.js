const {
    RANK_TIERS,
    resolveRankTier,
    TAG_CATEGORIES,
    categorizeTag,
    parseCodeforcesProblemPath,
    classifyProblemSource,
    classifyDomTag,
    extractScoutDataFromApiProblem
} = require('../scout-utils.js');

describe('scout-utils', () => {
    describe('resolveRankTier', () => {
        test('resolves Newbie for rating < 1200', () => {
            const tier = resolveRankTier(800);
            expect(tier.tier).toBe('newbie');
            expect(tier.name).toBe('Newbie');
            expect(tier.color).toBe('#808080');
        });

        test('resolves Pupil for 1200-1399', () => {
            const tier = resolveRankTier(1250);
            expect(tier.tier).toBe('pupil');
            expect(tier.name).toBe('Pupil');
        });

        test('resolves Specialist for 1400-1599', () => {
            const tier = resolveRankTier(1500);
            expect(tier.tier).toBe('specialist');
        });

        test('resolves Expert for 1600-1899', () => {
            const tier = resolveRankTier(1700);
            expect(tier.tier).toBe('expert');
            expect(tier.color).toBe('#2563eb');
        });

        test('resolves Candidate Master for 1900-2099', () => {
            const tier = resolveRankTier(1950);
            expect(tier.tier).toBe('candidate_master');
        });

        test('resolves Master for 2100-2299', () => {
            const tier = resolveRankTier(2200);
            expect(tier.tier).toBe('master');
        });

        test('resolves Grandmaster for 2400+', () => {
            const tier = resolveRankTier(2500);
            expect(tier.tier).toBe('grandmaster');
            expect(tier.color).toBe('#ef4444');
        });

        test('handles string input with * prefix', () => {
            const tier = resolveRankTier('*1600');
            expect(tier.tier).toBe('expert');
            expect(tier.rating).toBe(1600);
        });

        test('returns null for invalid or zero ratings', () => {
            expect(resolveRankTier(0)).toBeNull();
            expect(resolveRankTier(-100)).toBeNull();
            expect(resolveRankTier('invalid')).toBeNull();
        });
    });

    describe('categorizeTag', () => {
        test('categorizes dp as algorithm', () => {
            const cat = categorizeTag('dp');
            expect(cat.category).toBe('algorithm');
            expect(cat.label).toBe('Algorithm');
        });

        test('categorizes data structures as data_structure', () => {
            const cat = categorizeTag('trees');
            expect(cat.category).toBe('data_structure');
            expect(cat.label).toBe('Data Structure');
        });

        test('categorizes number theory as math', () => {
            const cat = categorizeTag('number theory');
            expect(cat.category).toBe('math');
            expect(cat.label).toBe('Math & Logic');
        });

        test('falls back to general for unclassified tags', () => {
            const cat = categorizeTag('custom tag');
            expect(cat.category).toBe('general');
        });
    });

    describe('parseCodeforcesProblemPath', () => {
        test('parses contest problem URL', () => {
            const res = parseCodeforcesProblemPath('/contest/2024/problem/A');
            expect(res.contestId).toBe('2024');
            expect(res.index).toBe('A');
            expect(res.isGym).toBe(false);
        });

        test('parses problemset problem URL', () => {
            const res = parseCodeforcesProblemPath('/problemset/problem/1900/B1');
            expect(res.contestId).toBe('1900');
            expect(res.index).toBe('B1');
        });

        test('parses gym problem URL', () => {
            const res = parseCodeforcesProblemPath('/gym/104000/problem/F');
            expect(res.contestId).toBe('104000');
            expect(res.index).toBe('F');
            expect(res.isGym).toBe(true);
        });

        test('returns nulls for non-problem URLs', () => {
            const res = parseCodeforcesProblemPath('/contests');
            expect(res.contestId).toBeNull();
            expect(res.index).toBeNull();
        });
    });

    describe('classifyProblemSource', () => {
        test('allows standings and problemset fallback for contest and problemset URLs', () => {
            expect(classifyProblemSource('/contest/2024/problem/A')).toEqual({
                contestId: 2024,
                index: 'A',
                kind: 'contest',
                canQueryStandings: true,
                canFallbackToProblemset: true
            });
            expect(classifyProblemSource('/problemset/problem/1900/b1')).toEqual({
                contestId: 1900,
                index: 'B1',
                kind: 'problemset',
                canQueryStandings: true,
                canFallbackToProblemset: true
            });
        });

        test('disables problemset fallback for gym and group contests', () => {
            expect(classifyProblemSource('/gym/104000/problem/F')).toEqual({
                contestId: 104000,
                index: 'F',
                kind: 'gym',
                canQueryStandings: true,
                canFallbackToProblemset: false
            });
            expect(classifyProblemSource('/group/abc123/contest/456/problem/C')).toEqual({
                contestId: 456,
                index: 'C',
                kind: 'group',
                canQueryStandings: true,
                canFallbackToProblemset: false
            });
        });

        test('disables public API queries for edu and acmsguru routes', () => {
            expect(classifyProblemSource('/edu/course/2/lesson/1/1/practice/contest/269100/problem/A')).toEqual({
                contestId: 269100,
                index: 'A',
                kind: 'edu',
                canQueryStandings: false,
                canFallbackToProblemset: false
            });
            expect(classifyProblemSource('/problemsets/acmsguru/problem/99999/100')).toEqual({
                contestId: null,
                index: '100',
                kind: 'acmsguru',
                canQueryStandings: false,
                canFallbackToProblemset: false
            });
        });

        test('returns non-queryable metadata for unrelated paths', () => {
            expect(classifyProblemSource('/contests')).toEqual({
                contestId: null,
                index: null,
                kind: 'other',
                canQueryStandings: false,
                canFallbackToProblemset: false
            });
        });
    });

    describe('classifyDomTag', () => {
        test('recognizes numeric difficulty tags with or without title', () => {
            const withTitle = classifyDomTag('*1600', 'Difficulty');
            expect(withTitle.kind).toBe('rating');
            expect(withTitle.rating).toBe(1600);

            const withoutTitle = classifyDomTag('*1900', '');
            expect(withoutTitle.kind).toBe('rating');
            expect(withoutTitle.rating).toBe(1900);
        });

        test('treats *special as a topic tag instead of a rating', () => {
            expect(classifyDomTag('*special', '')).toEqual({ kind: 'topic', tag: '*special' });
            expect(classifyDomTag('*special', 'Special problem')).toEqual({ kind: 'topic', tag: '*special' });
        });

        test('ignores empty tags and invalid zero ratings', () => {
            expect(classifyDomTag('   ', '')).toEqual({ kind: 'ignore' });
            expect(classifyDomTag('*0', 'Difficulty')).toEqual({ kind: 'ignore' });
        });
    });

    describe('extractScoutDataFromApiProblem', () => {
        test('extracts tags and rating when both exist', () => {
            const res = extractScoutDataFromApiProblem(
                { contestId: 2024, index: 'A', tags: ['dp', 'greedy'], rating: 1500 },
                2024,
                'A'
            );
            expect(res).toEqual({
                tags: ['dp', 'greedy'],
                rating: 1500,
                hasTopics: true,
                hasRating: true
            });
        });

        test('handles live or unrated problems with empty tags and no rating', () => {
            const res = extractScoutDataFromApiProblem(
                { contestId: 2050, index: 'A', tags: [] },
                2050,
                'A'
            );
            expect(res).toEqual({
                tags: [],
                rating: null,
                hasTopics: false,
                hasRating: false
            });
        });

        test('supports problems that only have tags or only have rating', () => {
            expect(extractScoutDataFromApiProblem(
                { contestId: 104000, index: 'B', tags: ['graphs'] },
                104000,
                'B'
            )).toEqual({
                tags: ['graphs'],
                rating: null,
                hasTopics: true,
                hasRating: false
            });

            expect(extractScoutDataFromApiProblem(
                { contestId: 2024, index: 'C', tags: [], rating: 1800 },
                2024,
                'C'
            )).toEqual({
                tags: [],
                rating: 1800,
                hasTopics: false,
                hasRating: true
            });
        });

        test('rejects null, invalid ratings, or mismatched contest/index', () => {
            expect(extractScoutDataFromApiProblem(null, 2024, 'A')).toEqual({
                tags: [],
                rating: null,
                hasTopics: false,
                hasRating: false
            });
            expect(extractScoutDataFromApiProblem(
                { contestId: 1, index: 'A', tags: ['math'], rating: 800 },
                2024,
                'A'
            )).toEqual({
                tags: [],
                rating: null,
                hasTopics: false,
                hasRating: false
            });
            expect(extractScoutDataFromApiProblem(
                { contestId: 2024, index: 'A', tags: ['  '], rating: 0 },
                2024,
                'A'
            )).toEqual({
                tags: [],
                rating: null,
                hasTopics: false,
                hasRating: false
            });
        });
    });
});
