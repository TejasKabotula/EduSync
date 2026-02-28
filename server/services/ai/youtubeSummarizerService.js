import { execFile } from 'child_process';
import { readFile, unlink } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { chatCompletion, safeParseJSON, trimToTokenLimit, estimateTokens } from './groqClient.js';
import { buildYoutubeSummaryPrompt } from './promptTemplates.js';

// ─── Constants ────────────────────────────────────────────────────
const YOUTUBE_URL_REGEX = /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)[\w-]{11}/;
const YT_DLP_TIMEOUT_MS = 30_000; // 30 seconds max for transcript fetch

// ─── Extract Video ID ─────────────────────────────────────────────
const extractVideoId = (url) => {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=)([\w-]{11})/,
    /(?:youtu\.be\/)([\w-]{11})/,
    /(?:youtube\.com\/embed\/)([\w-]{11})/,
    /(?:youtube\.com\/v\/)([\w-]{11})/,
    /(?:youtube\.com\/shorts\/)([\w-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
};

// ─── Validate YouTube URL ─────────────────────────────────────────
const validateYoutubeUrl = (url) => {
  if (!url || typeof url !== 'string') {
    return { valid: false, error: 'URL is required' };
  }
  if (url.length > 200) {
    return { valid: false, error: 'URL is too long' };
  }
  if (!YOUTUBE_URL_REGEX.test(url)) {
    return { valid: false, error: 'Invalid YouTube URL format' };
  }
  const videoId = extractVideoId(url);
  if (!videoId) {
    return { valid: false, error: 'Could not extract video ID from URL' };
  }
  return { valid: true, videoId };
};

// ─── Fetch Transcript via yt-dlp ──────────────────────────────────
const fetchTranscriptWithYtDlp = (videoId) => {
  return new Promise((resolve, reject) => {
    const outTemplate = join(tmpdir(), `edusync_sub_${randomUUID()}`);
    const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const args = [
      '-m', 'yt_dlp',
      '--write-auto-sub',
      '--skip-download',
      '--sub-lang', 'en',
      '--sub-format', 'json3',
      '-o', outTemplate,
      videoUrl,
    ];

    const child = execFile('python', args, { timeout: YT_DLP_TIMEOUT_MS }, async (error, _stdout, stderr) => {
      const subFile = `${outTemplate}.en.json3`;

      if (error) {
        // Clean up on error
        try { await unlink(subFile); } catch {}
        const msg = error.code === 'ENOENT'
          ? 'yt-dlp is not installed. Please install it: pip3 install yt-dlp'
          : stderr?.includes('Video unavailable')
            ? 'Video not found or unavailable'
            : stderr?.includes('no subtitles')
              ? 'No captions available for this video'
              : 'Failed to fetch video transcript';
        return reject(Object.assign(new Error(msg), { statusCode: 422 }));
      }

      try {
        const raw = await readFile(subFile, 'utf8');
        const data = JSON.parse(raw);
        const events = data.events?.filter(e => e.segs) || [];
        const text = events
          .map(e => e.segs.map(s => s.utf8 || '').join(''))
          .join(' ')
          .replace(/\n/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        // Clean up temp file
        try { await unlink(subFile); } catch {}
        resolve(text);
      } catch (parseError) {
        try { await unlink(subFile); } catch {}
        reject(Object.assign(new Error('Failed to parse transcript data'), { statusCode: 422 }));
      }
    });
  });
};

// ─── Default Fallback Response ────────────────────────────────────
const FALLBACK_RESPONSE = {
  title: 'Summary Unavailable',
  summary: 'The AI was unable to generate a structured summary. Please try again.',
  keyConcepts: [],
  detailedNotes: [],
  practiceQuestions: [],
  timestamps: [],
};

// ─── Main Service Function ────────────────────────────────────────
export const summarizeYoutubeVideo = async ({ url, language = 'English', userId = 'unknown' }) => {
  // Step 1: Validate URL
  const validation = validateYoutubeUrl(url);
  if (!validation.valid) {
    throw Object.assign(new Error(validation.error), { statusCode: 400 });
  }

  // Step 2: Fetch transcript via yt-dlp
  let transcript;
  try {
    transcript = await fetchTranscriptWithYtDlp(validation.videoId);
  } catch (error) {
    if (error.statusCode) throw error;
    throw Object.assign(
      new Error('Failed to fetch video transcript. The video might not have captions enabled.'),
      { statusCode: 422 }
    );
  }

  // Step 3: Validate transcript
  if (!transcript || transcript.length < 50) {
    throw Object.assign(new Error('Transcript is too short or empty to summarize'), { statusCode: 422 });
  }

  // Step 4: Trim to token limit
  const trimmedTranscript = trimToTokenLimit(transcript);

  console.log(JSON.stringify({
    level: 'info',
    service: 'youtubeSummarizer',
    event: 'transcript_fetched',
    userId,
    videoId: validation.videoId,
    originalLength: transcript.length,
    trimmedLength: trimmedTranscript.length,
    estimatedTokens: estimateTokens(trimmedTranscript),
  }));

  // Step 5: Build prompt and call Groq
  const prompt = buildYoutubeSummaryPrompt({ transcript: trimmedTranscript, language });

  const rawResponse = await chatCompletion({
    messages: [
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user },
    ],
    temperature: 0.3,
    maxTokens: 4096,
    jsonMode: true,
    userId,
    requestType: 'youtube_summary',
  });

  // Step 6: Parse and validate response
  const parsed = safeParseJSON(rawResponse, null);
  if (!parsed || !parsed.summary) {
    console.error(JSON.stringify({
      level: 'error',
      service: 'youtubeSummarizer',
      event: 'invalid_ai_response',
      userId,
      rawPreview: rawResponse?.slice(0, 300),
    }));
    return { ...FALLBACK_RESPONSE, videoId: validation.videoId };
  }

  // Step 7: Normalize structure
  return {
    videoId: validation.videoId,
    title: parsed.title || 'Untitled Video Summary',
    summary: parsed.summary || '',
    keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts : [],
    detailedNotes: Array.isArray(parsed.detailedNotes) ? parsed.detailedNotes : [],
    practiceQuestions: Array.isArray(parsed.practiceQuestions) ? parsed.practiceQuestions : [],
    timestamps: Array.isArray(parsed.timestamps) ? parsed.timestamps : [],
  };
};
