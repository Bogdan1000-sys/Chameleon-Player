# 🦎 Chameleon Player

**Каждый трек красит по-своему.** Интерфейс берёт цвет с обложки и меняется вместе с музыкой.

Вставьте ссылку на YouTube и слушайте. На устройстве хранятся только ссылки и метаданные (localStorage), аудио не сохраняется.

**Открыть:** https://bogdan1000-sys.github.io/Chameleon-Player/ (в Chrome можно установить как приложение).

## Структура

    index.html
    manifest.webmanifest
    ico/                           иконки приложения
    server.py                      статика + /api/audio-url/{id} (yt-dlp)
    src/
      main.js                      сборка: навигация, экраны, связь UI, плеера и хранилищ
      config.js                    выбор движка, ключи хранилища
      styles.css                   тема, экраны, списки, плееры, нижняя шторка
      models/
        track.js                   Track + createTrack()
        playlist.js                Playlist + createPlaylist()
        catalog.js                 альбомы и авторы поверх библиотеки
        sort.js                    типы и направления сортировки
      storage/
        LibraryStore.js            треки в localStorage
        PlaylistStore.js           плейлисты в localStorage
        EntityStore.js             альбомы и авторы в localStorage
        backup.js                  экспорт и импорт (добавить, обновить, переписать)
      engines/
        PlayerEngine.js            контракт движка и события
        YouTubeIframeEngine.js     скрытый плеер YouTube
        AudioStreamEngine.js       <audio> + прямая ссылка с локального сервера
        MockEngine.js              таймер-заглушка для отладки интерфейса
        youtubeApi.js, index.js    загрузчик IFrame API, фабрика движков
      resolvers/                   ссылка -> Track (YouTube oEmbed)
      services/
        localServerClient.js       запрос ссылки на аудио у server.py
        youtubePlaylist.js         импорт плейлиста YouTube
        search.js                  нечёткий поиск по триграммам
        lyrics.js                  тексты песен с lrclib.net
      state/Player.js              очередь, режимы, громкость, управление движком
      ui/
        Home.js                    главный экран с плитками плейлистов
        TrackList.js               список треков
        rows.js                    строки авторов, альбомов, плейлистов и фильтры
        dragReorder.js             перетаскивание треков
        AddPanel.js                добавление видео и плейлистов по ссылкам
        TrackMenu.js               меню трека и меню данных
        sheet.js                   общая нижняя шторка и формы
        NowPlaying.js              мини-плеер <-> полный плеер, фейдеры, кнопки
        Lyrics.js                  текст песни и его синхронизация
        theme.js                   цвет интерфейса по обложке
        mediaSession.js            управление с экрана блокировки
        wakeLock.js                экран не гаснет (только для youtube-iframe)
        format.js                  форматирование времени и числа треков
