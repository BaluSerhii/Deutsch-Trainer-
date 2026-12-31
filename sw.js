self.addEventListener('install', event => {
    event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
    event.respondWith(
        fetch(event.request).catch(error => {
            if (event.request.mode !== 'navigate') {
                throw error;
            }

            return new Response(`<!doctype html>
                <html lang="ru">
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1">
                    <meta name="theme-color" content="#0f172a">
                    <title>Нет подключения — DeutschTrainer</title>
                    <style>
                        body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; box-sizing: border-box; background: #0f172a; color: #f1f5f9; font: 16px system-ui, sans-serif; text-align: center; }
                        main { max-width: 360px; }
                        button { margin-top: 16px; padding: 10px 18px; border: 0; border-radius: 10px; background: #4f46e5; color: white; font: inherit; cursor: pointer; }
                    </style>
                </head>
                <body>
                    <main>
                        <p>Нет подключения к интернету. Подключитесь к сети и обновите страницу.</p>
                        <button type="button" onclick="location.reload()">Обновить</button>
                    </main>
                </body>
                </html>`, {
                headers: { 'Content-Type': 'text/html; charset=utf-8' }
            });
        })
    );
});
