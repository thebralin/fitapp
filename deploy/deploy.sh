#!/usr/bin/env sh
# Выкладка на VDS (данные сервера — в vds.md).
#   npm run deploy:setup   первый раз: папка, nginx, HTTPS, затем выкладка (спросит пароль sudo)
#   npm run deploy         обновление: тесты, сборка, новая версия на сервере
# На сервере: /var/www/fitapp/releases/<версия>, current → последняя, img/ — фото упражнений.
# Другой сервер: DEPLOY_HOST=user@host npm run deploy
set -e
HOST="${DEPLOY_HOST:-bo@92.38.49.32}"
DOMAIN=fitapp.bralin.kz
APP=/var/www/fitapp
KEEP=3 # сколько последних версий хранить для отката

# На Windows npm из sh — bash-скрипт, а bash там может оказаться WSL без дистрибутива
npm() { if [ "$OS" = Windows_NT ]; then npm.cmd "$@"; else command npm "$@"; fi; }

if [ "$1" = "--setup" ]; then
  scp deploy/nginx.conf "$HOST:/tmp/fitapp.nginx"
  ssh -t "$HOST" "set -e
    sudo mkdir -p $APP/releases
    sudo chown -R \$(id -un): $APP
    if [ -e /etc/nginx/sites-available/fitapp ]; then
      echo 'nginx-конфиг fitapp уже есть, не трогаю'
    else
      sudo install -m 644 /tmp/fitapp.nginx /etc/nginx/sites-available/fitapp
      sudo ln -sf /etc/nginx/sites-available/fitapp /etc/nginx/sites-enabled/fitapp
      sudo nginx -t
      sudo systemctl reload nginx
    fi
    rm -f /tmp/fitapp.nginx
    sudo certbot --nginx -d $DOMAIN --redirect --keep-until-expiring"
fi

[ -d public/exercise-db/img ] || npm run fetch-db
npm test
npm run build

if ! ssh "$HOST" "test -d $APP/img"; then
  echo "Заливаю фото упражнений (~95 МБ, один раз)..."
  tar -cf - -C public/exercise-db img | ssh "$HOST" "set -e; cd $APP
    rm -rf img.tmp; mkdir img.tmp; tar -xf - -C img.tmp
    rm -rf img; mv img.tmp/img img; rmdir img.tmp"
fi

REL=$(date +%Y%m%d-%H%M%S)
tar -czf - --exclude=./exercise-db/img -C dist . | ssh "$HOST" "set -e; cd $APP
  mkdir releases/$REL; tar -xzf - -C releases/$REL
  ln -sfn $APP/releases/$REL current.tmp; mv -T current.tmp current
  ls -1d releases/* | sort | head -n -$KEEP | xargs -r rm -rf"
echo "Готово: https://$DOMAIN (версия $REL)"
