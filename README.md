<!-- floatingchat:readme-managed -->
<div align="center">

# FloatingChat

**Keep ChatGPT close, without leaving your workflow.**

A native floating chat window for Windows, connected to the ChatGPT tab you already have open in Chrome.

[![Total downloads](https://img.shields.io/github/downloads/rickson173/FloatingChat/total?style=flat-square&label=Downloads&color=2ea44f)](https://github.com/rickson173/FloatingChat/releases)
[![Latest release](https://img.shields.io/github/v/release/rickson173/FloatingChat?style=flat-square&label=Release&color=4078c0)](https://github.com/rickson173/FloatingChat/releases/latest)
![Windows](https://img.shields.io/badge/Platform-Windows-0078D4?style=flat-square)
![Chrome](https://img.shields.io/badge/Browser-Chrome-4285F4?style=flat-square)
![Languages](https://img.shields.io/badge/Languages-EN%20%7C%20PT--BR-6e7681?style=flat-square)

[**Download the latest release**](https://github.com/rickson173/FloatingChat/releases/latest) · [Installation](#installation) · [Report an issue](https://github.com/rickson173/FloatingChat/issues)

</div>

## FloatingChat in action

![FloatingChat showing an English chat response over a Wikipedia article](docs/floatingchat-demo.webp)

*Read and write in ChatGPT while working in another window. Actual application screenshot, supplied by the developer.*

<sub>Background content: <a href="https://pt.wikipedia.org/wiki/Tigre">Tigre, Portuguese Wikipedia</a> (Wikipedia contributors, CC BY-SA 4.0). Tiger photograph: Charles James Sharp, <a href="https://commons.wikimedia.org/wiki/File:Bengal_tiger_(Panthera_tigris_tigris)_female_3.jpg">Wikimedia Commons source</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. The screenshot contains a partially obscured reproduction of the article and photograph; the underlying content retains its original license.</sub>

## Features

| Feature | What it does |
| --- | --- |
| Always-on-top window | Keep ChatGPT visible while you work in other applications. |
| Floating bubble | Minimize the window into a small draggable shortcut. |
| Live responses | Follow streamed replies and visible activity indicators. |
| Conversation history | Retains previously captured messages in the current browser session. |
| Task queue | Queue prompts for background submission. |
| Formatted replies | Display Markdown, code blocks, tables and file cards. |
| Images and downloads | Attach images, send screenshots and download supported files. |
| Two languages | English (default) and Brazilian Portuguese. |
| Release updates | Check for a newer stable version directly from the Chrome extension menu. |

## Installation

**Requirements:** Windows, Google Chrome, and .NET Framework 4.x with its C# compiler.

1. Download the installer ZIP, named `FloatingChat-X.Y.Z.zip`, from [GitHub Releases](https://github.com/rickson173/FloatingChat/releases/latest). Choose the attached installer ZIP, not the automatically generated source archive.
2. Extract the ZIP and run `Configurar-Updater.bat` to compile the native app and configure the optional updater. Alternatively, run `Instalar-Janela.bat` for manual setup.
3. Open `chrome://extensions`, turn on **Developer mode**, and select **Load unpacked**.
4. Select the extension folder displayed by the setup script (normally `%LOCALAPPDATA%\\FloatingChat\\Extensao`). For a manual installation, select the extracted `Extensao` folder.
5. Open or reload a ChatGPT tab, then click the FloatingChat icon in Chrome.

Existing installations may retain their previous local directory. Versions 0.4.52 or earlier require the one-time transition package or manual installation before the new ZIP naming convention is supported. Restart Windows after the transition so the updater loads the new script.

## Using FloatingChat

- Pin the floating window to keep it on top of other apps.
- Use the bubble to minimize and restore the window.
- Use the Chrome extension menu to change languages, enable or disable the overlay, open or close the native window, and check for updates.
- Disabling the overlay hides the window and bubble without interrupting an active response. Closing the app exits the native process; unsent drafts in that window may be lost.
- Language changes are saved locally. If a draft, queue or response is active, apply the change after it finishes.

## Updates

The extension checks the latest public stable release and offers the matching installer ZIP when a newer version is available. If the local updater is configured, downloading the ZIP to your Downloads folder triggers installation. Otherwise, extract and install manually.

No GitHub login is required to use the public release download feature.

## Privacy and compatibility

FloatingChat communicates with the ChatGPT page already open in your browser. It uses Chrome native messaging, download and debugger permissions to connect to the native Windows window and support background tasks.

Captured conversation history is a session-memory snapshot, not a remote history archive. Browser interface changes may affect compatibility. Review the source code and requested permissions before installing.

FloatingChat is an independent project and is not affiliated with or endorsed by OpenAI.

## Development and testing

The project combines a native C# WPF window with a Chrome Manifest V3 extension. To run the simulated tests from the project folder, with Node.js installed:

```sh
node Testes/test_language.cjs
node Testes/test_popup.cjs
node Testes/test_releases.cjs
node Testes/test_activity.cjs
node Testes/test_cards.cjs
node Testes/test_ff.cjs
node Testes/test_history.cjs
node Testes/test_history_flow.cjs
```

For maintainers: publish stable releases tagged `vX.Y.Z` with the matching `FloatingChat-X.Y.Z.zip` installer attached. The download badge counts release asset downloads, not unique users.

See [LEIA-ME.txt](LEIA-ME.txt) for Portuguese instructions.

## Feedback

Found a bug or have a suggestion? [Open an issue](https://github.com/rickson173/FloatingChat/issues).

If FloatingChat helps your workflow, consider starring the repository. ⭐
