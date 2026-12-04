#!/bin/sh
# Cập nhật HistoMind lên VPS từ máy phát triển: gửi mã nguồn của commit hiện tại (HEAD), build, chạy test, khởi động lại.
# Dùng: sh deploy/deploy.sh [ssh-host]   (mặc định: histomind-vps trong ~/.ssh/config)
# Lần đầu chạy deploy/setup-server.sh trên VPS trước. Biến môi trường máy chủ nằm ở /etc/histomind/histomind.env.
set -eu
HOST=${1:-histomind-vps}
REV=$(git rev-parse --short HEAD)
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "Có thay đổi chưa commit; chỉ commit HEAD ($REV) được gửi lên." >&2
fi

echo "== Gửi mã nguồn $REV lên $HOST"
git -c core.autocrlf=false archive --format=tar HEAD | ssh "$HOST" "set -e; rm -rf /opt/histomind/app.new; mkdir -p /opt/histomind/app.new; tar -x -C /opt/histomind/app.new"

ssh "$HOST" "REV=$REV sh -s" <<'EOF'
set -eu
cd /opt/histomind/app.new
echo "== Cài thư viện và build"
npm ci --no-audit --no-fund --loglevel=error
npm run build --silent
echo "== Chạy test"
npm test --silent >/tmp/histomind-test.log 2>&1 || { tail -40 /tmp/histomind-test.log; echo "Test lỗi, giữ nguyên bản đang chạy."; exit 1; }
grep -E '^# (pass|fail)' /tmp/histomind-test.log
npm prune --omit=dev --no-audit --no-fund --loglevel=error
echo "$REV" > REVISION
cd /opt/histomind
rm -rf app.old
[ -d app ] && mv app app.old
mv app.new app
install -m 644 app/deploy/histomind.service app/deploy/histomind-backup.service app/deploy/histomind-backup.timer /etc/systemd/system/
[ -f /etc/caddy/Caddyfile.histomind-custom ] || install -m 644 app/deploy/Caddyfile /etc/caddy/Caddyfile
systemctl daemon-reload
systemctl enable --now histomind-backup.timer >/dev/null
systemctl enable histomind >/dev/null
systemctl restart histomind
systemctl reload caddy || systemctl restart caddy
# Giọng đọc: chỉ khởi động lại khi mã máy chủ giọng đọc đổi (nạp model mất khoảng 20–40 giây).
if [ -x /opt/histomind-tts/.venv/bin/python ]; then
  install -m 644 app/deploy/histomind-tts.service /etc/systemd/system/
  systemctl daemon-reload
  systemctl enable histomind-tts >/dev/null
  if ! systemctl is-active -q histomind-tts || ! cmp -s app/tts-server/server.py app.old/tts-server/server.py; then systemctl restart histomind-tts; fi
fi
sleep 2
systemctl is-active histomind
curl -fsS -o /dev/null -w "Trang chủ: HTTP %{http_code}\n" http://127.0.0.1:4173/
EOF
echo "== Đã triển khai $REV"
