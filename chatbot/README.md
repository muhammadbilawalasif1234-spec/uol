# LSAF free bilingual voice chatbot prototype

## What this version does
- Adds a floating assistant to the public website pages.
- Searches the published `/data/*.json` university content in the browser.
- Accepts typed questions and voice questions where browser speech recognition is supported.
- Reads answers aloud with the browser SpeechSynthesis API.
- Supports English and Urdu UI/recognition language selection.
- Does not use an AI API key or a chatbot-operated backend, and does not save chat history in the website. Browser speech recognition may use services provided by the browser vendor, depending on the browser implementation.

## Important limitations
This is a free information-retrieval prototype, not a generative AI chatbot. It ranks matching text from the published JSON data and returns the most relevant passage. It may fail to understand paraphrases, mixed-language speech, spelling variations, or questions whose answers are not in the indexed JSON files. Browser speech recognition is not universally supported and may require an internet connection depending on the browser. The browser vendor may process voice input; students should not speak passwords, financial details, or other sensitive personal information. Urdu voice output depends on an Urdu voice being installed on the visitor's device.

## Local testing
1. Extract the website project to a local folder.
2. Start a static web server from the project root (do not open `index.html` directly as a `file://` URL):
   - Python: `py -m http.server 8080`
   - or VS Code Live Server.
3. Open `http://localhost:8080/` in a recent Chrome browser.
4. Allow microphone access when prompted.
5. Open the green assistant button and test typed and spoken questions.

## Hosting / microphone policy
The Apache `.htaccess` policy was updated to allow microphone access from the same origin: `microphone=(self)`. If production is served by Nginx, apply the equivalent response header in the active Nginx server configuration and remove/replace any conflicting `Permissions-Policy` header. Microphone access requires HTTPS in production (localhost is allowed for local development).

## Knowledge sources
The widget loads JSON files from `/data/` with `fetch()` at runtime. Published CMS changes become visible after refresh. Files that cannot be loaded are skipped.

## Files added
- `chatbot/chatbot.css`
- `chatbot/chatbot.js`
- `chatbot/README.md`

The public HTML pages include the stylesheet and script. The certificate service and its routes were not modified.

## Urdu behavior in this no-API prototype
The widget recognizes Urdu language selection and includes a small Urdu-to-English topic alias list to improve retrieval. It does **not** translate every English source passage into Urdu because reliable general-purpose translation would require a translation model/service that is intentionally excluded from this fully free prototype. When the selected response language is Urdu, the assistant introduces the source passage in Urdu but preserves the original published wording. Speech output selects a voice based on the actual script of the answer. A later production stage can add full Urdu translation and more reliable Urdu speech processing.
