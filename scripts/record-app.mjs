// 프로토타입을 자동으로 눌러 가며 탭마다 짧은 영상을 녹화한다.
//
// 준비: npm install (playwright-core), ffmpeg, Google Chrome
//       python3 scripts/build-app.py 로 app/index.html 을 먼저 만든다
// 실행: node scripts/record-app.mjs [장면 이름...]
// 결과: assets/video/<장면>.mp4, assets/video/<장면>.jpg (첫 화면)
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'assets', 'video');
const W = 1440, H = 900, SCALE = 2;
const SPEED = 1.4; // 녹화한 것보다 빠르게 재생

// app/ 폴더를 잠깐 띄우는 서버
const types = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.css': 'text/css', '.js': 'text/javascript' };
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = join(root, path.endsWith('/') ? path + 'index.html' : path);
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}/app/index.html`;

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// 화면에 보이는 마우스 커서
const cursorScript = `
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.id = '__cursor';
    c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M5 3l14 8-6.2 1.6L10 19z" fill="#111827" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;pointer-events:none;transform:translate(-200px,-200px);transition:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.25))';
    document.body.appendChild(c);
    const ring = document.createElement('div');
    ring.style.cssText = 'position:fixed;z-index:99998;pointer-events:none;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:rgba(47,107,255,.25);transform:scale(0);transition:transform .25s,opacity .35s;opacity:0';
    document.body.appendChild(ring);
    addEventListener('mousemove', e => { c.style.transform = 'translate(' + (e.clientX - 5) + 'px,' + (e.clientY - 3) + 'px)'; }, true);
    addEventListener('mousedown', e => { ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px'; ring.style.transition = 'none'; ring.style.transform = 'scale(.3)'; ring.style.opacity = '1'; requestAnimationFrame(() => { ring.style.transition = 'transform .35s, opacity .45s'; ring.style.transform = 'scale(1.3)'; ring.style.opacity = '0'; }); }, true);
  });
`;

// 장면: 무엇을 누를지
const scenes = {
  async home(p, m) {
    await p.evaluate(() => go('home'));
    await m.to(700, 420); await sleep(500);
    await m.toSel('text=3차 회의 시간 투표'); await sleep(900);
    await m.toSel('text=발표 자료 템플릿 공유합니다'); await sleep(900);
    await m.to(1210, 640); await sleep(900);
    await m.to(1300, 330); await sleep(1200);
  },
  async notice(p, m) {
    await p.evaluate(() => go('notice'));
    await m.to(900, 300); await sleep(700);
    await m.toSel('#cm-text'); await m.click(); await sleep(300);
    await p.keyboard.type('확인했어요. 토요일 밤까지 올릴게요', { delay: 70 });
    await sleep(400);
    await m.toSel('#cm-send'); await m.click(); await sleep(1600);
  },
  async poll(p, m) {
    await p.evaluate(() => go('poll'));
    await sleep(600);
    await m.drag('[data-k="1-17"]', '[data-k="1-20"]'); await sleep(500);
    await m.drag('[data-k="4-18"]', '[data-k="4-21"]'); await sleep(700);
    await m.toSel('#m-all'); await m.click(); await sleep(2200);
  },
  async meeting(p, m) {
    await p.evaluate(() => go('meeting'));
    await m.to(700, 300); await sleep(600);
    await m.toSel('#mt-dadd'); await m.click(); await sleep(200);
    await p.keyboard.type('최종 발표는 이서연이 맡는다', { delay: 70 });
    await p.keyboard.press('Enter'); await sleep(900);
    await m.toSel('#mt-todos .todo:nth-child(2) input'); await m.click(); await sleep(1600);
  },
  async my(p, m) {
    await p.evaluate(() => go('my'));
    await m.to(800, 350); await sleep(900);
    await m.toSel('#my-scope [data-s="all"]'); await m.click(); await sleep(1800);
    await m.toSel('#my-scope [data-s="week"]'); await m.click(); await sleep(1200);
  },
  async ai(p, m) {
    await p.evaluate(() => go('ai'));
    await m.to(900, 500);
    await sleep(9000);
    await m.toSel('#ai-tabs [data-a="sugg"]'); await m.click(); await sleep(2200);
  },
};

const browser = await chromium.launch({ channel: 'chrome', headless: true });
mkdirSync(outDir, { recursive: true });
const pick = process.argv.slice(2);

for (const [name, run] of Object.entries(scenes)) {
  if (pick.length && !pick.includes(name)) continue;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
  await ctx.addInitScript(cursorScript);
  const p = await ctx.newPage();
  await p.goto(base);
  await p.waitForLoadState('networkidle');
  await sleep(800);

  // 마우스 도우미
  let pos = { x: W / 2, y: H / 2 };
  const m = {
    async to(x, y, steps = 24) { await p.mouse.move(x, y, { steps }); pos = { x, y }; },
    async toSel(sel) {
      const box = await p.locator(sel).first().boundingBox();
      if (!box) throw new Error('안 보임: ' + sel);
      await m.to(box.x + box.width / 2, box.y + box.height / 2);
    },
    async click() { await p.mouse.down(); await sleep(70); await p.mouse.up(); },
    async drag(a, b) {
      const box = await p.locator(b).first().boundingBox();
      await m.toSel(a); await p.mouse.down();
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 30 });
      await p.mouse.up();
    },
  };
  await m.to(W / 2, H / 2, 1);
  // 녹화 전에 해당 화면으로 옮겨 둔다 (첫 프레임이 홈으로 나오지 않게)
  await p.evaluate((v) => go(v), name === 'home' ? 'home' : name);
  await sleep(300);

  // 2배 해상도 화면을 계속 찍어 프레임으로 모은다 (스크린캐스트는 1배로만 나와서)
  const frames = [];
  const cdp = await ctx.newCDPSession(p);
  let recording = true;
  const loop = (async () => {
    while (recording) {
      const t = Date.now() / 1000;
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
      frames.push({ data, t });
    }
  })();
  await sleep(500);
  await run(p, m);
  await sleep(400);
  recording = false;
  await loop;
  const end = Date.now() / 1000;
  await ctx.close();

  // 프레임을 시간에 맞춰 mp4로
  const tmp = join(outDir, `.${name}`);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp);
  let list = '';
  frames.forEach((f, i) => {
    const file = `f${String(i).padStart(5, '0')}.png`;
    writeFileSync(join(tmp, file), Buffer.from(f.data, 'base64'));
    const next = i + 1 < frames.length ? frames[i + 1].t : Math.max(end, f.t + 0.5);
    list += `file '${file}'\nduration ${Math.max(0.001, next - f.t).toFixed(3)}\n`;
  });
  list += `file 'f${String(frames.length - 1).padStart(5, '0')}.png'\n`;
  writeFileSync(join(tmp, 'list.txt'), list);
  const mp4 = join(outDir, `${name}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'list.txt'),
    '-vf', `setpts=PTS/${SPEED},scale=2560:-2:flags=lanczos,fps=30`, '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', mp4]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp4, '-frames:v', '1', '-q:v', '2', join(outDir, `${name}.jpg`)]);
  rmSync(tmp, { recursive: true, force: true });
  console.log(`${name}: 프레임 ${frames.length}개 → ${mp4}`);
}

await browser.close();
server.close();
