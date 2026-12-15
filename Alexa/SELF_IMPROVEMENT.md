# Alexa self-improvement design

Alexa should improve continuously while keeping changes observable, reversible, and permissioned.

## Automatic, low-risk improvements
- Learn explicit language, voice, and response-style preferences.
- Track feedback and summarize recurring quality issues.
- Run health checks and automated tests after software updates.
- Create structured improvement proposals from feedback using validated templates.

## Changes that require owner approval
- Editing application source code or installing dependencies.
- Enabling device permissions, background microphone access, or external integrations.
- Changing provider/model routing, data retention, or privacy settings.
- Running commands that affect files, accounts, purchases, messages, or other people.
- Creating implementation jobs, merging branches, or deploying a new app version.

## Current implementation
The API records feedback, creates validated proposals, and supports a two-step owner confirmation: approve a proposal for review, then request an implementation job. The job is only queued with status `queued_for_sandbox`; no code is executed or changed. The planner uses deterministic templates and does not yet call ChatGPT, Claude, or Gemini.

## Required architecture before code execution
1. A trusted backend receives explicit feedback and limited diagnostics.
2. A planner proposes a small, reviewable change with rationale and risk level.
3. A sandboxed worker creates a branch and implements the change without production secrets.
4. CI runs tests, dependency/security checks, and build verification.
5. Alexa presents a diff and test report to the owner.
6. Only explicitly approved changes can be merged and deployed; rollback remains available.

Never allow a model or worker to rewrite safeguards, obtain broader permissions, expose API keys, or deploy unreviewed code. The browser-only starter cannot run background agents or modify its own installed app.
