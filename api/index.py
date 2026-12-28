"""Vercel's way in. Every page and request that is not a file in public/ arrives here."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from wardrobe import Handler  # noqa: E402


class handler(Handler):
    pass
