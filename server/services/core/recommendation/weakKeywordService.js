/**
 * extracts meaningful weak topics from incorrectAnswers array.
 * Pure data transformation, deterministic, no external calls.
 */

export const extractWeakKeywords = (incorrectAnswers) => {
    if (!incorrectAnswers || !Array.isArray(incorrectAnswers)) {
        return [];
    }

    const topics = incorrectAnswers
        .map(q => q.topicTag)
        .filter(tag => tag != null && tag.trim() !== '')
        .map(tag => tag.toLowerCase().trim());

    // Deduplicate
    return [...new Set(topics)];
};
