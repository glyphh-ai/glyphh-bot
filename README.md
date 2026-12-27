# Glyphh Bot

A desktop app for a crew of Claude Code or Codex CLI bots. Each bot is Spike, the Glyphh cat, in its own look, voice, personality and job. They talk out loud, take turns and build things in a folder on your Mac. The chat is the center; panels (files, editor, diff, browser, terminal, your web apps, a bot's own chat) open beside it only when you open them.

![The crew room](docs/1-main.png)

**Rich chat.** Full markdown with tables and task lists, highlighted code with Copy and Open in editor, inline images, diagrams, math and folding diffs. A bot's tool calls fold into one line, the files it made or changed show as cards that open in the Editor, and each crew turn's pull request is a card you merge or reject right there. Attach files with +, by dropping them on the chat or by pasting: they are copied into the folder, and images go to the bot as pictures.

![A crew turn in the chat](docs/2-rich-chat.png)

![Diagrams, math and a diff](docs/2b-rich-chat.png)

**Panels stack the way Claude's do.** The first opens full height beside the chat, the second under it, the third as a new column, the fourth under that. Close one and the rest reflow; close the last and the chat has the whole width. Each panel can be expanded over the desk and closed from its header; opening one that is already open just focuses it.

![Four panels](docs/3-panels-4.png)

![One closed: the rest reflow](docs/3b-panels-closed.png)

**Layouts and pins.** A layout sets the frames and their sizes; a pinned frame takes every new panel. Empty frames are never drawn. Pick a layout from its icon on the home screen; make, edit, rename, pin and delete them in Settings → Layouts.

![A layout with a pinned frame](docs/4-layout-pinned.png)

![The Dev layout](docs/4b-dev-layout.png)

**Terminal.** A login shell in the project folder (xterm and node-pty, ported from the Glyphh desktop), stacked in like any panel. Its shell ends when the panel closes. Below it, GitHub opened from its home-screen icon in a Browser panel of its own.

![A terminal and an app](docs/4c-terminal-app.png)

**Recents.** Past chats, pinned ones first and the rest by folder. Each row pins, archives or deletes; archived chats wait in the Archived view.

![Recents](docs/5-recents.png)

**Connections.** Your Claude account and its connectors, with each service's own icon. Add opens Claude's connector settings in the app's browser.

![Connections](docs/6-connections.png)

**Account.** The button at the foot of the left rail opens upward: the account, Settings, Switch account and Log out.

![The account menu](docs/6b-account.png)

**Home (the grid icon in the top bar, or ⌘K).** Takes the chat's place like a phone's home screen: a search over everything, then pages of icons (panels, your apps, bots and layouts) with dots underneath. Swipe with two fingers, drag, or use the arrow keys to turn the page; Esc, the icon again or the Chat icon go back to the chat.

![Home](docs/7-home.png)

![Home, page 1 of 2](docs/7b-home-page-1.png)

![Home, page 2](docs/7c-home-page-2.png)

**Your apps.** Add app takes a web address and an optional name, and fetches the site's icon (its apple-touch-icon, then its favicon, else a letter tile). Each app has its own kept session, so its sign-in sticks, and opens in a new Browser panel each time. Its addresses (one or more prefixes, `*` for any part of a host, its own site by default) and "Keep redirects in the panel" decide what stays in that panel: pages, redirects, `window.open` and new windows at those addresses navigate in place (Slack's sign-in and workspace hops, or a sign-in host you add), a hand-off to the desktop app (`slack://`) is stopped, and anything else does what the Browser always does. Hover an app to edit or remove it.

![Edit an app](docs/7d-app-editor.png)

![Settings: layouts](docs/8-settings-layouts.png)

![The bot editor](docs/9-bot-editor.png)

## Run it

```bash
npm install
npm start
```

- **Provider** — Choose Claude Code (the default) or Codex CLI in Settings → AI provider. You can also choose Codex on the Claude sign-in screen. Both use the corresponding installed CLI and its existing login. Switching providers starts a fresh conversation with the new provider. The chat history remains visible.
- **Access check** — Before a new direct message, Crew task or bot generation, Glyphh Bot sends a fixed request for “OK” from a temporary folder. This can count toward usage. If the check fails, your draft stays in the composer and no turn or branch starts. A failed turn stops the Crew before the next bot and skips publication. The app never switches providers automatically.
- **Claude Code** — Refresh Connections to check access and load Claude models and connectors. These also load after the first successful access check for chat.
- **Codex CLI** — Uses `codex exec` on PATH with the CLI default model and `--ignore-user-config`. The app uses the CLI login without importing Claude connectors or permission modes. Read only is the default and keeps Crew in discussion mode. Choose Workspace write to allow edits and Swarm. Codex runs commands within the selected sandbox without interactive approval.
- **Local voice** — Open Settings → Local voice for speech speed, pitch, voice, language, microphone sensitivity and pause length. Preview plays a sample. Test mic shows one transcript locally. In chat, the microphone sends the transcript to the selected AI provider. Audio stays on your Mac. Each bot can use its own voice or follow the app default.
- **Bots**: left rail. Click one to talk to it in the chat, or open its own chat as a panel from the top bar's ⋮ menu or ⌘K.
- **The Crew**: the main chat. With Swarm on, each bot takes a turn on its own git branch and opens a pull request; the strip on top shows whose turn it is and how each turn's PR went. With it off they just talk it over.
- **Top bar**: Recents, Home (⌘K), the Files, Browser, Terminal, Editor and Diff buttons (click again to close), and ⋮ for the other panels and the bots.
- Projects live in `~/Glyphh Bot/`. Bots, layouts, recent chats and settings are stored in `~/Library/Application Support/Glyphh Bot/glyphh-bot.json`, never in this repo. Attached files go into the project's `attachments/`.

Select **Voice demo** in The Crew to hear the lineup. Press **Escape** or **Stop** to end the sequence. [Demo, listening test and interruption checks](docs/crew/README.md)

## Local voice files

Glyphh Bot uses the existing [faster-whisper](https://github.com/SYSTRAN/faster-whisper) Python environment and [eSpeak NG](https://github.com/espeak-ng/espeak-ng) library. It checks local uv environments and caches, including the [English small model](https://huggingface.co/Systran/faster-whisper-small.en) in the Hugging Face cache. It never downloads speech software or models. Clearing those caches can remove the files.

If detection misses your files, open **Settings → Local voice → Local files**. Choose a trusted Python executable with faster-whisper, a local CTranslate2 model folder containing `config.json`, `model.bin` and `tokenizer.json`, and a trusted `libespeak-ng.dylib` with `espeak-ng-data` beside it. Use a multilingual Whisper model for language auto-detection. The included voice choices are English eSpeak NG variants. Text chat also works without voice files.

## Check it

```bash
npm run typecheck
npm test
npm run build
GLYPHH_BOT_SHOT=/tmp/main.png npx electron .
```

`GLYPHH_BOT_SHOT` saves a picture of the window and quits. `GLYPHH_BOT_SHOT_JS` runs in the page first, with the store on `window.__shot` to set up a scene (for example `window.__shot.openPanel('files')`); `GLYPHH_BOT_SHOT_WAIT` and `GLYPHH_BOT_SHOT_AFTER` are the waits in milliseconds. `GLYPHH_BOT_DATA` and `GLYPHH_BOT_HOME` point the data file and the projects folder somewhere else, so a screenshot run never touches your own.

## Code

- `src/main`: Claude, voice, git, the workspace and its files (`files.ts`), connector and app icons (`icons.ts`), the terminal's shells (`terminal.ts`), the data file; `index.ts` keeps each app's pages in its panel.
- `src/shared/layouts.ts`: frames, the panel stack and the desk's geometry. `apps.ts`: your apps, their prefixes and what a panel does with a page. `paging.ts`: the home screen's pages. `recents.ts`: past chats. `connectors.ts`: which service a connector is. Pure data, tested in `test/`.
- `src/renderer/src`: the UI. `Chat.tsx` the chat and composer, `md.ts` markdown, `Desk.tsx` the desk, `CommandCenter.tsx` the home screen, `LayoutManager.tsx` the layout editor, `panels/` the panels, `engine.ts` runs the turns, `catArt.ts` draws the cats.

Ported from: the cat from Glyphh OS (`os/src/renderer/character.js`), the command center from Glyphh OS's Apps sheet, the layout grid from the Glyphh desktop (`app/src/renderer/help/workspace-grid.ts`), and the Files, Editor, Diff, Browser and Terminal panels from the desktop's code workbench, `working-directory.ts` and `wb-terminal.ts`.


## License

Apache-2.0. See LICENSE and NOTICE. Copyright 2026 Chris Timmerman / Glyphh AI LLC. More about it: https://glyphh.ai/projects/glyphh-bot
