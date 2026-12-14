# NEXORA Movies — shared database edition

This version keeps the existing NEXORA+ public design and replaces browser-only `localStorage` with Cloudflare D1. Movie changes made by the admin are shared with all visitors.

## Included
- Public movie catalogue, search and language filters
- Shared D1 storage for movies and Telegram channel URL
- Admin password login
- HttpOnly, Secure, SameSite session cookie (8-hour session)
- Password and session signing key are Cloudflare secrets, not stored in website files
- Edit and delete movie records

## Before deployment
You need a Cloudflare account and the GitHub repository connected to this Worker project.

### 1. Create a D1 database
In Cloudflare Dashboard:
1. Open **Storage & databases → D1 SQL Database**.
2. Select **Create database**.
3. Name it `nexora-movies-db`.
4. Open the new database and copy its **Database ID**.

### 2. Add the database ID
In GitHub, open `wrangler.jsonc`, choose Edit, and replace:
`REPLACE_WITH_YOUR_D1_DATABASE_ID`
with the real Database ID from Cloudflare. Save/commit the file.

### 3. Add secrets (do not put these in GitHub)
In Cloudflare Dashboard, open the `nexora-movies` Worker → **Settings → Variables and Secrets**.
Add these as **Secrets**:
- `ADMIN_PASSWORD` — choose a long, unique admin password (at least 16 characters).
- `SESSION_SECRET` — a separate random secret, at least 32 characters.

Never share these values in chat or commit them to GitHub.

### 4. Apply the database migration
In Cloudflare Dashboard, open the D1 database → **Console** and run the complete contents of `migrations/0001_init.sql`. This creates the movies/settings tables. (If you have Wrangler available, you can instead run `npx wrangler d1 migrations apply nexora-movies-db --remote` from the project folder.)

### 5. Deploy
The Cloudflare Worker project must use:
- Build command: leave blank
- Deploy command: `npx wrangler deploy`
- Root directory: `/`

After committing `wrangler.jsonc` and the new files, trigger a new deployment. Check the build log and confirm deployment succeeds.

## Admin use
Open `https://YOUR-WORKER-DOMAIN/admin.html`, sign in using the `ADMIN_PASSWORD` secret, and add movies. Movie records and the Telegram channel URL are stored in D1 and are visible to all visitors.

## Important security and publishing notes
- Keep the repository private if you prefer, but the deployed website itself is public.
- Do not put passwords, API tokens, or private keys in HTML, JavaScript, GitHub files, or movie descriptions.
- Only add viewing/download links and posters for content you own or are authorized to distribute.
- This is a basic single-admin password gate. For a business with multiple admins or stronger access controls, use Cloudflare Access or a dedicated identity provider and enable rate limiting.
- Back up the D1 database before major changes.
