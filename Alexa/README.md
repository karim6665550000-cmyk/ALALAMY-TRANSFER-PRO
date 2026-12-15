# Alexa AI Assistant

A cross-platform starter for a general-purpose Egyptian Arabic assistant. The web interface supports typed chat, browser speech recognition where available, and speech synthesis. The backend can connect to OpenAI, Anthropic Claude, or Google Gemini for open-domain conversations and selects a provider automatically when configured.

## Run locally
1. In `Alexa/`, install dependencies: `npm install`.
2. Configure one or more provider keys as backend environment variables (see `.env.example`). Never put secrets in Vite variables or frontend code.
3. Start the API: `npm run server`.
4. In another terminal, start the web UI: `npm run dev`.

## Provider environment
- `OPENAI_API_KEY`, optional `OPENAI_MODEL` (default `gpt-4o-mini`)
- `ANTHROPIC_API_KEY`, optional `ANTHROPIC_MODEL` (default `claude-3-5-haiku-latest`)
- `GEMINI_API_KEY`, optional `GEMINI_MODEL` (default `gemini-2.0-flash`)

At least one provider key is required for real AI responses. Keys are read only by the server. Auto routing chooses a configured provider based on a lightweight task classifier; it is a first version, not a benchmark-based router.

## Capabilities and limitations
- Open-domain conversation through the configured model provider.
- Arabic Egyptian browser speech recognition and speech synthesis where the browser supports them.
- Provider availability reporting without revealing credentials.
- Self-improvement feedback and owner-reviewed proposals.
- The assistant does not yet have general-purpose device-control or external-service tools. It cannot truthfully claim to send messages, delete files, make purchases, browse the web, or control other apps until each integration is implemented, authorized, and tested.
- Sensitive external actions must require explicit user confirmation.
- Wake-word operation and background microphone access require native Android/iOS implementations and are not guaranteed in a browser.

## Tests
`npm test`
