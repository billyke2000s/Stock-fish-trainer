# ♞ Chess Studio

**An offline chess coach for Android.** Play a fresh game against Stockfish, try a different move when you slip, and see the reply if you decide to play it anyway.

[**Download the Android APK**](../../releases/latest/download/Chess-Studio.apk) · [All releases](../../releases)

The main menu plays its own medieval theme, *The Castle Gate*. Choose **Player vs CPU** to pick an opponent and play as White, or **Player vs Player** to pass the phone after each move. **Menu → Resume game** returns to the current board.

### Opponents

**Player vs CPU** lets you pick who you play against. After a blunder, the coach note says what went wrong and what was better.

| Level | Opponent | Plays like |
|---|---|---|
| Easy | Pip 🐣 | A first-week beginner who often leaves pieces hanging |
| Medium | Rosa 🌻 | A casual player who knows the basics but misses tactics |
| Hard | Viktor 🎩 | A club player who punishes mistakes |
| Very hard | Stockfish | Stockfish 19, given up to 2 seconds a move |

Pip, Rosa and Viktor run on [Maia-3](https://github.com/CSSLab/maia3), a neural network trained on real human games that predicts the move a person at a given rating would play. Pip also plays a random move about a third of the time. The ratings shown in the app are rough guides, not measured results. Everything runs on the phone with no internet connection.

### Optional local AI dialogue

On supported 64-bit Android devices, you can download Gemma 3 270M IT (253 MB) for opponent dialogue. Nothing downloads until you tap **Download AI dialogue** during a game; on mobile data the app asks you to tap a second time to confirm. Once installed, Gemma generates original greetings and move-specific dialogue offline in Train and Player vs CPU. Gemma never judges the board itself: Stockfish works out what each move actually did (a hanging piece, a missed mate, the better move) and Gemma is only asked to react to those facts. If a reply doesn't fit (it praises a blunder, mentions a piece that wasn't involved, copies an example or repeats itself), the app asks once more and otherwise stays quiet. Turn on **Show where lines come from** in Opponent dialogue settings to see which lines came from Gemma. Gameplay continues while the model downloads or generates responses. Upgrading clears the old dialogue-model downloads from app storage.

### Your first game

1. Choose **Train** from the main menu. The trainer picks one of eight opening positions and assigns you White or Black.
2. Tap a piece to highlight its legal destinations, then tap the square you want.
3. If the coach spots a mistake, it tells you what goes wrong, for example *Qg5 leaves your queen hanging: Nxg5 takes it. Better was Nf6.* Try a different move. **Hint** reveals a suggested move. **Play my move** lets you see Stockfish’s reply.
4. Tap **New game** for a fresh opening. The move list under the board marks your moves (`!` best, `?!` inaccuracy, `?` mistake, `??` blunder); tap any move, or **Review**, to step through the game with the coach's notes. The bar beside the board shows the engine's evaluation; **Eval: Off** hides it.

In **Player vs Player**, each side has its own plate that lights up with *Your turn* (and *Check!*).

Tap **♫ Music** for the three-song medieval soundtrack: *Tavern Estampie* (a fast dance), *Banners at Dawn* (a march) and *Cloister Bells* (a calm chant for long thinks). The next song plays when the current one ends. Your music preference is saved on this device.

### On your phone

| | |
|---|---|
| Android | 7.0 or later with a modern Android System WebView |
| Internet during play | None required |
| Engines | Stockfish 19 (lite, single-threaded WebAssembly) and Maia-3 (5M) via ONNX Runtime Web, running locally |
| Signing | Release-signed once the signing secrets below are set; until then, debug-signed test builds |

### Build from source

With Android SDK 35, NDK 28.2.13676358, CMake 3.22.1, JDK 17 and Gradle 8.9 installed, run:

```sh
bash prepare-assets.sh
gradle assembleDebug
```

Find the APK under `app/build/outputs/apk/debug/`. The preparation script verifies the npm assets and fetches the pinned llama.cpp revision. The Gemma weights are downloaded by the app when the player asks for them.

Run the unit tests with Node.js 22 or later:

```sh
node --test tests/*.test.js
```

The music files are committed. To change and re-render them, install `python3-numpy`, `python3-scipy`, `libfluidsynth3`, `fluid-soundfont-gm` and `ffmpeg`, then run `python3 music/medieval.py` (scores in `music/medieval.py`). The previous soundtrack is kept in `music/previous/`.

### Release signing

Android only installs an update over an existing copy if both are signed with the same key. CI signs releases with a key stored in the repository's Actions secrets; without them it falls back to a debug key that changes on every run. To set it up once:

```sh
keytool -genkeypair -v -keystore chess-studio.jks -alias chess-studio -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 chess-studio.jks
```

Add these secrets under **Settings → Secrets and variables → Actions**: `RELEASE_KEYSTORE_BASE64` (the base64 output), `RELEASE_KEYSTORE_PASSWORD`, `RELEASE_KEY_ALIAS` (`chess-studio`) and `RELEASE_KEY_PASSWORD`. Keep `chess-studio.jks` and its passwords backed up somewhere safe and out of the repository: if the key is lost, players have to uninstall before they can install new versions.

### Credits

[Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0), the WebAssembly build of [Stockfish](https://github.com/official-stockfish/Stockfish), powers the opponent and move analysis. [chess.js](https://github.com/jhlywa/chess.js) handles legal moves and game outcomes. [Maia-3](https://github.com/CSSLab/maia3) by the University of Toronto CSSLab (code AGPL-3.0) powers the human-like opponents; the 5M weights come from the [maia3-js](https://www.npmjs.com/package/maia3-js) package (MIT), whose board encoding the app follows. [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT) runs the model. See [COPYING](COPYING) and [CHESS-LICENSE](CHESS-LICENSE).

[llama.cpp](https://github.com/ggml-org/llama.cpp) ([MIT](app/src/main/assets/llama-license.txt)) runs Gemma 3 270M IT ([Gemma terms](https://ai.google.dev/gemma/terms)) using [Second State’s Q4_K_M quantization](https://huggingface.co/second-state/gemma-3-270m-it-GGUF).

**Offensive mode:** In Opponent dialogue settings, enable filthy pub-style chess banter. Gemma is shown swearing examples and prefers replies that swear, but a small model won't always oblige. The setting is off by default and saved locally.
