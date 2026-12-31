---
title: "Tretize Royale Logistics — Deployment, DNS, Email & Disaster Recovery Runbook"
date: 2026-12-31
tags:
  - tretize
  - deployment
  - vercel
  - dns
  - spaceship
  - lark-mail
  - disaster-recovery
status: active
---

# Tretize Royale Logistics — Deployment & Disaster Recovery Runbook

> **Security notice:** This document intentionally contains **ZERO secrets, passwords, API keys, tokens, or recovery codes**. Keep Vercel 2FA recovery codes only in your private Google Drive folder (`Tretize Recovery & Ops`) or password manager.

---

## 1. Live URLs & Accounts

| Service | Details |
| --- | --- |
| **Primary Website** | `https://tretizeroyalelogistics.com` |
| **`www` Subdomain** | `https://www.tretizeroyalelogistics.com` |
| **Vercel Fallback URL** | `https://tretize-centize.vercel.app` |
| **GitHub Repo** | `https://github.com/Noah7-cyber/tretize-centize` (`main` branch, auto-deploys to Vercel) |
| **Vercel Project** | `noahs-projects-57d7df3e/tretize-centize` (owner: `noahibr2-4342`) |
| **Domain Registrar** | Spaceship (`tretizeroyalelogistics.com`, expires Dec 26, 2027, auto-renew ON) |
| **Email Provider** | Lark Mail Starter (Free Forever — 100 GB shared pool, up to 20 users) |
| **Lark Webmail** | `https://www.larksuite.com/mail` |
| **Lark Admin Console** | `https://admin.larksuite.com` |
| **Active Company Mailbox** | `it2@tretizeroyalelogistics.com` |
| **Database** | MongoDB Atlas (cluster host configured via `MONGODB_URI` in Vercel Secrets) |
| **Private Backup Folder** | Google Drive → `Tretize Recovery & Ops` (owner-only private; stores Vercel 2FA recovery codes & copy of this runbook) |

---

## 2. Hosting Architecture (Vercel Full-Stack)

- **`vercel.json`** sets `"outputDirectory": "Public"` (capital `P` — Linux is case-sensitive) so static HTML/CSS/JS/images serve directly from Vercel's global CDN.
- **Rewrites:** `/api/(.*)` and `/healthz` route to `api/index.js`, which exports the Express app from `server/index.js` as a Vercel Serverless Function.
- **Serverless DB handling:** `server/index.js` caches the Mongoose connection in `ensureDbConnected()` and guards `app.listen()` / `express.static()` behind `if (!process.env.VERCEL)`.
- **Health checks:**
  - `GET https://tretizeroyalelogistics.com/healthz` → `200 ok`
  - `GET https://tretizeroyalelogistics.com/api/track/NONEXISTENT-CHECK-999` → `200 {"ok":false}` (confirms MongoDB Atlas connectivity)

---

## 3. Vercel Production Environment Variables (Names Only)

All values live in **Vercel Dashboard → `tretize-centize` → Settings → Environment Variables (Production)**.

### Config Variables (non-sensitive)
- `NODE_ENV` (`production`)
- `CLIENT_URL` (`https://tretizeroyalelogistics.com,https://www.tretizeroyalelogistics.com`)
- `JWT_TTL` (`45m`)
- `MAIL_SEND` (`true`)
- `MAIN_INBOX`
- `IT_EMAIL` (`it2@tretizeroyalelogistics.com`)
- `ADMIN_EMAIL`
- `OPERATIONS_EMAIL`
- `FINANCE_EMAIL`
- `BUSINESS_EMAIL`
- `BOOTSTRAP_ADMIN_EMAIL`
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_USER`
- `SMTP_FROM`

### Secret Variables (masked in Vercel)
- `MONGODB_URI` — MongoDB Atlas connection string
- `JWT_SECRET` — 64-byte cryptographic random hex secret (rotated Dec 31, 2026)
- `SMTP_PASS` — SMTP app password
- `DEFAULT_WORKER_PASSWORD` — default password for newly invited worker portal accounts
- `BOOTSTRAP_ADMIN_PASS` — initial IT admin bootstrap password

*(Note: `PORT` is intentionally NOT set on Vercel — Vercel manages it automatically. Unused `ADMIN_PASSWORD` was removed.)*

---

## 4. Spaceship DNS Inventory (`tretizeroyalelogistics.com`)

**Nameservers:** `launch1.spaceship.net`, `launch2.spaceship.net`  
**API Endpoint:** `https://spaceship.dev/api/v1/dns/records/tretizeroyalelogistics.com`  
**Local API Credential Env Var Names (Windows User scope):** `SPACESHIP_API_KEY`, `SPACESHIP_API_SECRET`

| Type | Host | Value | TTL | Purpose |
| --- | --- | --- | --- | --- |
| `A` | `@` | `216.198.79.1` | `1800` | Vercel Production |
| `A` | `@` | `64.29.17.1` | `1800` | Vercel Production |
| `CNAME` | `www` | `3eedabb464016b30.vercel-dns-017.com` | `1800` | Vercel `www` |
| `MX` | `@` | `1 mx1.larksuite.com` | `300` | Lark Mail |
| `MX` | `@` | `5 mx2.larksuite.com` | `300` | Lark Mail |
| `MX` | `@` | `10 mx3.larksuite.com` | `300` | Lark Mail |
| `TXT` | `@` | `verification-code-site-App_lark=ElhuEUwXBKEVnDE5GGUB` | `300` | Lark domain verification |
| `TXT` | `@` | `v=spf1 +include:spf.onlarksuite.com -all` | `60` | Lark SPF |
| `TXT` | `_dmarc` | `v=DMARC1; p=none; rua=mailto:it2@tretizeroyalelogistics.com` | `1800` | DMARC reporting |
| `TXT` | `lark2612311414._domainkey` | `v=DKIM1; k=rsa; p=MIIBIjAN...` (2048-bit RSA) | `600` | Lark DKIM signing |

*(All 10 DNS records are active and verified on `launch1.spaceship.net`.)*

---

## 5. Lark Mail Client / SMTP Settings

- **Webmail:** `https://www.larksuite.com/mail`
- **IMAP (Incoming):** `imap.larksuite.com`, Port `993`, SSL/TLS
- **SMTP (Outgoing):** `smtp.larksuite.com`, Port `465`, SSL/TLS (or `587` STARTTLS)
- **Third-party App Password:** Must be generated in the **Lark Desktop App** under **Profile → Settings → Email → Third-party email client login**.

---

## 6. Disaster Recovery Checklist (If Laptop Is Lost / Damaged)

1. **Recover Vercel 2FA access:** Open Google Drive → **`Tretize Recovery & Ops`** → `vercel-recovery-codes-noahibr2@gmail.com.txt`.
2. **Sign into core dashboards:**
   - GitHub: `Noah7-cyber`
   - Vercel: `noahibr2-4342`
   - Spaceship: Domain Manager & API Manager
   - MongoDB Atlas: Cluster & Database Access
   - Lark Admin Console: `https://admin.larksuite.com`
3. **Restore local dev environment on a new computer:**
   ```bash
   git clone https://github.com/Noah7-cyber/tretize-centize.git
   cd tretize-centize
   npm install
   npx vercel link --project tretize-centize
   npx vercel env pull   # optional, creates gitignored .env.local
   ```
4. **Rotate exposed/device-bound credentials:**
   - Revoke & recreate the Spaceship API secret in **Launchpad → API Manager** and store in Windows User env vars (`SPACESHIP_API_KEY`, `SPACESHIP_API_SECRET`).
   - Rotate the MongoDB Atlas DB password under **Database Access** and update `MONGODB_URI` in Vercel → Redeploy.
   - Generate new Vercel 2FA recovery codes after using any old one.
5. **Re-verify live status:** Confirm `https://tretizeroyalelogistics.com/healthz` returns `200 ok` and `https://tretizeroyalelogistics.com/api/track/NONEXISTENT-CHECK-999` returns `200 {"ok":false}`.

---

## 7. Remaining Housekeeping Items

- ~~**Render:** Delete the old `tretizeroyalelogistics.com` custom domain entry~~ *(Done Dec 31, 2026; optionally suspend/delete unused Render service later.)*
- ~~**Lark Mail DKIM (2048-bit):**~~ *(Done Dec 31, 2026 — `lark2612311414._domainkey` live in Spaceship DNS.)*
- **MongoDB Atlas:** Rotate the DB password and update `MONGODB_URI` in Vercel → Redeploy.
- **Website public contact emails:** Currently using `tretize3ts@gmail.com` across `index.html`, `contact.html`, and `get-a-quote.html`. Once you create a public Lark alias/mailing list like `info@tretizeroyalelogistics.com`, update those 3 files and push to `main`.
