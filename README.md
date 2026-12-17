<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/wordmark-dark.png">
    <img src="docs/wordmark-light.png" alt="Bouse" height="96">
  </picture>
</p>

<p align="center">An open-source personal AI agent for Android that you talk to like a friend,<br>in the spirit of apps like Muse and ChatGPT's agents. Bring your own AI key.</p>

<p align="center"><a href="https://bouse.voai.im"><b>bouse.voai.im</b></a></p>

<p align="center">
  <img src="docs/screenshots/welcome.jpg" width="24%" alt="Welcome screen: Bouse, with Continue with VOAI and Use your own API key">
  <img src="docs/screenshots/chat.jpg" width="24%" alt="A chat: Bouse searches the web and answers with sources">
  <img src="docs/screenshots/hold.jpg" width="24%" alt="Holding a message: the chat blurs, with reactions above and Copy, Share and Report below">
  <img src="docs/screenshots/apps.jpg" width="24%" alt="Apps: Gmail, Google Docs, Notion and Instagram connected through Composio">
</p>

Bouse does things for you: it reads pages, remembers what matters to you, makes charts, pages and files, and works in your apps (Gmail, Calendar, Slack and more) through your own [Composio](https://composio.dev) account.

- **Chat like texting.** Bouse can send a few messages in a row and react to yours with an emoji. Hold any message to react, copy, share or report it.
- **Send while it works.** Add to, correct or cancel a task mid-way; Bouse picks your message up at its next step.
- **Your apps.** Gmail, Calendar, Docs, Notion, Slack and hundreds more through your own Composio account. Bouse asks before it sends, posts or deletes anything.
- **Things it makes.** Charts, small interactive pages, and PDF, Excel, CSV and calendar files.

Built with Expo (React Native) and TypeScript.

## Download

Download the APK from [bouse.voai.im](https://bouse.voai.im) or from [Releases](https://github.com/voai-llc/bouse/releases). It is for 64-bit Android phones (arm64).

From 1.5.1, Bouse offers each new release in its menu. A release is found when it is tagged `vX.Y.Z`, holds one `.apk`, and is not a draft or prerelease.

## Two ways to use it

**Your own AI key.** No account needed. Bouse runs on your phone with any OpenAI-compatible provider: DeepSeek, OpenAI, OpenRouter, Groq, or your own server.
- Your key is kept in the phone's secure storage and sent only to your provider.
- Your chat, memory and files stay on the phone.
- Link a Composio account in Apps for web search and your apps. The phone signs in to Composio directly.
- Before Bouse sends, posts, deletes or changes anything in your apps, it shows an **Allow** card and waits for your tap.

**A VOAI account.** Bouse uses the hosted VOAI server: its plans and limits, plus voice typing, documents and images made on the server, and answers that keep going when the app is closed.

## Own-key mode: what's there

| Works | Not yet |
| --- | --- |
| Chat with several messages in a row, emoji reactions, sending while Bouse works | Voice typing |
| Reading web pages (public https only) | Word and PowerPoint files, images |
| Memory on the phone | Answers keep going only while the app is open |
| Charts and interactive pages, opened in a sandboxed web view | Bouse writing first |
| PDF, Excel, CSV, text and calendar files | |
| Your apps and web search through Composio | |

Your provider bills you for what Bouse uses. Each answer is capped at 10 tool steps.

## Build

```sh
npm install
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
```

The build is for arm64 phones only (`plugins/withArm64Only.js`). Release builds are signed with your own key: point `VOAI_SIGNING_PROPERTIES` at a properties file (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`), or put it at `~/.voai-signing/voai-release.properties`. No key is in the repo.

Notifications use Firebase Cloud Messaging. Before `prebuild`, put your own Firebase project's `google-services.json` for `im.voai.bouse` in the project root; it is not in the repo.

## Tests

```sh
npx tsx --test tests/*.test.ts
```

## Code map

- `src/local/`: own-key mode. `agent.ts` is the tool-calling loop; `tools.ts` the tools; `mcp.ts` the Composio sign-in and MCP client; `safety.ts` the Allow rules and page checks; `prompt.ts` Bouse's instructions; `store.ts` what is kept on the phone; `backend.ts` gives the screens the same calls as the server.
- `src/api.ts`: the VOAI server, or `src/local/backend.ts` with an own key.
- `src/useChat.ts`, `src/bubbles.ts`: the chat.
- `src/screens/`, `src/components/`: the screens.

## License

The code is [MIT](LICENSE). The Bouse name and mascot, and the VOAI name and logo, are not covered by the code license: see [TRADEMARKS.md](TRADEMARKS.md).
