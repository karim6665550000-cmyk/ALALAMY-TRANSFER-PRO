# Alexa AI Assistant

A cross-platform starter for an Egyptian Arabic voice assistant. This app currently provides a responsive web UI, browser speech recognition where supported, browser speech synthesis, a conversation interface, and a provider-ready API boundary.

## Run locally
`npm install`
`npm run dev`

## Important
- Browser wake-word listening is not guaranteed and browsers may suspend microphone access in the background.
- Native Android/iOS wake-word support requires platform-specific native integrations and explicit microphone permissions.
- Never put OpenAI, Anthropic, or Google API keys in frontend code. Configure them on a trusted backend using environment variables.
- Provider chat requests are intentionally disabled until a backend endpoint is configured.

## Next milestones
1. Add a secure backend for ChatGPT, Claude, and Gemini.
2. Implement task-based model routing and user-configurable provider preferences.
3. Add native Android/iOS shells and platform-approved background audio handling.
4. Add an animated 3D avatar and Egyptian Arabic voice selection.
