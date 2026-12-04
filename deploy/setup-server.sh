#!/bin/sh
# Cài đặt máy chủ HistoMind trên Ubuntu (24.04/26.04). Chạy bằng root; chạy lại nhiều lần vẫn an toàn.
set -eu
export DEBIAN_FRONTEND=noninteractive

echo "== Gói hệ thống"
apt-get update -qq
apt-get install -y -qq nodejs npm caddy sqlite3 ufw >/dev/null

echo "== Swap 2 GB"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== Tài khoản và thư mục"
id histomind >/dev/null 2>&1 || useradd --system --home /var/lib/histomind --shell /usr/sbin/nologin histomind
install -d -o root -g root -m 755 /opt/histomind
install -d -o histomind -g histomind -m 750 /var/lib/histomind /var/lib/histomind/backups
install -d -o root -g histomind -m 750 /etc/histomind
[ -f /etc/histomind/histomind.env ] || install -o root -g histomind -m 640 /dev/null /etc/histomind/histomind.env

echo "== Giọng đọc VieNeu-TTS (CPU): Python venv riêng tại /opt/histomind-tts"
apt-get install -y -qq python3-venv >/dev/null
id histomind-tts >/dev/null 2>&1 || useradd --system --home /var/lib/histomind-tts --shell /usr/sbin/nologin histomind-tts
install -d -o histomind-tts -g histomind-tts -m 750 /var/lib/histomind-tts
[ -d /opt/histomind-tts/.venv ] || { mkdir -p /opt/histomind-tts && python3 -m venv /opt/histomind-tts/.venv; }
/opt/histomind-tts/.venv/bin/pip install -q --disable-pip-version-check vieneu==3.8.6

echo "== Tường lửa"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null

echo "== SSH: chỉ đăng nhập bằng khóa"
cat > /etc/ssh/sshd_config.d/00-histomind.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
EOF
sshd -t && systemctl reload ssh

echo "== Xong phần hệ thống"
