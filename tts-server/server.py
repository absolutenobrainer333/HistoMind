"""Máy chủ giọng đọc nhân vật cho HistoMind, dùng VieNeu-TTS (Apache 2.0).

Chạy trên GPU NVIDIA (PyTorch CUDA) nếu venv có torch bản CUDA, ngược lại chạy ONNX trên CPU.

Chỉ nghe trên 127.0.0.1. Ứng dụng HistoMind gọi tới đây qua /api/tts (đã kiểm tra đăng nhập, độ dài, giới hạn lượt).

  GET  /health      -> {"ready": bool, "voices": [...], "sampleRate": int}
  POST /synthesize  {"text": "...", "voice": "Thiện Minh"} -> audio/wav

Chạy: tts-server/.venv/Scripts/python tts-server/server.py   (hoặc: npm run tts)
Biến môi trường: TTS_PORT (mặc định 8765), VIENEU_MODE (v3turbo | v3nano), VIENEU_PRECISION (fp32 | int8, chỉ CPU),
VIENEU_DEVICE (auto | cuda | cpu; mặc định auto = dùng GPU nếu có).
"""
import io
import json
import os
import sys
import threading
import time
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import soundfile as sf

PORT = int(os.environ.get("TTS_PORT", "8765"))
MAX_CHARS = 600
CACHE_SIZE = 128

state = {"tts": None, "voices": set(), "rate": 48000, "error": None, "backend": None}
lock = threading.Lock()  # chỉ chạy một luồng sinh giọng mỗi lúc
cache: "OrderedDict[tuple[str, str], bytes]" = OrderedDict()


def load_model() -> None:
    try:
        started = time.time()
        from vieneu import Vieneu

        kwargs = {}
        if os.environ.get("VIENEU_MODE"):
            kwargs["mode"] = os.environ["VIENEU_MODE"]
        if os.environ.get("VIENEU_PRECISION"):
            kwargs["precision"] = os.environ["VIENEU_PRECISION"]
        if os.environ.get("VIENEU_DEVICE") and kwargs.get("mode", "v3turbo") == "v3turbo":
            kwargs["device"] = os.environ["VIENEU_DEVICE"]
        tts = Vieneu(**kwargs)
        state["voices"] = {voice_id for _, voice_id in tts.list_preset_voices()}
        state["rate"] = int(getattr(tts, "sample_rate", 24000 if kwargs.get("mode") == "v3nano" else 48000))
        backend = getattr(tts, "backend", "onnx")
        state["backend"] = "gpu (pytorch/cuda)" if backend == "pytorch" else "cpu (onnx)"
        state["tts"] = tts
        print(f"[tts] Đã nạp VieNeu-TTS sau {time.time() - started:.1f}s, {len(state['voices'])} giọng, chạy trên {state['backend']}.", flush=True)
    except Exception as exc:  # ghi lại để /health báo lỗi rõ ràng
        state["error"] = f"{type(exc).__name__}: {exc}"
        print("[tts] Không nạp được model:", state["error"], file=sys.stderr, flush=True)


def synthesize(text: str, voice: str) -> bytes:
    key = (voice, text)
    if key in cache:
        cache.move_to_end(key)
        return cache[key]
    with lock:
        audio = state["tts"].infer(text, voice=voice)
    buffer = io.BytesIO()
    sf.write(buffer, audio, state["rate"], format="WAV", subtype="PCM_16")
    data = buffer.getvalue()
    cache[key] = data
    if len(cache) > CACHE_SIZE:
        cache.popitem(last=False)
    return data


class Handler(BaseHTTPRequestHandler):
    server_version = "HistoMindTTS/1.0"

    def log_message(self, fmt, *args):  # không ghi nội dung câu chữ vào log
        pass

    def send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path != "/health":
            return self.send_json(404, {"error": "not found"})
        self.send_json(200, {"ready": state["tts"] is not None, "error": state["error"], "backend": state["backend"], "voices": sorted(state["voices"]), "sampleRate": state["rate"]})

    def do_POST(self):
        if self.path != "/synthesize":
            return self.send_json(404, {"error": "not found"})
        if state["tts"] is None:
            return self.send_json(503, {"error": "model chưa sẵn sàng"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 8000:
                raise ValueError("kích thước không hợp lệ")
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            text = str(body.get("text", "")).strip()
            voice = str(body.get("voice", ""))
            if not text or len(text) > MAX_CHARS:
                raise ValueError("văn bản cần 1–600 ký tự")
            if voice not in state["voices"]:
                raise ValueError("giọng không có trong danh sách")
        except (ValueError, json.JSONDecodeError) as exc:
            return self.send_json(400, {"error": str(exc)})
        try:
            data = synthesize(text, voice)
        except Exception as exc:
            print("[tts] Lỗi khi sinh giọng:", type(exc).__name__, file=sys.stderr, flush=True)
            return self.send_json(500, {"error": "không sinh được giọng"})
        self.send_response(200)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    threading.Thread(target=load_model, daemon=True).start()
    # Trên Windows, SO_REUSEADDR cho phép hai tiến trình cùng nghe một cổng: tắt để lần chạy thứ hai báo lỗi rõ ràng.
    ThreadingHTTPServer.allow_reuse_address = sys.platform != "win32"
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError as exc:
        print(f"[tts] Cổng {PORT} đang bận (máy chủ giọng đọc khác đang chạy?): {exc}", file=sys.stderr, flush=True)
        sys.exit(1)
    print(f"[tts] Máy chủ giọng đọc: http://127.0.0.1:{PORT} (đang nạp model…)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
