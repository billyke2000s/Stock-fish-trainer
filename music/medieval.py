"""The Chess Studio medieval soundtrack. Run from the repository root:

    python3 music/medieval.py              # render every track into app/src/main/assets
    python3 music/medieval.py tavern       # render one: gate, tavern, banners, cloister

Needs numpy, scipy, ffmpeg, libfluidsynth3 and the fluid-soundfont-gm package.
Every piece keeps one tempo and one mode from start to finish; it builds by adding and
dropping instruments, not by changing tune.
"""
import sys
from pathlib import Path

from engine import Piece, midi, parse

ASSETS = Path(__file__).resolve().parent.parent / "app/src/main/assets"

# General MIDI programs standing in for medieval instruments.
HARP, RECORDER, FLUTE, FIDDLE, VIOLIN, CELLO, PIZZICATO = 46, 74, 73, 110, 40, 42, 45
LUTE, DULCIMER, BELLS, ORGAN, CHOIR, VOICES = 24, 15, 14, 19, 52, 53
SLOW_STRINGS, STRINGS, SHAWM, TRUMPET, SACKBUT, TIMPANI, BAGPIPE = 49, 48, 68, 56, 57, 47, 109
# Percussion keys (channel 10).
LOW_DRUM, HIGH_DRUM, TAMBOURINE, KICK, TABOR, RIM = 64, 60, 54, 36, 38, 37


def scale(*names):
    return {midi(n + "4") % 12 for n in names}


def organum(text, mode, below=7):
    """A second voice a perfect fifth below the melody (or a fourth where the fifth would
    leave the mode), as in medieval parallel organum."""
    out = []
    for token in text.split():
        if token == "|" or token.startswith("r:"):
            out.append(token)
            continue
        name, length = token.split(":")
        pitch = midi(name)
        lower = pitch - below if (pitch - below) % 12 in mode else pitch - 5
        out.append(f"{_name(lower)}:{length}")
    return " ".join(out)


def _name(pitch):
    names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
    return names[pitch % 12] + str(pitch // 12 - 1)


def bars(text):
    return sum(length for _, length in parse(text))


# ---------------------------------------------------------------------------------------
def castle_gate():
    """Menu theme. D Dorian, 3/4, 92 bpm. Loops seamlessly."""
    p = Piece("The Castle Gate", 92, 3, seed=11)
    p.channel(0, HARP, 100, 54)
    p.channel(1, RECORDER, 102, 70)
    p.channel(2, SLOW_STRINGS, 58, 64)
    p.channel(3, VIOLIN, 84, 44)
    p.channel(4, CELLO, 82, 60)
    p.channel(5, DULCIMER, 70, 86)
    p.channel(6, BELLS, 58, 76)
    p.channel(9, 0, 72, 64)
    a1 = "D5:1 F5:.5 E5:.5 D5:1 | A5:1.5 G5:.5 F5:1 | G5:1 A5:1 C6:1 | A5:3"
    a2 = "G5:1 F5:.5 E5:.5 D5:1 | C5:1 D5:.5 E5:.5 F5:1 | E5:1 D5:1 C5:1 | D5:3"
    a1_turns = "D5:1 F5:.5 E5:.5 D5:.5 E5:.5 | A5:1.5 G5:.25 A5:.25 F5:1 | G5:1 A5:1 C6:.5 D6:.5 | A5:3"
    a2_turns = "G5:1 F5:.5 E5:.5 D5:.5 C5:.5 | C5:1 D5:.5 E5:.5 F5:1 | E5:.5 F5:.5 D5:1 C5:1 | D5:3"
    b1 = "F5:1.5 G5:.5 A5:1 | C6:2 A5:1 | B5:1 A5:1 G5:1 | A5:3"
    b2 = "C6:1 B5:.5 A5:.5 G5:1 | F5:1 G5:1 A5:1 | G5:1 F5:.5 E5:.5 C5:1 | D5:3"
    held = "A5:3 | C6:3 | D6:3 | C6:3 | E6:3 | C6:3 | C6:3 | A5:3"
    dorian = scale("D", "E", "F", "G", "A", "B", "C")
    chords = {"Dm": ("D3", "A3", "F4"), "C": ("C3", "G3", None), "Am": ("A2", "E3", "C4"),
              "G": ("G2", "D3", "B3"), "F": ("F2", "C3", "A3"), "D5": ("D3", "A3", None)}
    a_chords = ["Dm", "Dm", "C", "Am", "G", "F", "C", "D5"]
    b_chords = ["F", "Am", "G", "Am", "C", "F", "C", "D5"]
    plan = (["Dm", "Dm", "C", "D5"] + a_chords * 2 + b_chords + a_chords + ["Dm", "C", "Am", "D5"])

    for n, name in enumerate(plan):
        root, fifth, third = (midi(x) if x else None for x in chords[name])
        third = third if third else root + 19
        quiet = n < 4 or n >= 36
        for i, pitch in enumerate([root, fifth, root + 12, third, root + 12, fifth]):
            p.note(p.bar(n, i * .5), 1.6, 0, pitch, (54 if quiet else 62) + (8 if i == 0 else 0))
        if n >= 2:
            p.note(p.bar(n), 2.9, 4, root - 12 if root >= midi("C3") else root, 60 if quiet else 70)
    for n in range(0, 40, 8):  # open-fifth drone under everything
        p.chord(2, p.bar(n), ["D3", "A3"], 8 * 3 - .1, 52)
    p.note(0, 6, 6, midi("D5"), 60)

    p.line(1, p.bar(4), a1 + " " + a2, 76)
    p.line(1, p.bar(12), a1_turns + " " + a2_turns, 80)
    p.line(3, p.bar(12), organum(a1 + " " + a2, dorian), 54)
    p.line(3, p.bar(20), b1 + " " + b2, 80)
    p.line(1, p.bar(20), held, 56, legato=.98)
    p.line(1, p.bar(28), a1 + " " + a2, 84)
    p.line(5, p.bar(28), a1 + " " + a2, 62, transpose=-12, legato=.5)
    p.line(3, p.bar(28), organum(a1 + " " + a2, dorian), 60)
    p.note(p.bar(28), 6, 6, midi("D5"), 54)
    p.line(1, p.bar(36), "D5:1 F5:.5 E5:.5 D5:1 | A5:3", 58)
    for n in range(20, 36):
        p.hit(p.bar(n), LOW_DRUM, 70 if n % 2 == 0 else 58)
        p.hit(p.bar(n, 2), HIGH_DRUM, 44)
    return p, p.bar(40), dict(rt60=2.6, wet=.32, loop=True)


# ---------------------------------------------------------------------------------------
def tavern():
    """Estampie: a fast medieval dance. D Mixolydian, 6/8 at 104 dotted-quarter beats a
    minute (counted here in eighth notes). Each section has an open and a closed ending."""
    p = Piece("Tavern Estampie", 312, 6, seed=23)
    p.channel(0, RECORDER, 104, 74)
    p.channel(1, FIDDLE, 92, 48)
    p.channel(2, LUTE, 96, 36)
    p.channel(3, PIZZICATO, 92, 60)
    p.channel(4, FIDDLE, 54, 90)       # hurdy-gurdy style drone
    p.channel(5, DULCIMER, 74, 96)
    p.channel(6, BAGPIPE, 74, 62)
    p.channel(9, 0, 96, 64)
    sections = {
        1: ("D5:2 F#5:1 A5:2 F#5:1 | G5:1 A5:1 B5:1 A5:2 F#5:1 | E5:2 F#5:1 G5:2 E5:1", "D5:1 E5:1 F#5:1 E5:3",
            [("D", "D"), ("G", "D"), ("C", "C"), ("Am", "Am")]),
        2: ("A5:2 B5:1 C6:2 B5:1 | A5:1 G5:1 F#5:1 G5:3 | F#5:2 G5:1 A5:2 F#5:1", "E5:1 F#5:1 G5:1 A5:3",
            [("Am", "Am"), ("G", "G"), ("D", "D"), ("Am", "Am")]),
        3: ("D6:2 C6:1 B5:2 A5:1 | B5:1 C6:1 D6:1 A5:3 | G5:2 A5:1 B5:2 G5:1", "A5:1 G5:1 F#5:1 E5:3",
            [("G", "G"), ("G", "D"), ("Em", "Em"), ("Am", "Am")]),
    }
    closed = "E5:1 C5:1 E5:1 D5:3"
    voicing = {"D": ["D3", "A3", "D4", "F#4"], "G": ["G2", "D3", "G3", "B3"], "C": ["C3", "G3", "C4", "E4"],
               "Am": ["A2", "E3", "A3", "C4"], "Em": ["E3", "B3", "E4", "G4"]}

    def harmony(start, chords, lute=True, bass=True, sparkle=False):
        for n, halves in enumerate(chords):
            for h, name in enumerate(halves):
                beat = p.bar(start + n, 3 * h)
                if lute:
                    p.chord(2, beat, voicing[name], 2.6, 74 if h == 0 else 62, strum=.07)
                if bass:
                    p.note(beat, 1.5, 3, midi(voicing[name][0]) - 12, 86 if h == 0 else 70)
                if sparkle:
                    for i, pitch in enumerate(voicing[name][1:]):
                        p.note(beat + i, 1.8, 5, midi(pitch) + 12, 58)

    def section(start, number, players, **kw):
        """Plays a section twice: open ending, then closed ending (8 bars)."""
        body, open_end, chords = sections[number]
        for half, ending in enumerate((open_end, closed)):
            at = p.bar(start + 4 * half)
            for ch, transpose, velocity in players:
                p.line(ch, at, body + " " + ending, velocity, transpose=transpose, legato=.86, accents=6)
            end_chords = chords[:3] + ([("Am", "Am")] if half == 0 else [("C", "D")])
            harmony(start + 4 * half, end_chords, **kw)

    def drums(start, count, tambourine=False, full=True):
        for n in range(start, start + count):
            p.hit(p.bar(n), LOW_DRUM, 96)
            p.hit(p.bar(n, 3), LOW_DRUM, 80)
            if full:
                p.hit(p.bar(n, 2), HIGH_DRUM, 58)
                p.hit(p.bar(n, 5), HIGH_DRUM, 66)
            if tambourine:
                for e in (1, 4):
                    p.hit(p.bar(n, e), TAMBOURINE, 50)
                p.hit(p.bar(n, 3), TAMBOURINE, 62)

    def drone(start, count):
        p.chord(4, p.bar(start), ["D3", "A3"], count * 6 - .2, 70)

    recorder, fiddle_low, fiddle, pipes = (0, 0, 84), (1, -12, 78), (1, 0, 84), (6, 0, 70)
    drums(0, 2, full=False)
    drums(2, 2)
    harmony(2, [("D", "D"), ("D", "D")])
    section(4, 1, [recorder]);                      drums(4, 8)
    section(12, 1, [recorder, fiddle_low]);         drums(12, 8, True); drone(12, 8)
    section(20, 2, [fiddle, (0, 12, 60)], sparkle=True); drums(20, 8, True)
    section(28, 3, [pipes, recorder, fiddle_low]);  drums(28, 8, True); drone(28, 8)
    harmony(36, [("D", "D"), ("C", "C"), ("D", "D"), ("C", "D")]); drums(36, 4, full=False)
    section(40, 2, [recorder, fiddle_low], sparkle=True); drums(40, 8, True)
    section(48, 3, [pipes, recorder, fiddle_low]);  drums(48, 8, True); drone(48, 8)
    section(56, 1, [recorder, fiddle, pipes], sparkle=True); drums(56, 8, True); drone(56, 8)
    end = p.bar(64)
    p.chord(2, end, voicing["D"], 10, 84, strum=.08)
    p.note(end, 10, 3, midi("D2"), 90)
    for ch in (0, 6):
        p.note(end, 9, ch, midi("D5"), 80)
    p.note(end, 9, 1, midi("D4"), 74)
    p.hit(end, LOW_DRUM, 110)
    p.hit(end, TAMBOURINE, 80)
    return p, end + 6, dict(rt60=1.4, wet=.22)


# ---------------------------------------------------------------------------------------
def banners():
    """A processional march. A Dorian, 4/4, 100 bpm, ending on a bright A major chord."""
    p = Piece("Banners at Dawn", 100, 4, seed=37)
    p.channel(0, TRUMPET, 92, 58)
    p.channel(1, SHAWM, 100, 70)
    p.channel(2, SACKBUT, 92, 52)
    p.channel(3, TIMPANI, 100, 64)
    p.channel(4, STRINGS, 66, 64)
    p.channel(5, RECORDER, 90, 84)
    p.channel(6, LUTE, 84, 40)
    p.channel(7, TRUMPET, 76, 78)      # second trumpet
    p.channel(9, 0, 92, 64)
    dorian = scale("A", "B", "C", "D", "E", "F#", "G")
    fanfare1 = "A4:.5 A4:.5 E5:1 A5:2 | G5:.75 E5:.25 D5:1 E5:2"
    fanfare2 = "A4:.5 A4:.5 E5:1 A5:1.5 B5:.5 | C6:1 B5:.5 A5:.5 A5:2"
    tune_a = ("A4:1 C5:.5 D5:.5 E5:1 E5:1 | G5:1 F#5:.5 E5:.5 D5:2 | E5:1 D5:.5 C5:.5 B4:1 G4:1 | A4:4 | "
              "C5:1 D5:.5 E5:.5 G5:1 A5:1 | G5:.5 F#5:.5 E5:1 D5:2 | D5:1 B4:1 G4:1 B4:1 | A4:4")
    tune_b = ("E5:1.5 F#5:.5 G5:1 A5:1 | B5:2 A5:2 | G5:1 F#5:1 E5:1 D5:1 | E5:4 | "
              "A5:1 G5:.5 F#5:.5 E5:1 D5:1 | C5:1 D5:1 E5:2 | D5:1 C5:.5 B4:.5 G4:1 B4:1 | A4:4")
    descant = "B5:4 | D6:4 | A5:4 | B5:4 | F#5:4 | E6:2 G5:2 | B5:2 D6:2 | C6:4"
    a_chords = [["Am"], ["G", "D"], ["C", "G"], ["Am"], ["C"], ["D"], ["G"], ["Am"]]
    b_chords = [["Em"], ["G"], ["Em"], ["E5"], ["D"], ["C"], ["G"], ["Am"]]
    roots = {"Am": ("A2", "E2"), "D": ("D3", "A2"), "C": ("C3", "G2"), "G": ("G2", "D3"),
             "Em": ("E2", "B2"), "E5": ("E2", "B2")}
    pads = {"Am": ["A3", "C4", "E4"], "D": ["A3", "D4", "F#4"], "C": ["G3", "C4", "E4"], "G": ["G3", "B3", "D4"],
            "Em": ["E3", "B3", "E4"], "E5": ["E3", "B3", "E4"]}

    def bass(start, chords, velocity=84):
        for n, names in enumerate(chords):
            if len(names) == 1:
                root, fifth = roots[names[0]]
                p.note(p.bar(start + n), 1.8, 2, midi(root), velocity)
                p.note(p.bar(start + n, 2), 1.8, 2, midi(fifth), velocity - 10)
            else:
                for h, name in enumerate(names):
                    p.note(p.bar(start + n, 2 * h), 1.8, 2, midi(roots[name][0]), velocity - 4 * h)

    def lute(start, chords):
        for n, names in enumerate(chords):
            for beat in (.5, 1.5, 2.5, 3.5):
                name = names[min(len(names) - 1, int(beat // 2))]
                p.chord(6, p.bar(start + n, beat), pads[name], .35, 58, strum=.02)

    def pad(start, chords):
        for n, names in enumerate(chords):
            for h, name in enumerate(names):
                p.chord(4, p.bar(start + n, 4 * h / len(names)), pads[name], 4 / len(names) - .05, 62)

    def march(start, count, light=False):
        for n in range(start, start + count):
            p.hit(p.bar(n), KICK, 88)
            p.hit(p.bar(n, 2), KICK, 72)
            if light:
                for beat in (1, 3):
                    p.hit(p.bar(n, beat), RIM, 56)
                continue
            for beat, velocity in ((0, 74), (1, 52), (1.5, 46), (2, 66), (3, 52), (3.5, 46), (3.75, 58)):
                p.hit(p.bar(n, beat), TABOR, velocity)

    def fanfare(start, text, roll=True):
        p.line(0, p.bar(start), text, 92, legato=.85)
        p.line(7, p.bar(start), organum(text, dorian), 72, legato=.85)
        for n in range(start, start + int(bars(text) / 4)):
            p.note(p.bar(n), .8, 3, midi("A2"), 96)
            p.note(p.bar(n, 2), .8, 3, midi("E2"), 80)
        if roll:
            last = p.bar(start + int(bars(text) / 4) - 1, 2)
            for i in range(8):
                p.note(last + i * .25, .3, 3, midi("A2"), 50 + i * 7, humanize=.002)

    fanfare(0, fanfare1 + " " + fanfare2)
    p.line(1, p.bar(4), tune_a, 86, accents=4);  bass(4, a_chords); march(4, 8)
    p.line(1, p.bar(12), tune_a, 90, accents=4); bass(12, a_chords); march(12, 8); lute(12, a_chords)
    p.line(7, p.bar(12), organum(tune_a, dorian), 64)
    p.line(1, p.bar(20), tune_b, 84, accents=4); bass(20, b_chords, 74); march(20, 8, light=True)
    pad(20, b_chords); p.line(5, p.bar(20), descant, 70, legato=.97)
    fanfare(28, fanfare1)
    p.line(1, p.bar(30), tune_a, 94, accents=4); p.line(0, p.bar(30), tune_a, 74, legato=.9)
    p.line(5, p.bar(30), tune_a, 66, transpose=12)
    bass(30, a_chords, 90); march(30, 8); lute(30, a_chords); pad(30, a_chords)
    fanfare(38, fanfare2, roll=False)
    end = p.bar(40)
    for ch, notes, velocity in ((0, ["A4", "C#5", "E5"], 96), (7, ["A3", "E4"], 80), (4, ["A3", "C#4", "E4", "A4"], 74),
                                (1, ["A4"], 92), (5, ["A5"], 74), (2, ["A2"], 92)):
        p.chord(ch, end, notes, 4, velocity)
    for i in range(16):
        p.note(end + i * .25, .3, 3, midi("A2"), 54 + i * 3, humanize=.002)
    p.hit(end + 4, KICK, 100)
    p.note(end + 4, 1, 3, midi("A2"), 110)
    return p, end + 5, dict(rt60=2.2, wet=.26)


# ---------------------------------------------------------------------------------------
def cloister():
    """A calm chant for long thinks. A Dorian, 4/4, 66 bpm, over an organ drone, with a
    second voice in parallel organum and the monastery bell at each verse."""
    p = Piece("Cloister Bells", 66, 4, seed=53)
    p.channel(0, CHOIR, 96, 60)
    p.channel(1, VOICES, 76, 70)
    p.channel(2, ORGAN, 50, 64)
    p.channel(3, HARP, 88, 40)
    p.channel(4, FLUTE, 74, 88)
    p.channel(5, BELLS, 62, 80)
    dorian = scale("A", "B", "C", "D", "E", "F#", "G")
    phrases = [
        "A4:1 C5:1 D5:1 E5:2 D5:1 C5:1 D5:1 E5:4 r:4",
        "G5:1 E5:1 D5:1 C5:1 D5:2 C5:1 A4:1 B4:1.5 C5:.5 A4:3 r:3",
        "E5:1 F#5:1 G5:1 A5:2 G5:1 E5:1 F#5:.5 G5:.5 E5:2 D5:1 E5:3 r:2",
        "C5:1 D5:1 E5:1 D5:1 C5:1 B4:1 A4:2 G4:1 B4:1 C5:1 B4:1 A4:4",
    ]
    verse = " ".join(phrases)
    harmony = ["A5", "A5", "G", "A5", "C", "G", "Am", "A5", "D", "D", "Em", "A5", "C", "G", "Am", "A5"]
    # Open fifths and octaves, no thirds: the chant's own line supplies the colour.
    voicing = {"A5": ["A2", "E3", "A3", "E4"], "G": ["G2", "D3", "G3", "D4"], "Am": ["A2", "E3", "A3", "E4"],
               "C": ["C3", "G3", "C4", "G4"], "D": ["D3", "A3", "D4", "A4"], "Em": ["E3", "B3", "E4", "B4"]}

    def harp(start, plan, velocity=60):
        for n, name in enumerate(plan):
            for i, pitch in enumerate(voicing[name]):
                p.note(p.bar(start + n, i), 3.4, 3, midi(pitch), velocity + (6 if i == 0 else 0))

    def bell(bar):
        p.note(p.bar(bar), 8, 5, midi("A4"), 70)

    p.chord(2, 0, ["A2", "E3"], 52 * 4 - .2, 60)
    p.chord(2, p.bar(44), ["A3"], 12 * 4 - .2, 52)
    bell(0)
    harp(0, ["A5", "A5", "G", "A5"], 54)
    p.line(0, p.bar(4), verse, 72, legato=.97)
    bell(4)
    harp(20, harmony)
    p.line(0, p.bar(20), verse, 76, legato=.97)
    p.line(1, p.bar(20), organum(verse, dorian), 62, legato=.97)
    bell(20)
    harp(36, harmony[8:])
    p.line(4, p.bar(36), phrases[2] + " " + phrases[3], 70, legato=.95)
    harp(44, harmony, 64)
    bell(44)
    p.line(0, p.bar(44), verse, 82, legato=.97)
    p.line(1, p.bar(44), organum(verse, dorian), 66, legato=.97)
    p.line(4, p.bar(44), verse, 52, transpose=12, legato=.95)
    end = p.bar(60)
    p.chord(0, end, ["A4"], 8, 66)
    p.chord(1, end, ["E4", "A3"], 8, 56)
    harp(60, ["A5", "A5"], 52)
    bell(60)
    return p, end + 8, dict(rt60=3.8, wet=.4)


TRACKS = {"gate": (castle_gate, "opening.ogg"), "tavern": (tavern, "tavern.ogg"),
          "banners": (banners, "banners.ogg"), "cloister": (cloister, "cloister.ogg")}

if __name__ == "__main__":
    for name in sys.argv[1:] or TRACKS:
        build, file = TRACKS[name]
        piece, length, options = build()
        seconds = piece.render(ASSETS / file, length, **options)
        print(f"{piece.title}: {seconds:.0f} s -> {file}")
