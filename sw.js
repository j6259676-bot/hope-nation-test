// Hope Nation 家人們 — service worker
//
// 規格：my-agent/100_Todo/projects/hope-nation-perf/SPEC.md
//
// 只快取「外殼」——App 本身的程式碼與資源。
// 後端 API 的回應一律不進這裡的快取。這條界線是硬的：越界就等於偷做
// stale-while-revalidate（先給舊資料），而那在規格階段已經被否決，
// 理由是排班是協調型工具，錯的資料比慢的資料傷害大。
//
// 本版（切片 1）只做外殼快取。自動更新、版本提示、自我移除開關在切片 2。

const VERSION = '2026-08-07a';
const SHELL_CACHE = 'hn-shell-' + VERSION;

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((n) => n.startsWith('hn-shell-') && n !== SHELL_CACHE)
            .map((n) => caches.delete(n))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // 跨網域一律不攔截 —— 後端 API（script.google.com）與 Google Fonts
  // 都走瀏覽器原本的路。API 回應不進快取的規則就落在這一行。
  if (url.origin !== self.location.origin) return;

  // 版本檔永遠走網路。它是日後所有遠端指令（含自我移除）的通道，
  // 一旦被快取住，我們就失去對裝置下指令的能力 —— service worker
  // 最危險的失敗模式就是把自己鎖死。
  if (url.pathname.endsWith('/version.json')) return;

  // 開啟 App 這一下：直接給快取裡的外殼，不等網路。
  // 這就是「秒開」的來源。
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((hit) => hit || fetch(req))
    );
    return;
  }

  event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
