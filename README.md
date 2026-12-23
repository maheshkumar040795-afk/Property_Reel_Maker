# Property Reel Maker — Think Through Technology

Browser tool that turns property photos, video clips and details into vertical (1080×1920) MP4 reels for Instagram, YouTube Shorts and WhatsApp — with client logins, 30-day subscriptions, cloned AI voice and Cashfree payments.

| File | What it is |
|---|---|
| `index.html` | **Client Reel Maker** — clients log in with code + PIN |
| `admin.html` | **Your admin page** — add clients, plans, keys, mark paid |
| `config.js` | One line: your Worker URL |
| `worker/` | Cloudflare Worker (server) — keys, subscriptions, voice, payments |
| `standalone.html` | Old version without login (for your own quick reels) |
| `src/` | Source + build script for `index.html` |

## Designs
8 layouts (Card, Split, Magazine, Bold, Minimal, Polaroid, Glass, Cinema) × 10 colour sets + brand colours × 3 fonts (Modern, Elegant, Bold).
**Shuffle** picks a new combination; **New design after every video** (on by default) makes every reel look different.
Admin → client → *Starting design* (or 🎲 Random) and *Use only brand colours*.
**Cover image**: 1080×1920 JPG thumbnail for Instagram/YouTube/WhatsApp; the video can also start with it.

## Video effects
One tap sets everything: **Cinematic**, **Luxury**, **Energetic** or **Clean**. "Change individual effects" opens the details.
- **Photos and clips:** auto-enhance (brightness, white balance, clarity, sharpness) + 5 colour looks.
- **Camera:** 3D depth, zoom, pan. Each photo can have its own movement. Large landscape photos fill the screen and pan.
- **Transitions:** whip pan, zoom blur, spin, light burn, brand-colour wipe, slices, soft fade.
- **Extras:** fast opening, counting price, word-by-word titles and subtitles, light leaks, gold dust, bokeh.
- **Sound:** 4 built-in music styles, scene changes on the beat, sound effects, voice clean-up, preview with sound.
- **Quality:** Small file (6 Mbps), High (14 Mbps, default), Ultra smooth 60 fps (22 Mbps).

Camera, colours and transitions use the device's graphics (WebGL2). Without it, the tool falls back to simple zooms and fades.
Code: `src/fx/fx.js` (effects) and `src/fx/music.js` (music and sound).

## Instagram, Facebook and WhatsApp
One MP4 (1080×1920) fits Instagram Reels, Facebook Reels and WhatsApp Status. Text stays clear of the buttons and captions those apps draw. File size is capped below 64 MB. WhatsApp Status allows 90 seconds; the page warns if the reel is longer.

## Plans (enforced on the server)

| Plan | ₹ / 30 days | Reels / month | Voice | Extras |
|---|---|---|---|---|
| Basic | 600 | 10 | Own recording only | — |
| Standard | 1,200 | 15 | Cloned AI voice (9,000 chars) | — |
| Premium | 3,000 | 20 | Cloned AI voice (12,000 chars) | 1 shoot visit + posting |

Change prices/limits in `worker/src/index.js` → `PLANS`, or per client in admin.

---

## One-time setup (about 20 minutes, no coding)

### 1. Create the Worker (free)
1. Sign up at **dash.cloudflare.com** (free plan).
2. **Workers & Pages → Create → Create Worker** → name it `reel-api` → **Deploy**.
3. Click **Edit code**, delete everything, paste the whole of `worker/src/index.js`, click **Deploy**.
4. Copy the Worker URL, e.g. `https://reel-api.yourname.workers.dev`.

### 2. Storage (KV)
1. **Storage & Databases → KV → Create namespace** → name `reel-db`.
2. Open the Worker → **Settings → Bindings → Add → KV namespace** → Variable name **`DB`** → choose `reel-db` → Save.

### 3. Settings & secrets
Worker → **Settings → Variables and Secrets → Add**:

| Name | Type | Value |
|---|---|---|
| `ADMIN_PASSWORD` | Secret | a strong password only you know |
| `SESSION_SECRET` | Secret | any long random text (40+ characters) |
| `ALLOWED_ORIGINS` | Text | `https://maheshkumar040795-afk.github.io` |
| `APP_URL` | Text | `https://maheshkumar040795-afk.github.io/Property_Reel_Maker/` |
| `CF_ENV` | Text | `sandbox` while testing, then `production` |
| `CF_APP_ID` | Secret | Cashfree App ID (step 5) |
| `CF_SECRET` | Secret | Cashfree Secret Key (step 5) |

Do **not** add `MOCK_TTS` (only for local testing).

### 4. Point the pages to your Worker
Edit `config.js` on GitHub and paste your Worker URL. Commit.

### 5. Payments by Google Pay / UPI
1. Edit `config.js` → `REEL_UPI.id` → your UPI ID (Google Pay → your photo → UPI ID). Commit.
2. Clients tap **Renew** (or **See plans and subscribe** on the login page) → Google Pay opens, or they scan the QR, with your name and the amount filled in.
3. They enter the UPI transaction ID and it reaches you on WhatsApp.
4. **Check that the money is in your bank/Google Pay**, then admin → **✓ Mark paid** → 30 days added.

There is no payment gateway, so the tool cannot confirm payments by itself. The old Cashfree code is still in the Worker but the page no longer uses it.

### 6. ElevenLabs
Open `admin.html` → **⚙ Settings** → paste your ElevenLabs key as the **default key** (write-only). For each Standard/Premium client: clone their voice in ElevenLabs, paste the **Voice ID** in the client's Edit screen, then **▶ Test voice**. Optionally give a client their own key (with a credit limit) so usage is separated.

---

## Daily use
- **Add client:** admin → + Add client → choose plan → code, name, phone, logo, colours → Save → send the code + PIN on WhatsApp.
- **Renewal reminders:** the client sees a banner 5 days before expiry; you can tap **WhatsApp reminder** in admin.
- **Not paid:** after expiry + 3 grace days the tool locks (no voice, no export) until payment.
- **Usage:** admin shows reels and AI voice used this month for every client.

## Rebuilding `index.html` after editing `src/app.html` or `src/fx/`
```
pip install fonttools brotli
python3 src/build.py
```
