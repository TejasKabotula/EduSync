import { extractWeakKeywords } from './weakKeywordService.js';
import { refineTopicsWithGroq } from './groqRefinementService.js';
import { fetchYouTubeCandidates } from './youtubeService.js';

/**
 * Future ML Hook Pattern
 * Right now this just returns candidates unchanged.
 * Later, this can do feature extraction and inference from a local Python API
 * or loaded model to rank the candidates.
 */
const applyRankingLayer = async (candidates, context) => {
    const { riskLevel } = context;
    if (!candidates || candidates.length === 0) return [];

    // Fallback if no risk level
    const risk = riskLevel || 'MEDIUM';

    // Filter and score based on Risk-Based Content Depth Strategy
    const scoredCandidates = candidates.map(vid => {
        let score = 0;
        const duration = vid.durationMinutes || 0;

        // Base engagement scoring
        if (vid.viewCount > 100000) score += 10;
        else if (vid.viewCount > 10000) score += 5;

        let isGoodLength = false;

        if (risk === 'LOW') {
            // LOW: Quick revision -> Short videos (10-20 min)
            isGoodLength = (duration >= 5 && duration <= 25);
            if (duration >= 10 && duration <= 20) score += 50; // Perfect length
            else if (isGoodLength) score += 20; // Acceptable length
        } else if (risk === 'MEDIUM') {
            // MEDIUM: Structured explanation -> Medium videos (20-45 min)
            isGoodLength = (duration >= 15 && duration <= 50);
            if (duration >= 20 && duration <= 45) score += 50;
            else if (isGoodLength) score += 20;
        } else {
            // HIGH: Deep + prerequisite reinforcement -> Combination/Deep (>= 30 min)
            isGoodLength = (duration >= 25);
            if (duration >= 30 && duration <= 90) score += 50;
            else if (duration > 90) score += 30; // Very deep
            else if (isGoodLength) score += 10;
        }

        // Penalty for extremely short or extremely long videos not fitting the profile
        if (!isGoodLength) score -= 50;

        return { ...vid, rankScore: score };
    });

    // 1. Filter out videos that completely missed the mark (negative scores) unless we have very few
    let filtered = scoredCandidates.filter(vid => vid.rankScore >= 0);
    if (filtered.length === 0) {
        // Fallback: just return the top engaged ones if all failed length criteria
        filtered = scoredCandidates;
    }

    // 2. Sort descending by rankScore
    filtered.sort((a, b) => b.rankScore - a.rankScore);

    // 3. Remove rankScore from final output to keep contract clean, return top 5
    return filtered.slice(0, 5).map(({ rankScore, ...rest }) => rest);
};

export const orchestrateRecommendations = async ({ incorrectAnswers, studentId, riskLevel }) => {
    try {
        const start = Date.now();

        // 1. Extract and normalize
        const weakTopics = extractWeakKeywords(incorrectAnswers);
        if (weakTopics.length === 0) return [];

        // 2. Refine with Groq
        const refinedTopics = await refineTopicsWithGroq(weakTopics);

        // 3. Fetch YouTube Candidates
        const recommendations = [];

        // We can do this in parallel per topic
        const promises = refinedTopics.map(async ({ topic, refinedQuery }) => {
            try {
                let candidates = await fetchYouTubeCandidates(refinedQuery);

                // 4. ML Ranking
                candidates = await applyRankingLayer(candidates, { studentId, riskLevel });

                recommendations.push({
                    topic,
                    refinedQuery,
                    videos: candidates
                });
            } catch (err) {
                // Ignore failure for one topic to preserve rest
            }
        });

        await Promise.allSettled(promises);

        const duration = Date.now() - start;
        console.log(JSON.stringify({
            level: 'info',
            service: 'recommendationOrchestrator',
            event: 'orchestration_complete',
            studentId,
            topicCount: weakTopics.length,
            durationMs: duration
        }));

        return recommendations;
    } catch (error) {
        console.log(JSON.stringify({
            level: 'error',
            service: 'recommendationOrchestrator',
            event: 'orchestration_fatal_failure',
            studentId,
            error: error.message
        }));
        // Graceful degradation: never throw upstream
        return [];
    }
};
