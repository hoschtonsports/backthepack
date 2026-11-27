# Back the Pack

Online giving for Hoschton Huskies athletics, fine arts and clubs. Every gift goes **directly to the booster club's own Stripe account**. The platform never holds money or bank information.

- **`site/`**: the public website (GitHub → Cloudflare Pages). No secrets live here.
- **`apps-script/`**: the back end (Google Sheet + Apps Script). Copy these files into Apps Script.

| Page | Link | Who |
|---|---|---|
| Home | `/` | Public |
| Team | `/?g=football` | Public: share this |
| Player | `/?p=<id>` | Public: share this |
| Family page | `/#/family/<token>` | Private, one per player |
| Manager | `/#/manage/<token>` | Private, coach + booster |
| AD dashboard | `/#/ad/<key>` | Private, athletic director |

Leave `site/config.js` blank to preview the site with sample data.

---

## One-time setup (about 45 minutes)

### 1. Google Sheet + Apps Script
> Use a **non-JCSS Google account** (for example, a Hoschton Athletics or booster Gmail). School accounts often block public photo links, and donation data shouldn't live in a district account.

1. Create a new Google Sheet named **Back the Pack**.
2. Go to **Extensions → Apps Script**. Delete the starter code, then create one script file for each file in `apps-script/` (`Config`, `Store`, `Setup`, `Api`, `Stripe`, `Mailer`, `Photos`) and paste in its contents.
3. In **Project Settings**, set the time zone to `America/New_York`.
4. Run **`setup`** and approve the permissions. It builds the tabs, settings, email templates and timed triggers.
5. Go to **Deploy → New deployment → Web app**, with *Execute as: Me* and *Who has access: Anyone*. Copy the `/exec` URL.
6. Paste that URL into `site/config.js` as `API_URL`.
7. In the **Settings** tab of the Sheet, set `SITE_URL` (your site address, no trailing slash) and `MAILING_ADDRESS`.
8. Run **`showSetupInfo`**. The log shows your private **AD dashboard link**. Bookmark it.

### 2. Stripe platform account (holds no money)
1. Create a free Stripe account for the platform owner.
2. In **Settings → Connect**, turn on Connect and choose **OAuth for Standard accounts**.
3. Add the Apps Script `/exec` URL as a **Redirect URI**.
4. Copy the **Connect client ID** (`ca_...`) and the **secret key** (`sk_...`).
5. In **Apps Script → Project Settings → Script Properties**, add:
   - `STRIPE_SECRET_KEY` = `sk_test_...` (use the live key at launch)
   - `STRIPE_CLIENT_ID` = `ca_...`

Test mode first: use test keys and Stripe's test card `4242 4242 4242 4242`. Test gifts show a **test** badge. Delete their rows from the Donations tab before launch.

### 3. Email (Brevo, free tier)
1. Create a Brevo account and verify a sender address on your domain (for example, `give@yourdomain.com`).
2. Under **SMTP & API → API keys**, create a key.
3. Add the Script Property `BREVO_API_KEY`, and enter the sender address in the Sheet's `FROM_EMAIL` setting.
4. Set `DAILY_EMAIL_CAP` to your plan's daily limit.

Until this is set up, emails go out from the Google account at about 100 per day.

### 4. Site hosting (Cloudflare Pages)
1. In Cloudflare Pages, create a project from the GitHub repo `hoschtonsports/backthepack`.
2. Build command: *(none)*. Output directory: **`site`**.
3. Optional: add a custom domain. Once the address is final, change the `og:image` line in `site/index.html` to the full address (`https://.../assets/og.png`) so Facebook previews show the graphic.

---

## Running a campaign

1. **AD dashboard:** add each program (Football Boosters, Band Boosters, and so on) and copy its **Manager link** to the coach or booster president.
2. **Manager page:**
   - The treasurer clicks **Connect with Stripe**.
   - Paste the roster from a spreadsheet.
   - Upload a team photo.
   - Click **Email families who haven't started**.
3. **Families:**
   - Give photo consent and upload a photo.
   - Write a message and set a goal.
   - Add family and friends (by typing, pasting, or using the phone's contact picker).
   - Tap **Text** to send personal texts from their own phone.
4. **Automatic drip:**
   - Contacts get up to 4 emails (days 0, 5, 12 and 21; adjustable in Settings), only between 8am and 8pm.
   - Emails stop as soon as the contact gives or unsubscribes.
5. **Push button:** a coach or booster can send one extra round, at most once every 48 hours.
6. **Approvals:** photos and messages stay hidden until the coach approves them. Turn this off with `REQUIRE_APPROVAL` = FALSE.

## Notes
- Edit email wording in the **Templates** tab. Available tokens: `{{contactFirst}} {{playerFirst}} {{playerName}} {{groupName}} {{entityName}} {{raised}} {{goal}} {{percent}}`.
- Public pages show "Jordan S." by default. Set `SHOW_LAST_NAME` = TRUE to show full last names.
- **Booster clubs only.** School activity accounts (school clubs, school Fine Arts funds) must use School Window.
- After you change Apps Script code, publish it with **Deploy → Manage deployments → Edit → New version**. This keeps the same URL.
