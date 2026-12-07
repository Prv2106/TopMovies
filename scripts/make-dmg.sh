#!/bin/sh
# Builds dist/TopMovies.dmg: a small macOS launcher for this checkout.
# The app starts the local server (if it isn't running) and opens TopMovies in a window.
# shortcut: it runs this folder's code with your installed Node, so it isn't a standalone app to give to others.
set -e
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
APP=dist/TopMovies.app

npm run build
rm -rf "$APP" dist/TopMovies.dmg dist/dmg
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

# icon from the logo
ICONSET=dist/TopMovies.iconset
mkdir -p "$ICONSET"
for s in 16 32 128 256 512; do
  sips -z $s $s docs/logo.png --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s * 2)) $((s * 2)) docs/logo.png --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/TopMovies.icns"
rm -rf "$ICONSET"

cat > "$APP/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>TopMovies</string>
  <key>CFBundleIdentifier</key><string>local.topmovies.launcher</string>
  <key>CFBundleExecutable</key><string>TopMovies</string>
  <key>CFBundleIconFile</key><string>TopMovies</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0.0</string>
</dict></plist>
EOF

cat > "$APP/Contents/MacOS/TopMovies" <<EOF
#!/bin/zsh -l
URL=http://localhost:3000
if ! curl -s -o /dev/null "\$URL/api/auth/me"; then
  cd "$ROOT" || exit 1
  nohup npm start >> "\$HOME/Library/Logs/TopMovies.log" 2>&1 &
  for i in {1..40}; do curl -s -o /dev/null "\$URL/api/auth/me" && break; sleep 0.25; done
fi
# own window without browser tabs when Chrome is installed, otherwise the default browser
open -na "Google Chrome" --args --app="\$URL" 2>/dev/null || open "\$URL"
EOF
chmod +x "$APP/Contents/MacOS/TopMovies"

mkdir dist/dmg
cp -R "$APP" dist/dmg/
ln -s /Applications dist/dmg/Applications
hdiutil create -volname TopMovies -srcfolder dist/dmg -ov -format UDZO dist/TopMovies.dmg >/dev/null
rm -rf dist/dmg
echo "Created dist/TopMovies.dmg"
