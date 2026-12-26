#!/usr/bin/env python3
"""VOICEVOX ENGINE (HTTP) で台本テキストから wav を作る。標準ライブラリのみ。"""
import argparse
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

# エンジン既定は24kHz。動画編集側で48kHz前提なので audio_query 側で指定する（ffmpeg不要）。
OUTPUT_SAMPLING_RATE = 48000


def request(base_url, method, path, params=None, body=None):
    url = base_url + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    data = json.dumps(body).encode() if body is not None else (b"" if method == "POST" else None)
    headers = {"Content-Type": "application/json"} if body is not None else {}
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            return res.read()
    except urllib.error.URLError as error:
        sys.exit(f"VOICEVOXエンジンに接続できない ({url}): {error}")


def synthesize(base_url, text, speaker, speed):
    query = json.loads(request(base_url, "POST", "/audio_query", {"text": text, "speaker": speaker}))
    query["speedScale"] = speed
    query["outputSamplingRate"] = OUTPUT_SAMPLING_RATE
    return request(base_url, "POST", "/synthesis", {"speaker": speaker}, query)


def list_speakers(base_url):
    for speaker in json.loads(request(base_url, "GET", "/speakers")):
        for style in speaker["styles"]:
            print(f'{style["id"]:>4}  {speaker["name"]} / {style["name"]}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:50021")
    parser.add_argument("--list-speakers", action="store_true")
    parser.add_argument("--speaker", type=int, default=3)
    parser.add_argument("--speed", type=float, default=1.15)
    parser.add_argument("--text")
    parser.add_argument("--out", type=Path, default=Path("out.wav"))
    parser.add_argument("--input", type=Path, help="1行=1セリフのテキスト")
    parser.add_argument("--out-dir", type=Path, default=Path("wav"))
    args = parser.parse_args()

    if args.list_speakers:
        list_speakers(args.base_url)
    elif args.input:
        args.out_dir.mkdir(parents=True, exist_ok=True)
        lines = [line.strip() for line in args.input.read_text(encoding="utf-8").splitlines()]
        for index, line in enumerate((l for l in lines if l), start=1):
            path = args.out_dir / f"{index:03d}.wav"
            path.write_bytes(synthesize(args.base_url, line, args.speaker, args.speed))
            print(f"{path}  {line}")
    elif args.text:
        args.out.write_bytes(synthesize(args.base_url, args.text, args.speaker, args.speed))
        print(args.out)
    else:
        parser.error("--text / --input / --list-speakers のどれかが必要")


if __name__ == "__main__":
    main()
