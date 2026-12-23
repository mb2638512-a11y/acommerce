#!/usr/bin/env bash
# Run on Oracle hub (OmniTrade-K3S-AMD-1GB) via Cloud Shell SSH. Separate project, nothing else touched.
set -e
mkdir -p ~/museshop && cd ~/museshop
if [ ! -d .git ]; then git clone https://github.com/mb2638512-a11y/acommerce.git . ; else git pull; fi
command -v node >/dev/null || { curl -fsSL https://rpm.nodesource.com/setup_22.x | sudo bash -; sudo yum install -y nodejs; }
npm install --no-audit --no-fund
[ -f data/db.json ] || npm run seed
npm run build
cp -r .next/static .next/standalone/.next/ 2>/dev/null || true
[ -f .env.local ] || printf 'ADMIN_PASSWORD=%s\n' "$(openssl rand -hex 12)" > .env.local
chmod 600 .env.local
sudo tee /etc/systemd/system/museshop.service >/dev/null <<UNIT
[Unit]
Description=Museshop
After=network.target
[Service]
WorkingDirectory=$HOME/museshop
EnvironmentFile=$HOME/museshop/.env.local
Environment=PORT=3000
ExecStart=/usr/bin/node .next/standalone/server.js
Restart=always
User=$USER
[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload && sudo systemctl enable --now museshop
sleep 3; curl -s -o /dev/null -w 'Museshop HTTP %{http_code}\n' http://127.0.0.1:3000/
echo "Admin password is in ~/museshop/.env.local (server only)"
