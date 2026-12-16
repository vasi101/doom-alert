import { chromium } from 'playwright';

const USER = process.env.TG_USER; // set in GitHub Secrets
const EVERY = 60; // seconds between checks
const { TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: CHAT } = process.env;
const SITE = 'https://www.qfxcinemas.com';

async function movies(page, path) {
  await page.goto(SITE + path, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(5000);
  const lines = (await page.innerText('body')).split('\n').map(s => s.trim()).filter(Boolean);
  console.log('DEBUG', path, lines.length, JSON.stringify(lines.slice(0, 60)));
  // A title is the line just above "Language | Genre"
  const titles = lines.filter((l, i) => lines[i + 1]?.includes('|') && !l.includes('|'));
  return { titles: [...new Set(titles)], text: lines.join(' ') };
}

async function alertMe() {
  const msg = `Avengers: Doomsday is under Now Showing. Book: ${SITE}/now-showing`;
  const send = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT, text: msg }),
  });
  if (!send.ok) throw new Error('Telegram message failed: ' + send.status);
  for (let i = 1; i <= 10; i++) {
    const call = await fetch(`https://api.callmebot.com/start.php?user=${USER}&rpt=2&text=` +
      encodeURIComponent('Doomsday booking may be open on Q F X'));
    const reply = await call.text();
    console.log('Call attempt', i, call.status);
    if (call.ok && !/flood|error|line is busy, skip/i.test(reply)) break;
    await new Promise(r => setTimeout(r, 60000));
  }
}

const browser = await chromium.launch();
const page = await browser.newPage();
let alerted = false;

if (!TOKEN || !CHAT || !USER) throw new Error('A secret is missing');
const hello = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage?chat_id=${CHAT}&text=Watcher+started`);
console.log('Start message status:', hello.status);

while (true) {
  try {
    const now = await movies(page, '/now-showing');
    console.log('\n' + new Date().toLocaleTimeString() + ' NOW SHOWING');
    console.log(now.titles.join('\n') || '(no titles read)');
    const soon = await movies(page, '/upcoming');
    console.log('--- UPCOMING ---');
    console.log(soon.titles.join('\n') || '(no titles read)');

    if (!alerted && /avengers\W*doomsday/i.test(now.text)) {
      await alertMe();
      alerted = true;
    }
  } catch (e) {
    console.log('Check failed:', e.message);
  }
  await new Promise(r => setTimeout(r, EVERY * 1000));
}
