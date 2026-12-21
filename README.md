# NutterX Connect v0.2.1

Plain JavaScript website with a Node.js backend. No TypeScript, no framework, no build step.

## Structure

```
server/index.js     Node.js (Express) backend: serves the site and /api/healthz
public/index.html   The whole page (plain HTML)
public/css/style.css
public/js/app.js    Mobile menu, WiFi package picker, contact form, WhatsApp buttons
public/*            Logo, favicon, robots.txt, sitemap.xml, llms.txt
```

## Run

```
npm install
npm start
```

Open http://localhost:3000

## Settings (optional, see .env.example)

- `PORT`: port to listen on (default 3000)
- `SITE_URL`: public site address, used in meta tags, sitemap and robots.txt
  (default https://nutterx-connect.vercel.app)

## API

- `GET /api/healthz` returns `{ "status": "ok" }`

## Changelog

### v0.2.1
- Fixed blank unstyled page when `index.html` is opened directly or hosted statically (asset paths are now relative).
- Added `vercel.json` for static hosting.

### v0.2
- Social App link updated to https://whatschat-liard.vercel.app
- Redesigned as a professional company site: contact bar, simplified navigation,
  hero with service overview, facts strip, About, Services, Products, WhatsApp bot,
  WiFi packages, Why Us, How it works, Contact form (opens WhatsApp) and a full footer.

### v0.1
- Converted from React + TypeScript + Vite to plain HTML, CSS and JavaScript.
- Backend is plain JavaScript on Node.js 20 or newer.
- Removed the "Support NutterX" payment section and the Paylor M-Pesa API.
- Removed the database, OpenAPI and code generation setup.

## Ways to view or host it

- **Quick look:** double-click `public/index.html`. It works without any server.
- **With the Node server:** `npm install` then `npm start`.
- **Static hosting (e.g. Vercel):** upload the project as is. `vercel.json` publishes the `public` folder.
  The `/api/healthz` route only exists when the Node server is running.
