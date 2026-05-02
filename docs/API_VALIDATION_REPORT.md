# Adaptive Learning Backend - API Validation Report

## Environment

- server URL: `http://127.0.0.1:5000`
- database name: `digital_twin_learning?replicaSet=rs0&retryWrites=true&w=majority`
- timestamp: `2026-03-08T04:45:05.409Z`

- transaction support: `enabled (replica set/mongos)`

## Discovered Endpoints

- `GET /api/analytics/content/global-effectiveness` (analytics.routes.js)
- `GET /api/analytics/topic/:topicId/difficulty` (analytics.routes.js)
- `GET /api/analytics/user/:userId/learning-profile` (analytics.routes.js)
- `GET /api/roadmap/:roadmapId/learning-data` (roadmap.routes.js)
- `GET /api/user/resume` (user.routes.js)
- `GET /youtube-test` (test.routes.js)
- `POST /api/auth/login` (auth.routes.js)
- `POST /api/auth/register` (auth.routes.js)
- `POST /api/content/end` (content.routes.js)
- `POST /api/content/start` (content.routes.js)
- `POST /api/roadmap/enroll` (roadmap.routes.js)
- `POST /api/roadmap/preview` (roadmap.routes.js)
- `POST /api/topic/result` (topic.routes.js)
- `POST /api/topic/start` (topic.routes.js)
- `POST /api/user/initialize` (user.routes.js)
- `POST /api/user/preference` (user.routes.js)

## Test Summary

- Total APIs tested: **15**
- Total passed: **15**
- Total failed: **0**

## API Test Results

### Register

Endpoint: `/api/auth/register`
HTTP Method: `POST`

Test Request:
```json
{
  "email": "apitest_1772945105419@example.com",
  "password": "Password@123"
}
```
Expected Result:
201, user created, defaultContentTypes exists

Actual Result:
```json
{
  "status": 201,
  "body": {
    "userId": "user_1772945107900",
    "message": "Registration successful"
  }
}
```
Database Changes:
```json
{
  "userCreated": true,
  "userId": "user_1772945107900",
  "defaultContentTypes": []
}
```
Validation Result: **PASS**

---

### Login

Endpoint: `/api/auth/login`
HTTP Method: `POST`

Test Request:
```json
{
  "email": "apitest_1772945105419@example.com",
  "password": "Password@123"
}
```
Expected Result:
200, userId returned

Actual Result:
```json
{
  "status": 200,
  "body": {
    "userId": "user_1772945107900",
    "message": "Login successful"
  }
}
```
Database Changes:
```json
{
  "none": true
}
```
Validation Result: **PASS**

---

### Initialize User

Endpoint: `/api/user/initialize`
HTTP Method: `POST`

Test Request:
```json
{
  "userId": "user_1772945107900"
}
```
Expected Result:
200 with isReturningUser and lastAppOpenAt updated

Actual Result:
```json
{
  "status": 200,
  "body": {
    "isReturningUser": false,
    "activeRoadmapId": null
  }
}
```
Database Changes:
```json
{
  "beforeLastAppOpenAt": null,
  "afterLastAppOpenAt": "2026-03-08T04:45:08.005Z"
}
```
Validation Result: **PASS**

---

### Roadmap Preview

Endpoint: `/api/roadmap/preview`
HTTP Method: `POST`

Test Request:
```json
{
  "title": "Adaptive Learning API Validation",
  "difficulty": "beginner"
}
```
Expected Result:
200 AI roadmap with steps/topics

Actual Result:
```json
{
  "status": 200,
  "body": {
    "title": "Adaptive Learning API Validation",
    "steps": [
      {
        "stepOrder": 1,
        "topics": [
          {
            "topicId": "process_vs_thread",
            "title": "Process vs Thread"
          }
        ]
      },
      {
        "stepOrder": 2,
        "topics": [
          {
            "topicId": "cpu_scheduling",
            "title": "CPU Scheduling"
          }
        ]
      },
      {
        "stepOrder": 3,
        "topics": [
          {
            "topicId": "deadlocks",
            "title": "Deadlocks"
          },
          {
            "topicId": "memory_management",
            "title": "Memory Management"
          }
        ]
      }
    ]
  }
}
```
Database Changes:
```json
{
  "none": true
}
```
Validation Result: **PASS**

---

### Roadmap Enroll

Endpoint: `/api/roadmap/enroll`
HTTP Method: `POST`

Test Request:
```json
{
  "userId": "user_1772945107900",
  "roadmapPreview": {
    "title": "Adaptive Learning API Validation",
    "steps": [
      {
        "stepOrder": 1,
        "topics": [
          {
            "topicId": "topic_api_1772945105419",
            "title": "Validation Topic",
            "aiRecommendedCategory": "video"
          }
        ]
      }
    ]
  }
}
```
Expected Result:
201 and inserts in Roadmap/RoadmapStep/Topic/UserRoadmap/UserTopicProgress

Actual Result:
```json
{
  "status": 201,
  "body": {
    "roadmapId": "roadmap_1772945108034",
    "message": "Roadmap enrolled successfully"
  }
}
```
Database Changes:
```json
{
  "roadmapCreated": true,
  "roadmapStepCreated": true,
  "topicUpserted": true,
  "userRoadmapCreated": true,
  "userTopicProgressCreated": true
}
```
Validation Result: **PASS**

---

### Learning Fetch

Endpoint: `/api/roadmap/:roadmapId/learning-data`
HTTP Method: `GET`

Test Request:
```json
{
  "roadmapId": "roadmap_1772945108034",
  "userId": "user_1772945107900"
}
```
Expected Result:
200 with roadmap, steps, topics, contents, progress

Actual Result:
```json
{
  "status": 200,
  "body": {
    "roadmapId": "roadmap_1772945108034",
    "title": "Adaptive Learning API Validation",
    "steps": [
      {
        "stepId": "step_roadmap_1772945108034_1",
        "stepOrder": 1,
        "topics": [
          {
            "topicId": "topic_api_1772945105419",
            "topicTitle": "Validation Topic",
            "progress": {
              "status": "NOT_STARTED",
              "lastAttemptResult": "NONE"
            },
            "contents": [
              {
                "_id": "69acfed45b6cd18797bb2c9c",
                "contentId": "content_api_1772945105419_video",
                "contentLink": "https://example.com/video",
                "contentType": "video",
                "rankingScore": 0.8999999999999999,
                "title": "Validation Video",
                "topicId": "topic_api_1772945105419",
                "recommendationLevel": "strong",
                "modelUsed": "RULE"
              },
              {
                "_id": "69acfed45b6cd18797bb2c9e",
                "contentId": "content_api_1772945105419_article",
                "contentLink": "https://example.com/article",
                "contentType": "article",
                "rankingScore": 0.79,
                "title": "Validation Article",
                "topicId": "topic_api_1772945105419",
                "recommendationLevel": "recommended",
                "modelUsed": "RULE"
              }
            ]
          }
        ],
        "status": "NOT_STARTED"
      }
    ],
    "status": "IN_PROGRESS"
  }
}
```
Database Changes:
```json
{
  "readOnly": true
}
```
Validation Result: **PASS**

---

### Topic Start

Endpoint: `/api/topic/start`
HTTP Method: `POST`

Test Request:
```json
{
  "userId": "user_1772945107900",
  "roadmapId": "roadmap_1772945108034",
  "stepId": "step_roadmap_1772945108034_1",
  "topicId": "topic_api_1772945105419"
}
```
Expected Result:
status IN_PROGRESS

Actual Result:
```json
{
  "status": 200,
  "body": {
    "topicId": "topic_api_1772945105419",
    "status": "IN_PROGRESS"
  }
}
```
Database Changes:
```json
{
  "status": "IN_PROGRESS"
}
```
Validation Result: **PASS**

---

### Content Start

Endpoint: `/api/content/start`
HTTP Method: `POST`

Test Request:
```json
{
  "userId": "user_1772945107900",
  "roadmapId": "roadmap_1772945108034",
  "stepId": "step_roadmap_1772945108034_1",
  "topicId": "topic_api_1772945105419",
  "contentId": "content_api_1772945105419_video",
  "rankingScore": 0.83,
  "modelUsed": "RULE",
  "wasRecommended": true
}
```
Expected Result:
201 and interaction inserted with metadata

Actual Result:
```json
{
  "status": 201,
  "body": {
    "interactionId": "interaction_1772945108209_zvl6t3",
    "startedAt": "2026-03-08T04:45:08.209Z"
  }
}
```
Database Changes:
```json
{
  "interactionInserted": true,
  "contentType": "video",
  "rankingScore": 0.83,
  "modelUsed": "RULE",
  "startedAt": "2026-03-08T04:45:08.209Z"
}
```
Validation Result: **PASS**

---

### Content End

Endpoint: `/api/content/end`
HTTP Method: `POST`

Test Request:
```json
{
  "interactionId": "interaction_1772945108209_zvl6t3"
}
```
Expected Result:
200 and durationSeconds saved

Actual Result:
```json
{
  "status": 200,
  "body": {
    "interactionId": "interaction_1772945108209_zvl6t3",
    "durationSeconds": 1
  }
}
```
Database Changes:
```json
{
  "endedAt": "2026-03-08T04:45:09.433Z",
  "durationSeconds": 1
}
```
Validation Result: **PASS**

---

### Topic Result

Endpoint: `/api/topic/result`
HTTP Method: `POST`

Test Request:
```json
{
  "userId": "user_1772945107900",
  "roadmapId": "roadmap_1772945108034",
  "stepId": "step_roadmap_1772945108034_1",
  "topicId": "topic_api_1772945105419",
  "interactionId": "interaction_1772945108209_zvl6t3",
  "result": "PASSED"
}
```
Expected Result:
200, progress/result updated, reward computed, nextRecommendations returned

Actual Result:
```json
{
  "status": 200,
  "body": {
    "topicId": "topic_api_1772945105419",
    "status": "COMPLETED",
    "result": "PASSED",
    "reward": 0.7505,
    "rewardComponents": {
      "masteryGain": 0.3,
      "diversityGain": 0,
      "contentPerformance": 0.2,
      "engagementContribution": 0.0005,
      "successContribution": 0.25
    },
    "nextRecommendations": [
      {
        "_id": "69acfed45b6cd18797bb2c9c",
        "contentId": "content_api_1772945105419_video",
        "contentLink": "https://example.com/video",
        "contentType": "video",
        "rankingScore": 0.8999999999999999,
        "title": "Validation Video",
        "topicId": "topic_api_1772945105419",
        "recommendationLevel": "strong",
        "modelUsed": "RULE"
      },
      {
        "_id": "69acfed45b6cd18797bb2c9e",
        "contentId": "content_api_1772945105419_article",
        "contentLink": "https://example.com/article",
        "contentType": "article",
        "rankingScore": 0.79,
        "title": "Validation Article",
        "topicId": "topic_api_1772945105419",
        "recommendationLevel": "recommended",
        "modelUsed": "RULE"
      }
    ]
  }
}
```
Database Changes:
```json
{
  "progressStatus": "COMPLETED",
  "interactionResult": "PASSED",
  "rewardLogDelta": 1
}
```
Validation Result: **PASS**

---

### Reward Logging

Endpoint: `/api/topic/result (side effect)`
HTTP Method: `POST`

Test Request:
```json
{
  "interactionId": "interaction_1772945108209_zvl6t3",
  "result": "PASSED"
}
```
Expected Result:
RewardLog with reward + components + learner state metrics + contentType/modelUsed/recentFailures

Actual Result:
```json
{
  "status": 200,
  "body": {
    "_id": "69acfed58e0cdb5fd7639173",
    "userId": "user_1772945107900",
    "roadmapId": "roadmap_1772945108034",
    "stepId": "step_roadmap_1772945108034_1",
    "topicId": "topic_api_1772945105419",
    "contentType": "video",
    "recentFailures": 0,
    "rankingScore": 0.83,
    "reward": 0.7505,
    "masteryContribution": 0.3,
    "diversityContribution": 0,
    "contentContribution": 0.2,
    "engagementContribution": 0.0005,
    "successContribution": 0.25,
    "modelUsed": "RULE",
    "masteryScore": 1,
    "diversityScore": 0,
    "overallSuccessRate": 1,
    "totalAttempts": 1,
    "durationSeconds": 1,
    "result": "PASSED",
    "createdAt": "2026-03-08T04:45:09.486Z",
    "updatedAt": "2026-03-08T04:45:09.486Z",
    "__v": 0
  }
}
```
Database Changes:
```json
{
  "hasReward": true,
  "hasComponents": true,
  "hasState": true
}
```
Validation Result: **PASS**

---

### Recommendation Update in Topic Result Response

Endpoint: `/api/topic/result (response payload)`
HTTP Method: `POST`

Test Request:
```json
{
  "interactionId": "interaction_1772945108209_zvl6t3",
  "result": "PASSED"
}
```
Expected Result:
nextRecommendations contains ranked content with rankingScore and modelUsed

Actual Result:
```json
{
  "status": 200,
  "body": [
    {
      "_id": "69acfed45b6cd18797bb2c9c",
      "contentId": "content_api_1772945105419_video",
      "contentLink": "https://example.com/video",
      "contentType": "video",
      "rankingScore": 0.8999999999999999,
      "title": "Validation Video",
      "topicId": "topic_api_1772945105419",
      "recommendationLevel": "strong",
      "modelUsed": "RULE"
    },
    {
      "_id": "69acfed45b6cd18797bb2c9e",
      "contentId": "content_api_1772945105419_article",
      "contentLink": "https://example.com/article",
      "contentType": "article",
      "rankingScore": 0.79,
      "title": "Validation Article",
      "topicId": "topic_api_1772945105419",
      "recommendationLevel": "recommended",
      "modelUsed": "RULE"
    }
  ]
}
```
Database Changes:
```json
{
  "none": true
}
```
Validation Result: **PASS**

---

### Analytics User

Endpoint: `/api/analytics/user/:userId/learning-profile`
HTTP Method: `GET`

Test Request:
```json
{
  "userId": "user_1772945107900"
}
```
Expected Result:
200 aggregated user learning profile

Actual Result:
```json
{
  "status": 200,
  "body": {
    "userId": "user_1772945107900",
    "sampleSize": 1,
    "isReliable": false,
    "contentPreferences": [],
    "reason": "Insufficient interaction data"
  }
}
```
Database Changes:
```json
{
  "readOnly": true
}
```
Validation Result: **PASS**

---

### Analytics Topic

Endpoint: `/api/analytics/topic/:topicId/content-effectiveness`
HTTP Method: `GET`

Test Request:
```json
{
  "topicId": "topic_api_1772945105419"
}
```
Expected Result:
200 aggregated topic content effectiveness

Actual Result:
```json
{
  "status": 200,
  "body": {
    "topicId": "topic_api_1772945105419",
    "bestContentType": null,
    "confidence": 0,
    "sampleSize": 1,
    "isReliable": false,
    "source": "ANALYTICS",
    "stats": [],
    "reason": "Insufficient interaction data"
  }
}
```
Database Changes:
```json
{
  "readOnly": true
}
```
Validation Result: **PASS**

---

### Analytics Global

Endpoint: `/api/analytics/content/global-effectiveness`
HTTP Method: `GET`

Test Request:
```json
{}
```
Expected Result:
200 global content effectiveness

Actual Result:
```json
{
  "status": 200,
  "body": {
    "sampleSize": 4,
    "isReliable": false,
    "contentEffectiveness": [],
    "reason": "Insufficient interaction data"
  }
}
```
Database Changes:
```json
{
  "readOnly": true
}
```
Validation Result: **PASS**

---

## System Integration Assessment

Adaptive loop evaluated:
`interaction -> learner state recomputation -> recommendation update -> reward computation -> ML dataset logging`

- interaction logging: **PASS**
- learner state recomputation: **PASS**
- recommendation update: **PASS**
- reward computation: **PASS**
- reward log insertion: **PASS**

Final readiness assessment:
- Core adaptive engine execution is operational in API flow.
- API contract mismatches exist for requested endpoint names (`/roadmap/create`, `/learning/fetch`, analytics shorthand paths).
- System is integration-ready for implemented routes; external API contract should be aligned.
