# Google AdSense Setup & Deployment Guide (Uni2DevLys)

This guide explains how to activate real Google AdSense ads on **Uni2DevLys** later—without modifying any application code.

---

## 1. What Is Already Set Up

All AdSense scaffolding is already built into the project and stays dormant (ad-free) until you add your real IDs:

| File | Purpose |
| :--- | :--- |
| `.env.production` | Holds `VITE_ADSENSE_CLIENT` and `VITE_ADSENSE_SLOT_BOTTOM` for production builds. Currently empty so no ads load. |
| `.env.example` | Reference template for the required environment variables. |
| `public/ads.txt` | Authorized Digital Sellers file required by AdSense (currently has placeholder `pub-0000000000000000`). |
| `public/guide.html` | Hindi/English User Guide & FAQ (linked in the footer) for AdSense content-value compliance. |
| `public/privacy.html` | Privacy Policy with local-first and AdSense cookie disclosures (linked in the footer). |
| `public/terms.html` | Terms of Use & Disclaimer (linked in the footer). |
| `index.html` | Contains `<div id="adBannerSlot" class="ad-slot">` above `<footer>` (hidden by default). |
| `src/styles/main.css` | Caps `.ad-slot` at `max-height: 90px` and hides it during fullscreen focus mode and `@media print` / PDF export. |
| `src/main.js` | `initAdSense()` only loads Google's AdSense script when `import.meta.env.PROD`, `VITE_ADSENSE_CLIENT`, and `navigator.onLine` are all true. |

> **Preview Anytime:** Visit `https://uni2devlys.narendradangi999.workers.dev/?previewAd=1` (or `http://localhost:5173/?previewAd=1` locally) to preview the `728 × 90` bottom banner placement.

---

## 2. Create Your Google AdSense Account

1. Go to [https://adsense.google.com](https://adsense.google.com) and click **Get Started**.
2. Sign in with the Google account you want to use for AdSense and payouts.
3. Enter your **Site URL**:
   - `https://uni2devlys.narendradangi999.workers.dev/` *(or your custom domain if you connect one in Cloudflare)*.
   - **Tip:** AdSense sometimes prefers a custom top-level domain (e.g., `uni2devlys.in` or `.com`) over free subdomains like `*.workers.dev`. If AdSense rejects the `.workers.dev` URL for domain reasons, connect a custom domain in Cloudflare Workers first.
4. Select your **Country / Territory** (e.g., **India**) — **this cannot be changed later** and determines your payout currency and tax/identity verification rules.
5. Accept the AdSense Terms and Conditions and click **Start using AdSense**.

---

## 3. Connect Your Site for AdSense Review

1. In the AdSense dashboard, go to **Sites → Add site** (if not already listed) and enter your URL.
2. AdSense will show a code snippet containing your **Publisher ID**, which looks like:
   ```text
   ca-pub-1234567890123456
   ```
3. Update **`.env.production`** in the project root with your Publisher ID (leave `VITE_ADSENSE_SLOT_BOTTOM=` empty for now or add it after approval):
   ```env
   VITE_ADSENSE_CLIENT=ca-pub-1234567890123456
   VITE_ADSENSE_SLOT_BOTTOM=
   ```
4. Update **`public/ads.txt`** by replacing `pub-0000000000000000` with your numeric publisher ID (keep the `pub-` prefix, **without** `ca-`):
   ```text
   google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0
   ```
5. Deploy to Cloudflare Workers:
   ```powershell
   npm test
   npm run deploy
   ```
   *(Note: `initAdSense()` automatically injects `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-...">` in production builds, so you do **not** need to paste any `<script>` tag into `index.html`.)*
6. Verify `https://uni2devlys.narendradangi999.workers.dev/ads.txt` loads your updated ID in a browser.
7. Return to AdSense and click **Request review**. Google's review usually takes **2–14 days**.

---

## 4. Enable the Bottom Banner After Approval

Once AdSense approves your site:

1. In the AdSense dashboard, go to **Ads → By ad unit → Display ads**.
2. Create a **Horizontal** responsive display ad unit (e.g., named `uni2devlys-bottom-banner`).
3. Copy the numeric **`data-ad-slot`** ID from the generated snippet (e.g., `9876543210`).
4. Update **`.env.production`**:
   ```env
   VITE_ADSENSE_CLIENT=ca-pub-1234567890123456
   VITE_ADSENSE_SLOT_BOTTOM=9876543210
   ```
5. Run tests and deploy live:
   ```powershell
   npm test
   npm run deploy
   ```
   *(If `wrangler` asks to log in again, run `npx wrangler login` first.)*

---

## 5. Post-Deployment Verification Checklist

- **Live Banner**: Open your live site in a browser without an ad blocker (and wait 15–30 minutes after creating a new ad unit for Google to start serving ads).
- **Localhost Safety**: Run `npm run dev` — ads do **not** load on localhost (`import.meta.env.PROD` is `false`).
- **Offline PWA Safety**: Disconnect internet / toggle Offline in DevTools — `#adBannerSlot` stays hidden (`navigator.onLine` is `false`).
- **Fullscreen & Print Safety**: Click fullscreen on either pane or click **PDF / Print** — the banner automatically hides so A4 output stays clean.

---

## 6. Payout & Account Verification (After Earning Starts)

When your AdSense balance reaches the verification threshold (typically **$10**):
1. **Identity Verification**: Submit a government ID (e.g., PAN Card / Passport / Voter ID / Driving Licence in India).
2. **Address Verification (PIN)**: Google mails a 6-digit PIN to your postal address; enter it in AdSense to lift payout holds.
3. **Payment Method**: Add your bank account details (with SWIFT/IFSC as requested) and submit tax information (e.g., Form W-8BEN for non-US publishers).
