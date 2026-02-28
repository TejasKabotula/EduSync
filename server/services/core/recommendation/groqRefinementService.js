import { chatCompletion } from '../../ai/groqClient.js';

const REFINE_TIMEOUT_MS = 5000;

/**
 * Improve YouTube search queries from raw topics.
 * Returns array of { topic, refinedQuery }
 */
export const refineTopicsWithGroq = async (weakTopics) => {
    if (!weakTopics || weakTopics.length === 0) return [];

    const refinedResults = [];

    // We can process them in parallel to save time, given the 10s total timeout requirement.
    const promises = weakTopics.map(async (topic) => {
        try {
            const prompt = `Convert this academic topic into a highly effective YouTube search query for an educational tutorial. Return ONLY the search query string, nothing else. Topic: "${topic}"`;

            // Timeout wrapper
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Groq refinement timeout')), REFINE_TIMEOUT_MS)
            );

            const aiCall = chatCompletion({
                messages: [{ role: 'user', content: prompt }],
                model: 'llama-3.3-70b-versatile',
                temperature: 0.3,
                maxTokens: 50,
                jsonMode: false,
                requestType: 'query_refinement',
            });

            const refinedQueryRaw = await Promise.race([aiCall, timeoutPromise]);

            let refinedQuery = refinedQueryRaw?.trim();
            // Fallback if AI returned empty or too long
            if (!refinedQuery || refinedQuery.length > 100) {
                refinedQuery = topic;
            }

            refinedResults.push({ topic, refinedQuery });

        } catch (error) {
            console.log(JSON.stringify({
                level: 'warn',
                service: 'groqRefinementService',
                event: 'refinement_failed_fallback',
                topic,
                error: error.message
            }));
            // Fallback to original topic
            refinedResults.push({ topic, refinedQuery: topic });
        }
    });

    await Promise.allSettled(promises);
    return refinedResults;
};
