"""
app/main.py
───────────
Entry point for the trading platform.

Run with:
    python -m app.main
    # or after pip install -e .:
    trade
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

# ── Load .env before anything else ───────────────────────────
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent / ".env")
load_dotenv(Path(__file__).parent.parent.parent / ".env", override=False)

# ── Pull keychain credentials into env ─
from config.credentials import load_all as _load_keychain

_load_keychain()

from rich.console import Console

console = Console()

BANNER = """
[bold cyan]
 ████████╗██████╗  █████╗ ██████╗ ███████╗
    ██╔══╝██╔══██╗██╔══██╗██╔══██╗██╔════╝
    ██║   ██████╔╝███████║██║  ██║█████╗
    ██║   ██╔══██╗██╔══██║██║  ██║██╔══╝
    ██║   ██║  ██║██║  ██║██████╔╝███████╗
    ╚═╝   ╚═╝  ╚═╝╚═╝  ╚═╝╚═════╝ ╚══════╝
[/bold cyan]
[dim]  Trading & Market Intelligence Platform[/dim]
"""


def main() -> None:
    console.print(BANNER)

    use_tui = "--tui" in sys.argv

    # ── AI provider setup (runs once if not yet configured) ──────
    from agent.core import ensure_ai_provider_configured

    ensure_ai_provider_configured()

    if use_tui:
        from ui.app import run_tui

        run_tui()
    else:
        from app.repl import run_repl

        run_repl()


if __name__ == "__main__":
    exit_code = 0
    try:
        main()
    except Exception as e:
        console.print(f"[red]Fatal error: {e}[/red]")
        import traceback

        traceback.print_exc()
        exit_code = 1
    finally:
        sys.exit(exit_code)
