# Delta Chat для Sharkord

Русский · [English](README.en.md)

Плагин приложений Sharkord для [компьютера](https://github.com/ventordimi/sharkord-client-desktop) и
[Android](https://github.com/ventordimi/sharkord-client-mobile): чаты и звонки
[Delta Chat](https://delta.chat) рядом с личными сообщениями серверов.

## Что умеет

- Несколько аккаунтов: новый профиль, обычная почта, резервная копия или код с другого устройства.
- Сообщения выглядят как в Sharkord: ответы, вложения, голосовые, разметка Markdown.
- Звонки между двумя людьми, совместимые с Delta Chat. Вместо камеры можно показать экран.
- «Избранное» приложения и чат с самим собой здесь один чат.

Новому человеку пишут по ссылке-приглашению: письма без шифрования ядро Delta Chat больше не отправляет.

## Установка

Скачать `delta-chat-plugin.tar.gz` из
[релизов](https://github.com/ventordimi/sharkord-delta-chat/releases), файл один для Windows, Linux и Android,
и добавить его в настройках приложения, «Плагины». После этого в настройках появится вкладка
«Аккаунт Delta Chat».

Переписка хранится в данных приложения и остаётся, если плагин удалить.

## Сборка

Linux и Node 22:

```bash
npm ci
npm test
bash scripts/package.sh      # кладёт архив в out/
```

Тег `v*` публикует релиз, версия в `manifest.json` должна с ним совпадать.

## Лицензия

[MIT](LICENSE). Почтой и шифрованием занимается ядро Delta Chat (`deltachat-rpc-server`, MPL-2.0,
[исходники](https://github.com/chatmail/core)), оно лежит внутри архива из релиза.
