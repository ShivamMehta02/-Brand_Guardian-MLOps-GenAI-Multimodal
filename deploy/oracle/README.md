# Self-hosting on Oracle Cloud Always Free

The whole backend runs on one free ARM VM: FastAPI, faster-whisper, Tesseract, ChromaDB and Llama (through Ollama), behind Caddy for HTTPS. There is no Groq key and no per-token cost. The frontend stays on Vercel.

```
Vercel (React)  ──HTTPS──▶  Caddy :443  ──▶  api:8000 (FastAPI + LangGraph)
                                               ├─ yt-dlp, faster-whisper, tesseract
                                               ├─ ChromaDB (baked into the image)
                                               └─▶ ollama:11434 (llama3.2:3b)
```

## 1. Create the VM (about 10 minutes, in the Oracle console)

1. Sign up at cloud.oracle.com. A card is needed for identity checks; Always Free resources are not charged.
2. Go to **Compute → Instances → Create instance**.
   - Image: **Canonical Ubuntu 24.04** (aarch64).
   - Shape: **Ampere VM.Standard.A1.Flex**, **4 OCPU, 24 GB RAM**. That is the whole free allowance.
   - Boot volume: 100 GB. The free tier allows 200 GB in total.
   - Add your SSH public key.
   - If it says "Out of capacity", try another availability domain or retry later. A1 capacity is often scarce.
3. Open the subnet's **Security List** and add ingress rules for TCP **80** and **443** from `0.0.0.0/0`.
4. Note the instance's **public IP**.

## 2. Deploy (about 20 minutes, mostly the first build)

```bash
ssh ubuntu@<public-ip>
git clone https://github.com/ShivamMehta02/-Brand_Guardian-MLOps-GenAI-Multimodal.git bg
cd bg/deploy/oracle
bash setup.sh
```

`setup.sh` does four things:
- installs Docker;
- opens ports 80 and 443 in the VM's own iptables (Oracle's Ubuntu images block them, even when the security list allows them);
- adds swap;
- sets `DOMAIN=<ip>.sslip.io`, then builds and starts everything.

Ollama downloads the model once into a volume.

Check that it's up:

```bash
curl https://<ip>.sslip.io/health
```

## 3. Point the frontend at it

In Vercel → Project → Settings → Environment Variables, set:

```
VITE_API_BASE_URL=https://<ip>.sslip.io
```

Then redeploy. The browser calls the VM directly. CORS is already open, and this avoids Vercel's proxy time limit on audits that run for minutes.

## Choosing the model

| `OLLAMA_MODEL` | RAM | Speed on 4 A1 cores | Audit time (1-min ad) |
|---|---|---|---|
| `llama3.2:3b` (default) | ~2 GB | ~10–15 tok/s | ~1 min |
| `llama3.1:8b` | ~5 GB | ~4–6 tok/s | ~2–3 min |

To switch, change `OLLAMA_MODEL` in `.env` and run `docker compose up -d`.

## Operations

- Logs: `docker compose logs -f api`
- Update: `git pull && docker compose up -d --build`
- One audit runs at a time (`OLLAMA_NUM_PARALLEL=1`). Extra requests queue, and the API's rate limiter still applies.
- Oracle reclaims Always Free VMs that stay idle for 7 days, meaning CPU, network and memory are all under 20%. Real usage, or upgrading the account to Pay As You Go (still free within the limits), avoids this.

## Going back to Groq

Run the root `Dockerfile` anywhere with `LLM_PROVIDER=groq` (the default) and `GROQ_API_KEY` set.
