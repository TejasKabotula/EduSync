# EDU SYNC AI: Recommendation Module Extension – Enterprise Architecture Specification

## 1️⃣ CONTEXT
EduSync AI is an already deployed MERN SaaS platform with:
- Role-based authentication (Student / Teacher / Admin)
- Groq-based AI quiz generator
- weakAreaDetector
- predictionEngine (risk level computation)
- assignmentEvaluator
- learningPathGenerator
- resourceRecommendationService
- YouTube summarizer
- Smart revision engine

The system is production-grade.

**This extension must:**
- Not modify existing scoring logic
- Not interfere with authentication
- Not break AI services
- Not introduce regression
- Not delay quiz submission
- Gracefully degrade on failure

## 2️⃣ CORE OBJECTIVE
Enhance the existing quiz submission flow to include:
After scoring and weak area detection:
1. Extract weak keywords
2. Refine them via Groq
3. Fetch candidate YouTube videos
4. Return structured recommendation payload
5. Preserve future ML ranking compatibility

## 3️⃣ DESIGN PRINCIPLES
This module must follow:

### 1. Isolation
All new logic must exist under:
`services/core/recommendation/`
No cross-service contamination.

### 2. Non-Blocking Design
Recommendation must not block:
- Quiz scoring
- DB writes
- Risk calculation
- Assignment evaluation

Quiz result must return even if:
- Groq fails
- YouTube fails
- Timeout occurs
- API quota exceeded

### 3. Graceful Degradation
If any step fails:
- Log error
- Fallback
- Return empty recommendations
- Never throw upstream

Controller must never see external API errors.

### 4. Future ML Insertability
Architecture must allow insertion of:
Feature Builder
↓
Pre-trained Ranking Model
↓
Top-K Selector

Without touching the controller again.

## 4️⃣ UPDATED SYSTEM FLOW

### Existing Flow:
```
POST /api/quiz/submit
    ↓
quiz.controller
    ↓
weakAreaDetector
    ↓
predictionEngine
    ↓
assignmentEvaluator
    ↓
Return result
```

### Extended Flow:
```
POST /api/quiz/submit
    ↓
quiz.controller
    ↓
weakAreaDetector
    ↓
predictionEngine
    ↓
assignmentEvaluator
    ↓
recommendationOrchestratorService  <-- NEW
    ↓
Return result + recommendations
```

## 5️⃣ SERVICE RESPONSIBILITY DESIGN

All logic should be cleanly separated into four micro-services.

### A. weakKeywordService
**Purpose:** Extract meaningful weak topics from incorrectAnswers array.
**Rules:**
- No AI, No external calls.  
- Pure data transformation, Deterministic, Idempotent.
**Input:** `incorrectAnswers` array
**Output:** Array of normalized topic strings
**Behavior:**
- Extract `topic` field from each answer
- Remove `null` strings
- Lowercase, Trim, Deduplicate

### B. groqRefinementService
**Purpose:** Improve YouTube search queries.
**Rules:**
- Must match existing Groq integration pattern.
- Must use timeout ≤ 5 seconds.
- Must limit tokens and log failures.
- Must fallback to original topic upon failure.
**Input:** Array of weak topics
**Output:** Array of objects: `{ topic, refinedQuery }`
**Failure Handling:** If Groq fails, return the raw topic as `refinedQuery`, log fallback, and continue pipeline.

### C. youtubeService
**Purpose:** Fetch structured video candidates.
**Responsibilities:**
- Call YouTube Search API (max 25 results)
- Extract `videoIds`
- Call YouTube Videos API for `statistics` and `contentDetails`
- Convert ISO 8601 duration to minutes
- Structure clean payload.
**Must Return Only:**
`videoId`, `title`, `description`, `channelTitle`, `viewCount`, `likeCount`, `durationMinutes`, `publishedAt`
*(No raw API response leakage.)*

**Failure Handling:** 
- If quota exceeded: Log, return empty array. 
- Timeout ≤ 5 seconds.

### D. recommendationOrchestratorService
This is the core coordination layer.
**Responsibilities:**
- Accept `incorrectAnswers`, `studentId`, `riskLevel`
- Extract weak topics using Service A
- Refine topics using Service B
- For each refined topic, fetch YouTube videos using Service C
- (Future) Apply ranking layer
- Return structured payload

**Must Catch All Errors:** Controller must never see Axios errors, Timeout errors, API quota errors, or Groq failures.

## 6️⃣ FUTURE ML RANKING LAYER DESIGN
Inside the orchestrator, define an internal hook:

```javascript
// Placeholder hook for ML Injection
const applyRankingLayer = (candidateVideos, context) => {
    // context includes: riskLevel, studentHistory, engagementSignals
    // Currently: Return candidateVideos unchanged
    // Later: Inject ML model inference here and return ranked + trimmed output
    return candidateVideos;
}
```
*Note for implementation: The controller must not change when the final ML model is added.*

### ML MODEL CONTEXT (For your reference)
When you load the provided `.pkl` model, understand how it was trained:
- **Your Model is NOT learning:** Specific topics like "Merge Sort", or specific student names.
- **Your Model IS learning:** How to rank a video based on numerical features. 
- It learns patterns like:
  - High semantic similarity → GOOD 🟢
  - Good engagement (views/likes ratio) → GOOD 🟢
  - Medium duration + High student risk level → GOOD 🟢
  - 2-hour video + High student risk level → BAD 🔴 (overwhelming)

It does NOT memorize topic names; it evaluates the *quality* and *appropriateness* of the video features relative to the student's risk level.

## 7️⃣ CONTROLLER EXTENSION STRATEGY
In `quiz.controller.js`, after successful scoring:

```javascript
let recommendations = [];
try {
    // Non-blocking call
    recommendations = await orchestrateRecommendations(incorrectAnswers, studentId, riskLevel);
} catch (error) {
    console.error("Critical Orchestrator Failure:", error);
    recommendations = []; // Failsafe
}

// Return shape does not mutate the core quizResult
res.status(200).json({
   quizResult,
   recommendations
});
```
- No mutation of `quizResult` object.
- No logic rewrite of existing code.

## 8️⃣ ERROR STRATEGY
- **Groq Failure:** Fallback to raw topic. Continue.
- **YouTube Failure:** Return empty list for that topic. Continue other topics.
- **Complete Failure:** Return empty recommendations array.
- **NEVER:** Throw to controller. Interrupt response.

## 9️⃣ PERFORMANCE REQUIREMENTS
- Groq timeout ≤ 5s
- YouTube timeout ≤ 5s
- Total processing ≤ 10s
- Non-blocking event loop (No synchronous CPU blocking)
- *Optional feature:* Parallel YouTube calls using `Promise.all`

## 🔟 LOGGING STRATEGY
- **Log:** Groq calls, Groq fallback, YouTube fetch success, YouTube quota errors, Timeout errors, Orchestrator duration.
- **Do NOT log:** API keys, Full external payloads, Student private data.

## 1️⃣1️⃣ SCALABILITY CONSIDERATIONS
Current design supports:
- Multiple weak topics
- Parallel refinement
- Parallel YouTube fetch

Future enhancements:
- Caching refined queries and YouTube results
- Redis integration
- Rate limiting

## 1️⃣2️⃣ SECURITY CONSIDERATIONS
- Use `dotenv` for API keys (Groq & YouTube).
- No hardcoded secrets.
- No logging API keys.
- Validate internal inputs.

## 1️⃣3️⃣ DATA CONTRACT (FRONTEND SAFE)
Response shape to the client:
```json
{
  "recommendations": [
    {
      "topic": "Merge Sort",
      "refinedQuery": "Merge Sort array algorithm explanation under 15 minutes",
      "videos": [
          {
             "videoId": "xyz123",
             "title": "Merge Sort in 10 Minutes",
             "durationMinutes": 10,
             "viewCount": 50000
          }
      ]
    }
  ]
}
```
Frontend must not depend on YouTube raw structures or API fields beyond this defined schema.

## 1️⃣4️⃣ WHY THIS DESIGN IS ENTERPRISE SAFE
✔ Isolated
✔ Non-blocking
✔ Error-contained
✔ Future ML-ready
✔ Clean layering
✔ No duplication
✔ No controller rewrite
✔ No scoring mutation
✔ No service interference

## 1️⃣5️⃣ ARCHITECTURE SUMMARY
You are building an AI Quiz System + Weak Area Detection + Risk Engine + Recommendation Layer + Future ML Ranking. 
All modular. All extensible. All production safe.

---
### ACTIONABLE INSTRUCTIONS FOR THE AI ASSISTANT:
1. Install `axios` and `dotenv` if not present.
2. Read the structure outlined above and create the 4 services (`weakKeywordService.js`, `groqRefinementService.js`, `youtubeService.js`, `recommendationOrchestrator.js`).
3. Connect the orchestrator to your `quiz.controller.js` seamlessly.
4. Integrate the `.pkl` model into the orchestrator `applyRankingLayer` hook to filter by risk-aware duration thresholds and mathematical engagement/similarity scores as defined in the ML Model Context.
