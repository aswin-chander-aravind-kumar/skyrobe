#!/bin/zsh
# Double-click to open the wardrobe.
cd "$(dirname "$0")" || exit 1
[ -x .venv/bin/python ] || { python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt; }
(sleep 1.5; open "http://localhost:4173/app") &
exec .venv/bin/python wardrobe.py
