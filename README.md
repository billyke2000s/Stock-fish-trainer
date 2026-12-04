# ♞ Stockfish Trainer

**An offline chess coach for Android.** Play a fresh game against Stockfish, try a different move when you slip, and see the reply if you decide to play it anyway.

[**Download the Android APK**](../../releases/latest/download/Stockfish-Trainer.apk) · [All releases](../../releases)

The redesigned main menu has its own original piano theme, *Quiet Opening*. Choose **Player vs CPU** to pick an opponent and play as White, or **Player vs Player** to pass the phone after each move. **Menu → Resume game** returns to the current board.

### Opponents

**Player vs CPU** lets you pick who you play against:

| Level | Opponent | Plays like |
|---|---|---|
| Easy | Pip 🐣 | A first-week beginner who often leaves pieces hanging |
| Medium | Rosa 🌻 | A casual player who knows the basics but misses tactics |
| Hard | Viktor 🎩 | A club player who punishes mistakes |
| Very hard | Stockfish | The full engine |

Pip, Rosa and Viktor run on [Maia-3](https://github.com/CSSLab/maia3), a neural network trained on real human games that predicts the move a person at a given rating would play. Pip also plays a random move about a third of the time. The ratings shown in the app are rough guides, not measured results. Everything runs on the phone with no internet connection.

### Automatic local AI dialogue

On supported 64-bit Android devices, the app automatically downloads the 806 MB Gemma 3 1B IT model on launch, including over mobile data. Once installed, Gemma generates original greetings and move-specific dialogue offline in Train and Player vs CPU. Gameplay continues while the model downloads or generates responses.


### Your first game

1. Choose **Train** from the main menu. The trainer picks one of eight opening positions and assigns you White or Black.
2. Tap a piece to highlight its legal destinations, then tap the square you want.
3. If the coach spots a mistake, try a different move. **Hint** reveals a suggested move. **Play my move** lets you see Stockfish’s reply.
4. Tap **New game** for a fresh opening. The move list below the board tracks the current game.

Tap **♫ Music** for the three-song original soundtrack. Choose Between Moves, Window Seat, or Amber After Dark. The next song plays when the current one ends. Your music preference is saved on this device.

### On your phone

| | |
|---|---|
| Android | 7.0 or later with a modern Android System WebView |
| Internet during play | None required |
| Engines | Stockfish.js 10.0.2 and Maia-3 (5M) via ONNX Runtime Web, running locally |
| First release | Debug-signed APK for device testing |

### Build from source

With Android SDK 35, NDK 28.2.13676358, CMake 3.22.1, JDK 17 and Gradle 8.9 installed, run:

```sh
bash prepare-assets.sh
# Install python3-numpy, libfluidsynth3, timgm6mb-soundfont and ffmpeg first.
python3 music/opening.py
gradle assembleDebug
```

Find the APK under `app/build/outputs/apk/debug/`. The preparation script verifies the npm assets and fetches the pinned llama.cpp revision. The Gemma weights are downloaded by the app automatically on launch.

### Credits

[Stockfish.js](https://github.com/niklasf/stockfish.js) powers the opponent and move analysis. [chess.js](https://github.com/jhlywa/chess.js) handles legal moves and game outcomes. [Maia-3](https://github.com/CSSLab/maia3) by the University of Toronto CSSLab (code AGPL-3.0) powers the human-like opponents; the 5M weights come from the [maia3-js](https://www.npmjs.com/package/maia3-js) package (MIT), whose board encoding the app follows. [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT) runs the model. See [COPYING](COPYING) and [CHESS-LICENSE](CHESS-LICENSE).

[llama.cpp](https://github.com/ggml-org/llama.cpp) ([MIT](app/src/main/assets/llama-license.txt)) runs Gemma 3 1B IT ([Gemma terms](https://ai.google.dev/gemma/terms)) using [Bartowski’s Q4_K_M quantization](https://huggingface.co/bartowski/google_gemma-3-1b-it-GGUF).

**Offensive mode:** In Opponent dialogue settings, enable optional crude, profanity-heavy generated banter. Off by default; the preference is saved locally.

Local dialogue model selector: six optional community GGUF variants, downloaded individually and checksum-verified against Hugging Face metadata. Downloads of 1 GB or more are rejected. Existing Gemma remains installed; switch to another model before deleting an inactive download.
