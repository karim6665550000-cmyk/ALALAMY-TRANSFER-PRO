# Alexa Self-Improvement Engine — Implementation Contract

Status: engineering specification only. This document does not enable autonomous code execution, merging, or deployment.

## Existing baseline
PR #13 provides bounded in-memory API telemetry, owner-protected telemetry endpoints, Gemini-only aggregate-metrics planning, and dashboard visibility. Telemetry resets on process restart. The existing patch guard validates a limited set of structured file operations but does not provide an isolated execution environment. Do not describe the current system as a self-modifying agent.

## Target lifecycle
1. Observe: collect coarse route/method counters and latency summaries. Never retain request bodies, conversation text, query strings, IP addresses, user agents, authorization headers, or credentials.
2. Propose: Gemini receives only validated aggregate metrics and explicitly approved, bounded source context. Require strict JSON schema output; treat all model output as untrusted.
3. Deduplicate: normalize proposal title/intent and calculate a stable fingerprint. Suppress equivalent proposals during a configurable cooldown. Keep proposal history separate from operational telemetry.
4. Approve dispatch: owner explicitly approves one proposal for sandbox testing. Approval is scoped to that immutable proposal revision and expires if its patch changes.
5. Validate patch: permit only text create/replace operations under explicitly allowlisted source/test paths. Reject path traversal, symlinks, binary files, oversized diffs, duplicate paths, stale blob SHAs, and protected auth/privacy/CI/deployment/config files.
6. Test in isolation: disposable non-root sandbox per proposal; no secrets, no host mounts, network disabled by default, read-only base, strict CPU/memory/process/time/disk quotas, and only fixed repository-owned test/build commands. Never run model-generated shell commands.
7. Evaluate: compare baseline and candidate test results and declared metrics. Any mandatory test failure or regression beyond configured thresholds blocks progression.
8. Review: owner sees rationale, exact diff, risk, test logs (sanitized), evaluation, source commit, and rollback target.
9. Release: separate explicit owner approvals are required for merge and production deployment. No auto-merge, auto-release, or auto-deploy.
10. Roll back: keep immutable known-good commit/release references. Rollback is a human-triggered operation, first exercised in staging, with an audit record.

## Durable state
Use the configured persistent data directory or a dedicated transactional store for proposals, fingerprints, approval decisions, sandbox runs, evaluations, and immutable commit/release references. Version and validate every record; use atomic writes/transactions, bounded retention, and corruption recovery. Do not claim durability on ephemeral hosting. Keep telemetry in-memory or aggregate-only; never turn it into a personal-data event log.

## Required state machine
`proposed -> approved_for_sandbox -> testing -> passed | failed -> awaiting_merge_approval -> merged -> awaiting_deploy_approval -> deployed`
Any state may transition to `rejected` where appropriate. Failed tests/regressions transition to `failed`; no transition from `failed` to merge/deploy is allowed without a new proposal revision and a fresh test run. Rollback creates a new audited event; it does not erase history.

## Acceptance tests
- Proposal/history survives restart when persistent storage is configured; invalid schema versions are safely rejected or migrated.
- Equivalent proposals deduplicate; cooldown and retention limits are enforced.
- Telemetry and sanitized logs contain none of the prohibited request or identity fields.
- Unauthorized users cannot read metrics, approve dispatch, merge, deploy, or roll back.
- Sandbox cannot access host files, secrets, or network; resource limits and timeout are enforced.
- Traversal, symlinks, binary/oversized patches, stale SHAs, and protected-file modifications are rejected.
- Only fixed, repository-owned commands can execute; model output is never interpreted as a command.
- Mandatory test failure or regression blocks approval.
- Rollback restores the last known-good revision in staging and produces an audit event.
- Gemini is the only planner provider for this workflow.
- CI exercises the lifecycle without mutating production.

## Rollout gates
Keep the engine disabled by default. First ship durable proposal history and deduplication; then sandbox validation; then evaluation and owner review; finally expose separate merge/deploy approval controls. Production remains unchanged until all gates pass and the owner explicitly approves.
