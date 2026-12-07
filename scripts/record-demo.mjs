// Records docs/demo/demo.webm: a scripted tour of every feature, doubling as an end-to-end check.
// Usage: npm run build && npm run demo   (needs TMDB_API_KEY in .env)
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readdir, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const PORT = 3100;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = fileURLToPath(new URL('../docs/demo/', import.meta.url));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Fresh, throwaway database so the demo always starts from zero.
const dbDir = await mkdtemp(join(tmpdir(), 'topmovies-demo-'));
const server = spawn(process.execPath, ['api/src/server.ts'], {
  env: { ...process.env, PORT: String(PORT), DATABASE_URL: dbDir },
  stdio: 'inherit',
});
const stop = async () => {
  const exited = new Promise((r) => server.once('exit', r));
  server.kill();
  await exited; // the DB folder is still in use until the server is gone
  await rm(dbDir, { recursive: true, force: true });
};

try {
  for (let i = 0; ; i++) {
    if (await fetch(`${BASE}/api/health`).then((r) => r.ok, () => false)) break;
    if (i > 50) throw new Error('Server did not start');
    await wait(200);
  }

  // A second account with a recommendation, so the feed isn't empty.
  const api = async (path, body, cookie) => {
    const res = await fetch(`${BASE}/api${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
    return res.headers.get('set-cookie')?.split(';')[0];
  };
  const friend = await api('/auth/signup', { username: 'giulia', displayName: 'Giulia', password: 'demo password 123' });
  const topRated = await (await fetch(`${BASE}/api/movies/top-rated`)).json();
  await api('/posts', { movieId: topRated.results[1].id, body: 'Rewatched it last night and it still holds up. That final act!' }, friend);

  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, colorScheme: 'dark',
    recordVideo: { dir: OUT, size: { width: 1280, height: 720 } },
  });
  // Visible cursor: headless video has none.
  await context.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => {
      const dot = document.createElement('div');
      dot.style.cssText = 'position:fixed;z-index:99999;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;pointer-events:none;' +
        'background:rgba(255,255,255,.85);box-shadow:0 0 0 2px rgba(229,9,20,.9),0 2px 8px rgba(0,0,0,.6);transition:transform .12s;left:-50px;top:-50px';
      document.body.append(dot);
      addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px'; });
      addEventListener('mousedown', () => (dot.style.transform = 'scale(.7)'));
      addEventListener('mouseup', () => (dot.style.transform = ''));
    });
  });
  const page = await context.newPage();
  // record the glass even on a machine with "Reduce transparency" switched on
  await (await context.newCDPSession(page)).send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-transparency', value: 'no-preference' }],
  });
  let mouse = { x: 640, y: 360 };

  const moveTo = async (locator) => {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(to.x, to.y, { steps: 25 });
    mouse = to;
  };
  const click = async (locator, pause = 700) => { await moveTo(locator); await wait(250); await locator.click(); await wait(pause); };
  const type = async (locator, text) => { await click(locator, 200); await locator.pressSequentially(text, { delay: 55 }); await wait(400); };
  const scroll = async (dy, ms = 1400) => { await page.mouse.wheel(0, dy); await wait(ms); };

  // 1. Landing: poster wall + headline
  await page.goto(BASE);
  await wait(4500);
  await scroll(650);
  await moveTo(page.locator('#trending-h')); // off the rail, so it keeps gliding on its own
  await wait(3500);
  await moveTo(page.locator('.rail tm-movie-card').nth(2)); // hovering pauses it
  await wait(1200);
  await click(page.getByRole('button', { name: 'Pause moving posters' }), 600);
  await click(page.getByRole('button', { name: 'Scroll right' }), 1200);
  await click(page.getByRole('button', { name: 'Play moving posters' }), 600);
  await scroll(700, 1800);

  // 2. Sign up
  await click(page.getByRole('link', { name: 'Sign in' }));
  await click(page.getByRole('link', { name: 'Create an account' }));
  await type(page.getByLabel('Name', { exact: true }), 'Alberto');
  await type(page.getByLabel('Username', { exact: true }), 'alberto');
  await type(page.getByLabel('Password', { exact: true }), 'popcorn and chill');
  await click(page.getByRole('button', { name: 'Show password' }), 900);
  await click(page.getByRole('button', { name: 'Hide password' }), 400);
  await click(page.getByRole('button', { name: 'Create account' }), 2500);

  // 3. Search + movie page
  await type(page.getByRole('searchbox', { name: 'Search movies' }).first(), 'Interstellar');
  await page.keyboard.press('Enter');
  await wait(2200);
  await click(page.locator('tm-movie-card .poster').first(), 3000);
  await click(page.getByRole('button', { name: /Favorite/ }), 600);
  await click(page.getByRole('button', { name: /Watchlist/ }), 900);
  // the trailer isn't recorded: its footage belongs to the studio

  // 4. Share to the community, then edit it
  await click(page.getByRole('button', { name: 'Share' }), 600);
  await type(page.getByLabel('Why should people watch it?'), 'Bring tissues and the best speakers you own. The docking scene is pure cinema.');
  await click(page.getByRole('button', { name: 'Post to Community' }), 2600);
  await click(page.getByRole('button', { name: 'Edit your post' }).first(), 500);
  await page.keyboard.press('End');
  await page.keyboard.type(' 10/10.', { delay: 60 });
  await click(page.getByRole('button', { name: 'Save' }), 1500);
  await scroll(400, 1500);
  await scroll(-400, 800);

  // 5. Top rated, genres
  await click(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Top rated' }), 2200);
  const card = page.locator('tm-movie-card').nth(3);
  await click(card.getByRole('button', { name: /favorites/ }), 500);
  await click(page.locator('tm-movie-card').nth(5).getByRole('button', { name: /watchlist/ }), 900);
  await scroll(800, 1500);
  await click(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Genres' }), 1200);
  await click(page.getByRole('link', { name: 'Science Fiction' }), 2500);
  await scroll(600, 1400);

  // 6. Library + account
  await click(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Favorites' }), 2200);
  await click(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Watchlist' }), 2200);
  await click(page.getByRole('link', { name: /Account/ }), 1800);

  // 7. Back home, phone-sized
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto(BASE);
  await wait(3000);
  await click(page.getByRole('button', { name: 'Menu' }), 1500);
  await click(page.getByRole('button', { name: 'Menu' }), 800);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(BASE);
  await wait(3500);

  await context.close();
  await browser.close();
  const [video] = (await readdir(OUT)).filter((f) => f.endsWith('.webm') && f !== 'demo.webm');
  await rename(join(OUT, video), join(OUT, 'demo.webm'));
  console.log(`Saved ${join(OUT, 'demo.webm')}`);
} finally {
  await stop();
}
