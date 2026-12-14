# NEXORA Movies — starter website

A responsive, static movie-discovery site built with HTML, CSS and vanilla JavaScript. It can be deployed to Vercel without a build step.

## Included
- Responsive dark movie-poster layout
- Search and language filters
- Movie details modal
- Admin editor to add/edit/delete entries
- Telegram channel URL setting
- No framework installation or build command required

## Important data limitation
The admin editor stores data in the current browser's `localStorage`. That means changes are visible only in that same browser on that same device. They are not saved to a server and are not visible to public visitors on other devices. This is intentionally a starter/demo editor, not a secure production CMS. For a public site with shared updates, connect Supabase (or another database) and add server-side admin authentication before launch. Never store an admin password or secret API key in front-end JavaScript.

## Run locally
Open `index.html` in a browser. For best results, use a local static server, e.g. `npx serve .` from this folder.

## Deploy to Vercel
1. Create a GitHub repository and upload the files in this folder (`index.html`, `admin.html`, `styles.css`, `app.js`, `admin.js`).
2. In Vercel, choose **Add New → Project**, import that repository.
3. Framework preset: **Other**. Build command: leave empty. Output directory: `.` (project root).
4. Deploy. Vercel will provide a public URL.

Alternatively, use Vercel CLI from this folder: `npm i -g vercel`, then `vercel` for preview or `vercel --prod` for production.

## Add a movie
Open `https://YOUR-DOMAIN/admin.html` in the same browser where you will preview the site. Enter a title, poster image URL, language, year, description, and a viewing link you have permission to distribute. Save, then open the home page in that same browser.

## Rights and links
Only publish posters, descriptions, trailers, streams, and downloads that you own or have permission to distribute. Do not use a link shortener to disguise unauthorized copies. Review the shortener's terms and applicable law before using any monetized redirects.
