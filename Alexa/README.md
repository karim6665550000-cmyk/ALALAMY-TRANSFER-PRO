# Alexa AI Assistant

A general-purpose Egyptian Arabic assistant starter. The web interface supports typed chat, browser speech recognition where available, speech synthesis, configurable OpenAI/Claude/Gemini providers, and optional live web search through Tavily.

## Run locally
1. In `Alexa/`, install dependencies: `npm install`.
2. Configure backend environment variables from `.env.example`. Never put secrets in Vite variables or frontend code.
3. Start the API: `npm run server`.
4. In another terminal, start the web UI: `npm run dev`.

## Backend environment
- `OPENAI_API_KEY`, optional `OPENAI_MODEL`
- `ANTHROPIC_API_KEY`, optional `ANTHROPIC_MODEL`
- `GEMINI_API_KEY`, optional `GEMINI_MODEL`
- `TAVILY_API_KEY` enables live web search.
- `ALEXA_OWNER_TOKEN` protects owner-only improvement endpoints.

At least one model provider key is required for real AI responses. Tavily is optional. Keep all keys on the backend.

## Capabilities and limitations
- Open-domain conversation through a configured AI provider.
- Egyptian Arabic browser speech recognition and speech synthesis where supported by the browser.
- Optional web search; sources are shown under answers when search mode is enabled.
- Feedback collection and owner-reviewed self-improvement proposals.
- No unrestricted device control: Android/iOS native permissions and separate integrations are required for each device action.
- Sending messages, deleting files, purchases, publishing, and other consequential actions must require explicit confirmation.
- Wake-word and background microphone operation require native Android/iOS work and are not guaranteed in a browser.

## Tests
`npm test`
