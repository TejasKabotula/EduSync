import axios from 'axios';
import dotenv from 'dotenv';
dotenv.config();

const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;
const YOUTUBE_TIMEOUT_MS = 5000;
const MAX_RESULTS = 25;

// Parse ISO 8601 duration to minutes
const parseISODurationToMinutes = (durationText) => {
    if (!durationText) return 0;
    const match = durationText.match(/PT(\d+H)?(\d+M)?(\d+S)?/);
    if (!match) return 0;

    const hours = (parseInt(match[1]) || 0);
    const minutes = (parseInt(match[2]) || 0);
    const seconds = (parseInt(match[3]) || 0);

    return hours * 60 + minutes + Math.round(seconds / 60);
};

export const fetchYouTubeCandidates = async (query) => {
    if (!YOUTUBE_API_KEY || YOUTUBE_API_KEY.includes('your_youtube_api_key')) {
        console.log(JSON.stringify({ level: 'warn', service: 'youtubeService', event: 'missing_api_key' }));
        return [];
    }

    try {
        // Step 1: Search API
        const searchRes = await axios.get('https://www.googleapis.com/youtube/v3/search', {
            params: {
                part: 'snippet',
                q: query + ' tutorial explanation',
                type: 'video',
                maxResults: MAX_RESULTS,
                relevanceLanguage: 'en',
                key: YOUTUBE_API_KEY
            },
            timeout: YOUTUBE_TIMEOUT_MS
        });

        const items = searchRes.data.items || [];
        if (items.length === 0) return [];

        const videoIds = items.map(item => item.id.videoId).join(',');

        // Step 2: Videos API (for stats and duration)
        const videoRes = await axios.get('https://www.googleapis.com/youtube/v3/videos', {
            params: {
                part: 'snippet,contentDetails,statistics',
                id: videoIds,
                key: YOUTUBE_API_KEY
            },
            timeout: YOUTUBE_TIMEOUT_MS
        });

        const candidates = (videoRes.data.items || []).map(vid => ({
            videoId: vid.id,
            title: vid.snippet.title,
            description: vid.snippet.description,
            channelTitle: vid.snippet.channelTitle,
            viewCount: parseInt(vid.statistics.viewCount) || 0,
            likeCount: parseInt(vid.statistics.likeCount) || 0,
            durationMinutes: parseISODurationToMinutes(vid.contentDetails.duration),
            publishedAt: vid.snippet.publishedAt
        }));

        console.log(JSON.stringify({
            level: 'info',
            service: 'youtubeService',
            event: 'youtube_fetch_success',
            query,
            count: candidates.length
        }));

        return candidates;

    } catch (error) {
        console.log(JSON.stringify({
            level: 'warn',
            service: 'youtubeService',
            event: 'youtube_fetch_failed',
            query,
            error: error.message,
            status: error.response?.status
        }));
        return [];
    }
};
