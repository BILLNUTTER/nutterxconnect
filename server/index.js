import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '..', 'public');

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${process.env.PORT}"`);
}

const DEFAULT_SITE_URL = 'https://nutterx-connect.vercel.app';
const siteUrl = (process.env.SITE_URL ?? DEFAULT_SITE_URL).replace(/\/+$/, '');

// The default site address inside these files is swapped for SITE_URL once at startup.
const templated = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/robots.txt': ['robots.txt', 'text/plain; charset=utf-8'],
  '/sitemap.xml': ['sitemap.xml', 'application/xml; charset=utf-8'],
  '/llms.txt': ['llms.txt', 'text/plain; charset=utf-8'],
};
const templateCache = new Map();
for (const [, [file]] of Object.entries(templated)) {
  if (!templateCache.has(file)) {
    const source = readFileSync(path.join(publicDir, file), 'utf8');
    templateCache.set(file, source.replaceAll(DEFAULT_SITE_URL, siteUrl));
  }
}

const app = express();
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json());

// ---- API -------------------------------------------------------------
const api = express.Router();

api.get('/healthz', (_req, res) => {
  res.json({ status: 'ok' });
});

api.use((_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

app.use('/api', api);

// ---- Frontend --------------------------------------------------------
app.get(Object.keys(templated), (req, res) => {
  const [file, type] = templated[req.path];
  res.setHeader('Cache-Control', 'no-cache');
  res.type(type).send(templateCache.get(file));
});

// HTML, CSS and JS are always revalidated so updates show up straight away.
app.use(
  express.static(publicDir, {
    index: false,
    setHeaders(res, filePath) {
      const cacheable = /\.(png|jpe?g|svg|ico|webp)$/i.test(filePath);
      res.setHeader('Cache-Control', cacheable ? 'public, max-age=86400' : 'no-cache');
    },
  }),
);

// Unknown pages go back to the home page (assets use relative paths).
app.use((_req, res) => {
  res.redirect(302, '/');
});

app.listen(port, () => {
  console.log(`NutterX Technologies running at http://localhost:${port} (SITE_URL=${siteUrl})`);
});
