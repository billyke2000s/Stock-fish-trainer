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

### Optional AI taunts

Tap **automatic 484 MB local AI download** in a **Train** or **Player vs CPU** match to download [Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B) on a 64-bit Android device. After the one-time download, Qwen generates fresh lines offline using the opponent's personality and what happened on the board. In Train, it can react to blunders, missed mates and strong tactical moves. In CPU matches, it reacts to captures, checks, promotions and checkmates. Replies run in the background, so the board is ready even while Qwen is composing one.

Tap **AI taunts on** to switch them off. The app remembers your choice.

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

Find the APK under `app/build/outputs/apk/debug/`. The preparation script verifies the npm assets and fetches the pinned llama.cpp revision. The Qwen weights are downloaded by the app only when the player enables AI taunts.

### Credits

[Stockfish.js](https://github.com/niklasf/stockfish.js) powers the opponent and move analysis. [chess.js](https://github.com/jhlywa/chess.js) handles legal moves and game outcomes. [Maia-3](https://github.com/CSSLab/maia3) by the University of Toronto CSSLab (code AGPL-3.0) powers the human-like opponents; the 5M weights come from the [maia3-js](https://www.npmjs.com/package/maia3-js) package (MIT), whose board encoding the app follows. [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT) runs the model. See [COPYING](COPYING) and [CHESS-LICENSE](CHESS-LICENSE).

[llama.cpp](https://github.com/ggml-org/llama.cpp) ([MIT](app/src/main/assets/llama-license.txt)) runs Qwen3-0.6B (Apache 2.0) using [Bartowski’s Q4_K_M quantization](https://huggingface.co/bartowski/Qwen_Qwen3-0.6B-GGUF).
