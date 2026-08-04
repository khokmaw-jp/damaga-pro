const CLOSED_PAGE = `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow, noarchive">
  <title>Webサイト閉鎖のお知らせ</title>
  <style>
    :root { color-scheme: light; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
    body { display: grid; min-height: 100vh; margin: 0; place-items: center; background: #f5f5f5; color: #222; }
    main { width: min(36rem, calc(100% - 3rem)); padding: 3rem 1.5rem; text-align: center; }
    h1 { margin: 0 0 1rem; font-size: clamp(1.5rem, 5vw, 2rem); }
    p { margin: 0; line-height: 1.8; }
  </style>
</head>
<body>
  <main>
    <h1>Webサイト閉鎖のお知らせ</h1>
    <p>このWebサイトは閉鎖しました。</p>
  </main>
</body>
</html>`;

export default {
  async fetch(request) {
    const body = request.method === 'HEAD' ? null : CLOSED_PAGE;

    return new Response(body, {
      status: 410,
      statusText: 'Gone',
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow, noarchive',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      },
    });
  },
};
