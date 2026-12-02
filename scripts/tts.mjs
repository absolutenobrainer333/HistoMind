// Khởi động máy chủ giọng đọc VieNeu-TTS (Python) trong tts-server/.venv.
// Lần đầu: python -m venv tts-server/.venv  rồi  tts-server/.venv/Scripts/python -m pip install -r tts-server/requirements.txt
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const candidates = [path.join('tts-server', '.venv', 'Scripts', 'python.exe'), path.join('tts-server', '.venv', 'bin', 'python')];
const python = candidates.find(p => fs.existsSync(p));
if (!python) {
  console.error('Chưa có môi trường Python cho giọng đọc. Chạy lần lượt:\n  python -m venv tts-server/.venv\n  tts-server/.venv/Scripts/python -m pip install -r tts-server/requirements.txt   (macOS/Linux: tts-server/.venv/bin/python ...)');
  process.exit(1);
}
const child = spawn(python, [path.join('tts-server', 'server.py')], {stdio: 'inherit', env: {...process.env, PYTHONIOENCODING: 'utf-8'}});
child.on('exit', code => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
