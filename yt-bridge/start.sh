#!/data/data/com.termux/files/usr/bin/sh
# Lance le pont local Auralis (téléchargement YouTube -> Musique/Auralis + bibliothèque hors-ligne).
# Usage : sh ~/auralis/yt-bridge/start.sh
cd "$(dirname "$0")" || exit 1
command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock
exec python3 server.py
