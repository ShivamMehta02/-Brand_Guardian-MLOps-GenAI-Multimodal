#!/usr/bin/env bash
# One-time setup on a fresh Oracle Cloud Ubuntu 22.04/24.04 (aarch64) Always Free VM.
#   ssh ubuntu@<public-ip>
#   git clone https://github.com/ShivamMehta02/-Brand_Guardian-MLOps-GenAI-Multimodal.git bg
#   cd bg/deploy/oracle && bash setup.sh
set -euo pipefail

# 1. Docker + compose plugin
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi

# 2. Oracle's Ubuntu images block everything but SSH in iptables, even when the
#    VCN security list allows it. Open 80/443 and persist the rules.
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo apt-get install -y netfilter-persistent >/dev/null
sudo netfilter-persistent save

# 3. Swap: the image build (torch, sentence-transformers) peaks above RAM on small shapes
if ! swapon --show | grep -q swapfile; then
  sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
  sudo mkswap /swapfile && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi

# 4. Config
if [ ! -f .env ]; then
  cp .env.example .env
  ip=$(curl -fsS https://ifconfig.me)
  sed -i "s/^DOMAIN=.*/DOMAIN=${ip}.sslip.io/" .env
  echo "DOMAIN set to ${ip}.sslip.io (edit .env to use your own domain)"
fi

# 5. Build and start (first build takes 10-20 min on ARM)
sudo docker compose up -d --build
echo
echo "Done. Check: curl https://$(grep ^DOMAIN= .env | cut -d= -f2)/health"
