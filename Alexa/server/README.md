# Alexa Improvement API

This service is the first executable foundation for Alexa's improvement loop. It records feedback, stores proposals, and enforces owner authentication for reviewing or approving proposals.

## Run
From the `Alexa` directory:
```sh
npm install
npm run server
```

Set `ALEXA_OWNER_TOKEN` to a long random secret before exposing the service. Keep it on the backend only. Set `ALEXA_DATA_DIR` to a persistent private directory.

## Endpoints
- `GET /api/health` — health check.
- `POST /api/improvement/feedback` — record a small feedback item.
- `GET /api/improvement/feedback` — owner-authenticated feedback review.
- `GET /api/improvement/proposals` — owner-authenticated proposal list.
- `POST /api/improvement/proposals` — owner-authenticated proposal creation.
- `POST /api/improvement/proposals/:id/approve` — owner-authenticated approval marker.

Send owner-only requests with `Authorization: Bearer $ALEXA_OWNER_TOKEN`.

## Safety boundary
Approval only changes a proposal's status to `approved_for_review`. It does not run shell commands, modify source files, merge branches, access credentials, or deploy software. A separate reviewed implementation worker and CI pipeline are future work. High-risk proposals cannot be approved through this API.
