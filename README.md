# Плеер

Вставляешь ссылку на YouTube, приложение играет трек. На устройстве хранятся только
ссылки и метаданные (localStorage), аудио не сохраняется.

## Запуск

ES-модули не работают через `file://`, нужен сервер.

Только интерфейс и движок `youtube-iframe` (по умолчанию):

    python server.py          # http://localhost:8000

(подойдёт и любой статический сервер: `npx serve -l 8000`, Live Server и т.д.)

Фоновое воспроизведение (движок `audio-stream`): в `src/config.js` поставить
`engine: 'audio-stream'` и запускать именно `python server.py` на устройстве,
где установлены yt-dlp, yt-dlp-ejs и Node.js 22+:

    pip install -U yt-dlp yt-dlp-ejs
    python server.py

Для Media Session на телефоне нужен https или `localhost`.

## Структура

    index.html
    server.py                      статика + /api/audio-url/{id} (yt-dlp)
    src/
      main.js                      сборка: DOM <-> плеер <-> хранилище
      config.js                    выбор движка, ключ хранилища
      styles.css                   тема, мини-плеер и полный плеер, список
      models/track.js              Track + createTrack()
      engines/
        PlayerEngine.js            контракт движка и события
        YouTubeIframeEngine.js     скрытый плеер YouTube
        AudioStreamEngine.js       <audio> + прямая ссылка с локального сервера
        MockEngine.js              таймер-заглушка для отладки интерфейса
        youtubeApi.js, index.js    загрузчик IFrame API, фабрика движков
      resolvers/                   ссылка -> Track (YouTube oEmbed)
      services/localServerClient.js  запрос ссылки на аудио у server.py
      storage/LibraryStore.js      localStorage
      state/Player.js              очередь, режимы, громкость, управление движком
      ui/
        NowPlaying.js              мини-плеер <-> полный плеер, фейдеры, кнопки
        TrackList.js               список треков
        theme.js                   цвет интерфейса по обложке
        mediaSession.js            управление с экрана блокировки
        wakeLock.js                экран не гаснет (только для youtube-iframe)
        format.js
