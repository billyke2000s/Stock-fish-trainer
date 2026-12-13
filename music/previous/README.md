# Previous soundtrack

The music the app used before the medieval soundtrack, kept so it can be brought back.

| File | Title | Used for |
|---|---|---|
| `opening.ogg` | Quiet Opening | Menu theme (rendered from `opening.py`) |
| `between.ogg` | Between Moves | In-game soundtrack |
| `window.ogg` | Window Seat | In-game soundtrack |
| `amber.ogg` | Amber After Dark | In-game soundtrack |
| `gambit.ogg` | Velvet Gambit | Not used by the app |

To go back to it:

1. Copy `opening.ogg`, `between.ogg`, `window.ogg` and `amber.ogg` into `app/src/main/assets/`, and delete `tavern.ogg`, `banners.ogg` and `cloister.ogg` there.
2. In `app/src/main/assets/index.html`, set the `#song` options back to `between` (Between Moves), `window` (Window Seat) and `amber` (Amber After Dark).
3. In `app/src/main/assets/music.js`, change the menu button title back to *Quiet Opening*.

Or restore everything from git: `git checkout 1e46576 -- app/src/main/assets/index.html app/src/main/assets/music.js`, then step 1.
