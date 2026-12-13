"""A small score-to-audio engine for the Chess Studio soundtrack.

Notes are written as text, e.g. "D5:1 F#5:.5 r:.5" (pitch:beats, r = rest), placed on a
timeline of beats, played through FluidSynth with the FluidR3 General MIDI soundfont, then
given a convolution reverb and a fixed loudness. Each piece keeps one tempo throughout.
"""
import ctypes as ct
import random
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, oaconvolve, sosfilt

RATE = 44100
SOUNDFONT = b"/usr/share/sounds/sf2/FluidR3_GM.sf2"
STEPS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def midi(name):
    """'F#5' -> 78, 'Bb4' -> 70, 'C4' -> 60."""
    step, rest = STEPS[name[0]], name[1:]
    while rest and rest[0] in "#b":
        step += 1 if rest[0] == "#" else -1
        rest = rest[1:]
    return 12 * (int(rest) + 1) + step


def parse(text):
    """'D5:1 F5:.5 r:1' -> [(62+12, 1.0), (77, .5), (None, 1.0)]"""
    out = []
    for token in text.split():
        if token == "|":  # bar lines are only there for reading
            continue
        name, length = token.split(":")
        out.append((None if name == "r" else midi(name), float(length)))
    return out


class Piece:
    def __init__(self, title, bpm, meter, seed=1):
        self.title, self.bpm, self.meter = title, bpm, meter
        self.events, self.setup = [], []
        self.rng = random.Random(seed)

    def bar(self, n, beat=0.0):
        """Beat position of bar n (counted from 0) plus an offset in beats."""
        return n * self.meter + beat

    def seconds(self, beats):
        return beats * 60.0 / self.bpm

    def channel(self, ch, program, volume=100, pan=64, bank=0):
        self.setup.append((ch, program, volume, pan, bank))

    def note(self, beat, length, ch, pitch, velocity, humanize=0.008):
        if pitch is None:
            return
        start = self.seconds(beat) + (self.rng.uniform(-humanize, humanize) if beat > 0 else 0)
        velocity = max(1, min(127, int(velocity + self.rng.randint(-5, 5))))
        self.events.append((max(0.0, start), 1, ch, pitch, velocity))
        self.events.append((start + self.seconds(length), 0, ch, pitch, 0))

    def line(self, ch, beat, text, velocity=80, transpose=0, legato=0.92, accents=None):
        """Plays a melody from `beat`; returns the beat where it ends."""
        for pitch, length in parse(text):
            accent = accents and abs((beat / accents) - round(beat / accents)) < 1e-6
            if pitch is not None:
                self.note(beat, length * legato, ch, pitch + transpose, velocity + (8 if accent else 0))
            beat += length
        return beat

    def chord(self, ch, beat, names, length, velocity=70, strum=0.0):
        for i, name in enumerate(names):
            self.note(beat + i * strum, length - i * strum, ch, midi(name) if isinstance(name, str) else name, velocity)

    def hit(self, beat, drum, velocity):
        self.note(beat, 0.25, 9, drum, velocity, humanize=0.004)

    # ---- rendering -------------------------------------------------------------
    def _synthesize(self, total_seconds):
        lib = ct.CDLL("libfluidsynth.so.3")
        P, I, D = ct.c_void_p, ct.c_int, ct.c_double

        def bind(name, result, *args):
            f = getattr(lib, name)
            f.restype, f.argtypes = result, args
            return f

        settings = bind("new_fluid_settings", P)()
        bind("fluid_settings_setnum", I, P, ct.c_char_p, D)(settings, b"synth.sample-rate", RATE)
        bind("fluid_settings_setint", I, P, ct.c_char_p, I)(settings, b"synth.reverb.active", 0)
        bind("fluid_settings_setint", I, P, ct.c_char_p, I)(settings, b"synth.chorus.active", 0)
        bind("fluid_settings_setint", I, P, ct.c_char_p, I)(settings, b"synth.polyphony", 512)
        synth = bind("new_fluid_synth", P, P)(settings)
        font = bind("fluid_synth_sfload", I, P, ct.c_char_p, I)(synth, SOUNDFONT, 1)
        assert font >= 0, "FluidR3_GM.sf2 not found (install fluid-soundfont-gm)"
        program = bind("fluid_synth_program_select", I, P, I, I, I, I)
        cc = bind("fluid_synth_cc", I, P, I, I, I)
        on = bind("fluid_synth_noteon", I, P, I, I, I)
        off = bind("fluid_synth_noteoff", I, P, I, I)
        write = bind("fluid_synth_write_float", I, P, I, P, I, I, P, I, I)
        for ch, prog, volume, pan, bank in self.setup:
            if ch != 9:
                program(synth, ch, font, bank, prog)
            cc(synth, ch, 7, volume)
            cc(synth, ch, 10, pan)
        frames = int(total_seconds * RATE)
        left = np.zeros(frames, np.float32)
        right = np.zeros(frames, np.float32)
        position, active = 0, {}
        # Note-offs before note-ons at the same moment; a repeated key only stops when
        # every overlapping copy of it has ended.
        for time, kind, ch, pitch, velocity in sorted(self.events, key=lambda e: (e[0], e[1])):
            target = min(frames, int(time * RATE))
            if target > position:
                n = target - position
                write(synth, n, left[position:].ctypes.data, 0, 1, right[position:].ctypes.data, 0, 1)
                position = target
            key = (ch, pitch)
            if kind:
                active[key] = active.get(key, 0) + 1
                on(synth, ch, pitch, velocity)
            elif active.get(key):
                active[key] -= 1
                if not active[key]:
                    off(synth, ch, pitch)
        if frames > position:
            write(synth, frames - position, left[position:].ctypes.data, 0, 1, right[position:].ctypes.data, 0, 1)
        return np.stack([left, right], axis=1)

    def render(self, out, length_beats, rt60=2.0, wet=0.25, loop=False, tail=4.0, target_lufs=-18.0):
        """Renders length_beats of music to `out` (.ogg, Opus). With loop=True the reverb
        and note tails that run past the end are folded back onto the start, so the file
        loops without a seam."""
        body = self.seconds(length_beats)
        dry = self._synthesize(body + tail + rt60)
        mix = dry + wet * reverb(dry, rt60, self.rng.randrange(1 << 30))
        mix = sosfilt(butter(2, 35, "highpass", fs=RATE, output="sos"), mix, axis=0)
        n = int(body * RATE)
        if loop:
            spill = mix[n:]
            mix = mix[:n].copy()
            mix[:len(spill)] += spill[:n]
        else:
            # End with the reverb tail, faded to silence.
            end = min(len(mix), n + int((tail + rt60) * RATE))
            mix = mix[:end].copy()
            fade = int(1.5 * RATE)
            mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
        encode(mix, out, self.title, target_lufs)
        return len(mix) / RATE


def reverb(x, rt60, seed):
    """Stereo hall reverb: decaying noise, darker as it fades, after a short pre-delay."""
    rng = np.random.default_rng(seed)
    length = int(rt60 * 1.1 * RATE)
    t = np.arange(length) / RATE
    out = np.empty_like(x)
    lowpass = butter(1, 3500, "lowpass", fs=RATE, output="sos")
    for side in range(2):
        noise = rng.standard_normal(length).astype(np.float32)
        dark = sosfilt(lowpass, noise)
        bright = noise - dark
        ir = dark * np.exp(-6.9 * t / rt60) + bright * np.exp(-6.9 * t / (rt60 * 0.35))
        ir[: int(0.018 * RATE)] = 0  # pre-delay
        ir /= np.sqrt(np.sum(ir ** 2))
        out[:, side] = oaconvolve(x[:, side], ir.astype(np.float32))[: len(x)]
    return out


def loudness(path):
    """Integrated loudness (LUFS) as measured by ffmpeg's EBU R128 meter."""
    result = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128", "-f", "null", "-"],
                            capture_output=True, text=True)
    summary = result.stderr[result.stderr.rfind("Summary:"):]
    return float(summary.split("I:")[1].split("LUFS")[0])


def encode(mix, out, title, target_lufs):
    """Fixed gain to the target loudness (a static gain keeps loops seamless), peaks kept
    under -1 dBFS, then Opus in an Ogg file."""
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "mix.wav"

        def save(data):
            pcm = np.clip(data, -1, 1)
            with wave.open(str(wav), "wb") as w:
                w.setnchannels(2)
                w.setsampwidth(2)
                w.setframerate(RATE)
                w.writeframes((pcm * 32767).astype("<i2").tobytes())

        mix = mix / max(1e-9, np.abs(mix).max()) * 0.5
        save(mix)
        gain = 10 ** ((target_lufs - loudness(wav)) / 20)
        peak = np.abs(mix).max() * gain
        if peak > 0.89:
            gain *= 0.89 / peak
        save(mix * gain)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav), "-ar", "48000", "-c:a", "libopus",
                        "-b:a", "112k", "-metadata", f"title={title}", "-metadata", "artist=Chess Studio", str(out)],
                       check=True)
