#!/bin/sh
# Build the phone build of braga-3d (the same code as the site) into app/www/
# and copy it into the iOS project. docs/specs/mobile-app-v1.md, "iOS app".
#   VITE_API_ORIGIN=https://braga-3d.com sh app/build-web.sh
# VITE_API_ORIGIN: the public site the app calls for /api/* and reads ring tiles
# and photos from when they are not in the bundle or the downloaded pack
# (src/pack-fetch.js). Empty: the app has no server.
set -e
APP=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$APP/.." && pwd)
( cd "$ROOT" && npm run build:phone && node scripts/check-app-build.mjs )
rm -rf "$APP/www"
mkdir -p "$APP/www"
cp -R "$ROOT/dist-phone/." "$APP/www/"
# the service worker and the crawler files do nothing in the app
rm -rf "$APP/www/sw.js" "$APP/www/robots.txt" "$APP/www/sitemap.xml" "$APP/www/og" "$APP/www/p" "$APP/www/route" "$APP/www/404.html" "$APP/www/report" "$APP/www/qr" "$APP/www/video"
du -sh "$APP/www"
( cd "$APP" && npx cap sync ios )
