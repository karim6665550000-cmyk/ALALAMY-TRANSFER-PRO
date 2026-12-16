# Alexa AI Assistant

A general-purpose Egyptian Arabic assistant starter. The web interface supports typed chat, browser speech recognition where available, speech synthesis, configurable OpenAI/Claude/Gemini providers, and optional live web search through Tavily.

## Run locally
1. In `Alexa/`, install dependencies: `npm install`.
2. Configure backend environment variables from `.env.example`. Never put secrets in Vite variables or frontend code.
3. Start the API: `npm run server`.
4. In another terminal, start the web UI: `npm run dev`.

## Install as an app
- The production web build is a Progressive Web App (PWA). On supported desktop and mobile browsers, use the browser's Install App / Add to Home Screen option.
- The PWA caches only the application shell for navigation fallback. API calls, provider responses, and conversations are never cached.
- Native iOS project: install dependencies, run `npx cap add ios` once, then `npm run ios:sync`. Open `ios/App/App.xcworkspace` in Xcode on macOS to configure signing and create a device build.
- Android project: run `npx cap add android` once, then `npm run android:sync`.

## Backend environment
- `OPENAI_API_KEY`, optional `OPENAI_MODEL`
- `ANTHROPIC_API_KEY`, optional `ANTHROPIC_MODEL`
- `GEMINI_API_KEY`, optional `GEMINI_MODEL`
- `TAVILY_API_KEY` enables live web search.
- `ALEXA_OWNER_TOKEN` protects owner-only improvement endpoints.

At least one model provider key is required for real AI responses. Tavily is optional. Keep all keys on the backend.

## Capabilities and limitations
- Open-domain conversation through a configured AI provider.
- Egyptian Arabic browser speech recognition and speech synthesis where supported by the browser; the exact voice depends on installed platform voices.
- Optional web search; sources are shown under answers when search mode is enabled.
- Feedback collection and owner-reviewed self-improvement proposals. A fully autonomous code-writing worker is not implemented yet.
- No unrestricted device control: Android/iOS native permissions and separate integrations are required for each device action.
- Sending messages, deleting files, purchases, publishing, and other consequential actions must require explicit confirmation.
- Wake-word and background microphone operation require native Android/iOS work and are not guaranteed in a browser.
- The desktop PWA is installable on supported browsers; a separately packaged Windows/macOS desktop app is not yet included.

## Tests
`npm test`
