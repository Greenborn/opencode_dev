#!/usr/bin/env python3
"""Sintetiza texto en español con Kitten TTS 2 Mini (ONNX int4) sin PyTorch.

Dependencias: onnxruntime, numpy, phonemizer, espeakng_loader.
Replica el camino español de kittenml (phonemize_v1/v2 + KittenTTS2Tiny).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import wave
from pathlib import Path

import espeakng_loader
import numpy as np
import onnxruntime as ort
import phonemizer
from phonemizer.backend.espeak.wrapper import EspeakWrapper

EspeakWrapper.set_library(espeakng_loader.get_library_path())
os.environ.setdefault("ESPEAK_DATA_PATH", espeakng_loader.get_data_path())
if hasattr(EspeakWrapper, "set_data_path"):
    EspeakWrapper.set_data_path(espeakng_loader.get_data_path())

SAMPLE_RATE = 24000
GAP_S = 0.15
END_TOKEN = 10
MAX_PHON = 350
SENT_MULTI = re.compile(r"(?<=[.!?…।])\s+|(?<=[。！？])")

ESPEAK_VOICE = {"es": "es"}

FOLD = {
    "\u032a": "", "\u0329": "", "\u030d": "", "\u032f": "",
    "\u026d": "l", "\u026b": "l", "\u0275": "\u00f8", "\u03b5": "\u025b",
    "\u0005": "", "\u0006": "", "\u0007": "", "\u0008": "",
    "{": "", "}": "", "[": "", "]": "",
    "\u00bf": "", "\u00a1": "", "\u202f": " ",
    "\u2009": " ", "\t": " ",
    "\u00ab": "", "\u00bb": "", "\u2018": "", "\u2019": "",
    "'": "", "~": "", "\u00b7": "", "#": "", "g": "\u0261",
}

def _e2m():
    return sorted({
        "a^ɪ": "I", "a^ʊ": "W", "d^z": "ʣ", "d^ʒ": "ʤ", "e^ɪ": "A",
        "o^ʊ": "O", "ə^ʊ": "Q", "s^s": "S", "t^s": "ʦ", "t^ʃ": "ʧ", "ɔ^ɪ": "Y",
    }.items())


class EspeakG2P:
    def __init__(self, language: str):
        self.language = language
        self.backend = phonemizer.backend.EspeakBackend(
            language=language, preserve_punctuation=True, with_stress=True,
            tie="^", language_switch="remove-flags",
        )
        self.e2m = _e2m()

    def __call__(self, text: str) -> str:
        text = text.replace("«", "\u201c").replace("»", "\u201d")
        text = text.replace("(", "«").replace(")", "»")
        ps = self.backend.phonemize([text])
        if not ps:
            return ""
        ps = ps[0].strip()
        for old, new in self.e2m:
            ps = ps.replace(old, new)
        ps = ps.replace("^", "").replace("-", "")
        ps = ps.replace("«", "(").replace("»", ")")
        return ps


def fold_phonemes(ps: str) -> str:
    ps = (ps or "").strip()
    for src, dst in FOLD.items():
        if src in ps:
            ps = ps.replace(src, dst)
    return ps


def phonemize(g2p: EspeakG2P, text: str) -> str:
    return fold_phonemes(g2p(text))


def _wrap(ps: str):
    while len(ps) > MAX_PHON:
        cut = ps.rfind(" ", 0, MAX_PHON)
        cut = cut if cut > 0 else MAX_PHON
        yield ps[:cut]
        ps = ps[cut:].strip()
    if ps:
        yield ps


def chunks_for(g2p: EspeakG2P, text: str) -> list[str]:
    whole = phonemize(g2p, text)
    if len(whole) <= MAX_PHON:
        return [whole] if whole else []
    chunks, cur = [], ""
    for sent in SENT_MULTI.split(text):
        if not sent.strip():
            continue
        ps_sent = phonemize(g2p, sent)
        for ps in _wrap(ps_sent):
            if cur and len(cur) + 1 + len(ps) > MAX_PHON:
                chunks.append(cur)
                cur = ps
            else:
                cur = f"{cur} {ps}".strip()
    if cur:
        chunks.append(cur)
    return chunks


def tokens_for(phonemes: str, vocab: dict) -> list[int]:
    ids = []
    for ch in phonemes:
        if ch in vocab:
            ids.append(vocab[ch])
        elif ch in "()":
            ids.append(vocab[","])
    return [0] + ids + [END_TOKEN, 0]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dir", required=True)
    parser.add_argument("--language", default="es")
    parser.add_argument("--voice", required=True)
    parser.add_argument("--speed", type=float, default=1.0)
    parser.add_argument("--output", required=True)
    parser.add_argument("--model", default="kitten_tts_2_mini_int4.onnx")
    parser.add_argument("--vocab", default="vocab.json")
    parser.add_argument("--voices", default="voices_es.npz")
    args = parser.parse_args()

    root = Path(args.dir)
    with open(root / args.vocab, encoding="utf-8") as f:
        vocab = json.load(f)
    with np.load(root / args.voices) as z:
        if args.voice not in z.files:
            raise SystemExit(f"Voz desconocida: {args.voice}. Disponibles: {', '.join(z.files)}")
        pack = z[args.voice].astype(np.float32)
    if args.language not in ESPEAK_VOICE:
        raise SystemExit(f"Idioma no soportado por este integrador de Kitten TTS 2: {args.language}")

    text = sys.stdin.read()
    if not text.strip():
        raise SystemExit("El texto está vacío")
    g2p = EspeakG2P(ESPEAK_VOICE[args.language])
    chunks = chunks_for(g2p, text)
    if not chunks:
        raise SystemExit("No se generaron fonemas para el texto")

    opciones = ort.SessionOptions()
    session = ort.InferenceSession(str(root / args.model), opciones, providers=["CPUExecutionProvider"])
    speed = np.array([float(args.speed)], dtype=np.float32)
    gap = np.zeros(int(GAP_S * SAMPLE_RATE), dtype=np.float32)
    salida = []

    for indice, phonemes in enumerate(chunks):
        tok = tokens_for(phonemes, vocab)
        if len(tok) <= 2:
            continue
        fila = min(len(tok) - 1, pack.shape[0] - 1)
        style = pack[fila][None].astype(np.float32)
        wav, dur = session.run(None, {
            "input_ids": np.array([tok], dtype=np.int64),
            "style": style,
            "speed": speed,
        })
        w = np.clip(wav.astype(np.float32), -1, 1)
        total = int(np.sum(dur))
        spf = max(1, round(len(w) / max(total, 1)))
        lead = 0 if indice == 0 else max(0, int(dur[0]) - 1) * spf
        trail = max(0, int(dur[-1]) - 1) * spf
        if lead + trail + spf < len(w):
            w = w[lead: len(w) - trail] if trail else w[lead:]
        w = np.ascontiguousarray(w)
        f = min(120, len(w) // 8)
        if f:
            w[:f] *= np.linspace(0, 1, f, dtype=np.float32)
            w[-f:] *= np.linspace(1, 0, f, dtype=np.float32)
        salida.extend([w, gap])

    if not salida:
        raise SystemExit("El modelo no devolvió audio")
    audio = np.concatenate(salida[:-1])
    audio = np.clip(audio, -1, 1)
    datos = (audio * 32767.0).astype("<i2").tobytes()
    with wave.open(args.output, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(SAMPLE_RATE)
        wav_file.writeframes(datos)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception as exc:  # noqa: BLE001
        print(f"Error: {exc}", file=sys.stderr)
        sys.exit(1)
