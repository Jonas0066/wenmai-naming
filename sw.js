var CACHE = "wenmai-3.0.1-rc3";
// 资源清单＝本应用实际会请求的全部同源资源（数据 9 件 + core/app/style/图标/入口）；
// 版本与 VERSION=3.0.1-oss.1 一致；install 全量缓存成功才激活（addAll 任一失败即不激活，避免混版）。
var ASSETS = ["./", "./index.html", "./core.js", "./app.js", "./style.css", "./manifest.webmanifest", "./icon.svg",
  "./data/names.json", "./data/pinyin.json", "./data/poems.json", "./data/wuxing.json", "./data/gloss.json", "./data/cities.json", "./data/poemctx.json", "./data/linesense.json", "./data/works.json", "./data/curated.json", "./data/culture.json", "./data/surnames.json",
  "./data/vendor/lunar.min.js"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      // 仅清理本应用命名空间（wenmai- 前缀）的旧版本缓存，不动同源其他缓存
      return Promise.all(keys.filter(function (k) { return k.indexOf("wenmai-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  e.respondWith(
    // ignoreSearch：页面请求带 ?v=3_0_1_oss1 而预缓存键无查询串——忽略查询才能在首次安装完成即离线可用
    caches.open(CACHE).then(function (c) { return c.match(e.request, { ignoreSearch: true }); }).then(function (hit) {
      if (hit) return hit;
      return fetch(e.request).then(function (res) {
        if (res.ok && new URL(e.request.url).origin === location.origin) {
          var clone = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, clone); });
        }
        return res;
      });
    })
  );
});
