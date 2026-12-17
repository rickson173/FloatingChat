# FloatingChat

A Windows floating companion for ChatGPT, with a Chrome extension and a native WPF window.

**Languages:** English and Brazilian Portuguese. English is the default. Click the FloatingChat extension icon in Chrome to select a language, enable or disable the floating window, or close and reopen the native process. The window can reopen automatically when idle to apply a new language. If a request, queue or draft is active, apply again when it is safe or reopen manually. Your selection is saved locally in Chrome. Chat messages and public activity descriptions remain in their original language.

## Features

- Floating window, always-on-top pin and draggable minimized bubble.
- Live responses, visible activity indications, and a local in-memory conversation snapshot.
- Deferred task queue and background submission.
- Image attachments, screenshots and file downloads.
- Markdown and tables rendered in a native Windows window.

## Install on Windows

Requirements: Windows with .NET Framework 4.x and its C# compiler, and Google Chrome.

1. Extract the release archive.
2. Run `Configurar-Updater.bat` to compile the native window and set up the optional local updater (it starts with Windows and watches your Downloads folder). Alternatively, run `Instalar-Janela.bat` and manually load the extracted `Extensao` folder instead.
3. Open `chrome://extensions`, enable Developer mode, and select **Load unpacked**. For the updater installation, load the folder shown by the setup script under `%LOCALAPPDATA%\FloatingChat\Extensao` (existing installations retain their legacy directory).
4. Open or reload a ChatGPT tab and click the extension icon.

Existing installations with the updater can download the full versioned release ZIP to Downloads without extracting it. The release archive is named `FloatingChat-X.Y.Z.zip`. Existing installations on 0.4.52 or earlier need the one-time legacy-named 0.4.53 transition archive or manual installation. Restart Windows after the transition so the running updater loads the new script. The legacy native host identity and existing install directory are retained for compatibility.

## GitHub releases

The extension menu checks the latest stable public release of [rickson173/FloatingChat](https://github.com/rickson173/FloatingChat/releases). Publish a release tagged `vX.Y.Z` and attach the full `FloatingChat-X.Y.Z.zip` installer as an asset (not the automatic source-code archive). The extension offers a download only when the release is newer and contains that exact asset. The local updater, if configured, applies downloaded ZIPs. Otherwise extract and run the installer and reload the extension. No GitHub credentials are required for public releases.

## Language changes and tests

The extension stores the language and window-enabled preference locally in Chrome and sends the selected language when the native window connects. The native window also remembers its last language in `language.txt`. Disabling the window hides it and its bubble without canceling an active response or queue, and prevents new automatic windows. Close FloatingChat exits the native application (including its bubble); Open FloatingChat starts it again. Any unsent native draft is discarded when closing; already submitted ChatGPT responses continue in Chrome. Chrome's extension metadata and operating-system dialogs may follow the Chrome or Windows language instead.

From the extracted folder, run the simulated tests using Node.js:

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

The application uses the ChatGPT page that you already have open. It is not an official OpenAI product. Browser UI changes can affect compatibility. The extension uses Chrome native messaging and download/debugger permissions to communicate with the local window and perform supported background actions. Conversations are not translated, and captured history is held in session memory; it does not retrieve unmounted older messages from a remote history API. Review the code and browser permissions before installing.

See `LEIA-ME.txt` for Portuguese instructions.
