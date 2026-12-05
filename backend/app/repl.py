"""
app/repl.py
────────────
Command REPL — the main interactive trading & analysis loop.
"""

from __future__ import annotations

import os
from prompt_toolkit import PromptSession
from prompt_toolkit.completion import WordCompleter
from prompt_toolkit.formatted_text import HTML
from prompt_toolkit.history import FileHistory
from prompt_toolkit.styles import Style
from rich.console import Console
from rich.panel import Panel
from rich.table import Table

from market.models import Quote, UserProfile
from agent.core import get_agent, ALL_PROVIDERS

console = Console()

HISTORY_FILE = "~/.trading_platform/.repl_history"

COMMANDS = [
    # Analysis
    "analyze",
    "deep-analyze",
    "ai",
    "strategy",
    "morning-brief",
    "fundamentals",
    "ensemble",
    "sentiment",
    "quick",
    "persona",
    "debate",
    "mtf",
    "harness",
    # Market Data
    "quote",
    "earnings",
    "flows",
    "events",
    "patterns",
    "macro",
    "deals",
    "bulk-deals",
    "most-active",
    "active",
    "oi",
    "oi-profile",
    "iv-smile",
    "smile",
    "gex",
    "scan",
    "dcf",
    # Memory & Learning
    "memory",
    "profile",
    "drift",
    "audit",
    "search",
    # Session / System
    "provider",
    "telegram",
    "clear",
    "credentials",
    "tui",
    "web",
    "help",
    "quit",
    "exit",
]

STYLE = Style.from_dict(
    {
        "prompt": "bold ansicyan",
    }
)


def cmd_help() -> None:
    sections = {
        "Analysis (AI-powered)": [
            ("analyze <SYM>", "Multi-agent analysis (7 analysts + debate + trade plan)"),
            ("deep-analyze <SYM>", "Full LLM mode (11 calls — every analyst uses AI)"),
            ("ai <message>", "Chat with AI — follow-ups keep context"),
            ("strategy new [--simple]", "Build a strategy from plain English"),
            ("strategy list", "List saved strategies"),
            ("strategy library", "Browse curated strategies"),
            ("morning-brief", "Daily market context + AI narrative"),
            ("fundamentals <SYM>", "India fundamentals scorer (ROE/NPM/D-E/pledge rubric)"),
            ("ensemble <SYM>", "5-strategy weighted signal ensemble (trend+momentum+Hurst)"),
            ("sentiment <SYM>", "India sentiment pipeline (FII flows+news+bulk deals)"),
            ("quick <SYM>", "Fast 1-call scanner (3-5s)"),
            ("mtf <SYM>", "Multi-timeframe confluence analysis"),
        ],
        "Market Data": [
            ("quote <SYM> [SYM...]", "Live price, OHLC, volume, and change"),
            ("earnings [SYM...]", "Upcoming quarterly results calendar"),
            ("flows", "FII/DII flow intelligence with signals"),
            ("events [days]", "Event-driven strategy recommendations"),
            ("patterns", "Active India-specific market patterns"),
            ("macro [SYM]", "USD/INR, crude, gold + stock linkages"),
            ("deals [SYM]", "Bulk and block deals"),
            ("most-active", "Most active stocks by volume / value"),
            ("oi-profile [SYM]", "Open interest profile by strike"),
            ("gex [SYM]", "Gamma Exposure & regime"),
            ("iv-smile [SYM]", "IV smile / skew"),
            ("dcf <SYM>", "Discounted Cash Flow valuation"),
        ],
        "Memory & Learning": [
            ("memory", "Recent trade analyses"),
            ("memory stats", "Performance statistics"),
            ("memory <SYM>", "Past analyses for a symbol"),
            ("memory outcome ID WIN [pnl]", "Record trade outcome"),
            ("profile", "Your personal trading style"),
            ("drift", "Model drift detection"),
            ("audit <ID>", "Post-mortem on a specific trade"),
            ("search <query>", "Search past analyses"),
        ],
        "Session": [
            ("provider [name|setup]", "Show/switch AI provider, or run setup wizard"),
            ("telegram [setup]", "Start bot / run guided setup wizard"),
            ("clear", "Start fresh AI conversation (reset context)"),
            ("credentials", "Manage API keys"),
            ("quit / exit", "Exit"),
        ],
    }

    for section, commands in sections.items():
        lines = []
        for cmd, desc in commands:
            lines.append(f"  [cyan]{cmd:34s}[/cyan] {desc}")
        console.print(
            Panel(
                "\n".join(lines),
                title=f"[bold]{section}[/bold]",
                border_style="dim",
                padding=(0, 1),
            )
        )


def cmd_quote(symbols: list[str]) -> None:
    from market.quotes import get_quote

    instruments = []
    for sym in symbols:
        upper = sym.upper()
        if ":" in upper:
            instruments.append(upper)
        elif upper.endswith("-INDEX") or upper.endswith("-EQ"):
            instruments.append(f"NSE:{upper}")
        else:
            instruments.append(f"NSE:{upper}-EQ")

    quotes = get_quote(instruments)
    if not quotes:
        console.print(
            f"[red]No data found for {', '.join(symbols)}.[/red]\n"
            "[dim]Check the symbol name or try during market hours.[/dim]"
        )
        return

    if len(quotes) == 1:
        key = next(iter(quotes))
        q = quotes[key]
        chg_style = "green" if q.change >= 0 else "red"
        arrow = "▲" if q.change >= 0 else "▼"

        console.print()
        console.print(f"  [bold white]{q.symbol}[/bold white]  [dim]{key}[/dim]")
        console.print(
            f"  [bold]{arrow} ₹{q.last_price:,.2f}[/bold]  "
            f"[{chg_style}]{q.change:+,.2f} ({q.change_pct:+.2f}%)[/{chg_style}]"
        )
        console.print()

        detail = Table(show_header=False, box=None, padding=(0, 2))
        detail.add_column(style="dim")
        detail.add_column(justify="right", style="bold")
        detail.add_row("Open", f"₹{q.open:,.2f}")
        detail.add_row("High", f"[green]₹{q.high:,.2f}[/green]")
        detail.add_row("Low", f"[red]₹{q.low:,.2f}[/red]")
        detail.add_row("Prev Close", f"₹{q.close:,.2f}")
        detail.add_row("Volume", f"{q.volume:,}")
        if q.bid is not None and q.ask is not None:
            detail.add_row("Bid / Ask", f"₹{q.bid:,.2f} / ₹{q.ask:,.2f}")
        if q.oi is not None:
            detail.add_row("Open Interest", f"{q.oi:,}")
        console.print(detail)
        console.print()
    else:
        table = Table(title="Live Quotes", show_header=True, header_style="bold cyan")
        table.add_column("Symbol", style="bold white")
        table.add_column("LTP", justify="right")
        table.add_column("Change", justify="right")
        table.add_column("% Change", justify="right")
        table.add_column("Open", justify="right")
        table.add_column("High", justify="right")
        table.add_column("Low", justify="right")
        table.add_column("Volume", justify="right")

        for key, q in quotes.items():
            chg_style = "green" if q.change >= 0 else "red"
            table.add_row(
                q.symbol,
                f"₹{q.last_price:,.2f}",
                f"[{chg_style}]{q.change:+,.2f}[/{chg_style}]",
                f"[{chg_style}]{q.change_pct:+.2f}%[/{chg_style}]",
                f"₹{q.open:,.2f}",
                f"₹{q.high:,.2f}",
                f"₹{q.low:,.2f}",
                f"{q.volume:,}",
            )
        console.print()
        console.print(table)
        console.print()


def _handle_memory_command(args: list[str]) -> None:
    from engine.memory import trade_memory

    sub = args[0].lower() if args else "list"
    if sub == "stats":
        trade_memory.print_stats()
    elif sub == "list":
        n = int(args[1]) if len(args) > 1 else 10
        trade_memory.print_recent(n)
    elif sub == "outcome":
        if len(args) < 3:
            console.print("[red]Usage: memory outcome <trade_id> WIN|LOSS [pnl] [notes][/red]")
            return
        trade_id = args[1]
        outcome = args[2].upper()
        pnl = float(args[3]) if len(args) > 3 else None
        notes = " ".join(args[4:]) if len(args) > 4 else ""
        if trade_memory.record_outcome(trade_id, outcome=outcome, actual_pnl=pnl, notes=notes):
            console.print(f"[green]Recorded outcome for {trade_id}: {outcome}[/green]")
        else:
            console.print(f"[red]Trade ID {trade_id} not found.[/red]")
    elif sub == "reflect":
        if len(args) < 2:
            console.print("[red]Usage: memory reflect <trade_id>[/red]")
            return
        trade_id = args[1]
        llm_provider = None
        try:
            from agent.core import ToolRegistry, get_fast_provider, get_deep_provider

            llm_provider = get_fast_provider(
                ToolRegistry(), deep_provider=get_deep_provider(ToolRegistry())
            )
        except Exception:
            pass
        console.print(f"[dim]Reflecting on trade {trade_id}...[/dim]")
        lesson = trade_memory.reflect_and_remember(trade_id, llm_provider=llm_provider)
        if not lesson:
            console.print(f"[red]Trade ID {trade_id} not found.[/red]")
        else:
            console.print(f"\n[bold]Lesson:[/bold] {lesson}\n")
    elif sub == "clear":
        from pathlib import Path
        from rich.prompt import Prompt

        if Prompt.ask("[bold]Confirm delete all trade memory?[/bold]", default="no") == "yes":
            p = Path.home() / ".trading_platform" / "trade_memory.json"
            if p.exists():
                p.unlink()
            trade_memory._records = []
            console.print("[green]Trade memory cleared.[/green]")
    else:
        symbol = sub.upper()
        records = trade_memory.query(symbol=symbol)
        if records:
            console.print(f"\n[bold]Past analyses for {symbol}:[/bold]")
            for r in records:
                verdict_style = {
                    "BUY": "green",
                    "STRONG_BUY": "bold green",
                    "SELL": "red",
                    "STRONG_SELL": "bold red",
                }.get(r.verdict, "yellow")
                outcome_str = f" → {r.outcome}" if r.outcome else ""
                console.print(
                    f"  [{r.id}] {r.timestamp[:10]}  "
                    f"[{verdict_style}]{r.verdict}[/{verdict_style}] "
                    f"(conf: {r.confidence}%) {r.strategy or ''}{outcome_str}"
                )
            console.print()
        else:
            console.print(f"[dim]No analyses found for {symbol}.[/dim]")


def _handle_patterns_command() -> None:
    from engine.patterns import get_active_patterns

    patterns = get_active_patterns()
    if not patterns:
        console.print("[dim]No specific patterns active today.[/dim]")
        return

    console.print(f"\n[bold]Active Market Patterns ({len(patterns)}):[/bold]\n")
    for p in patterns:
        impact_style = {
            "BULLISH": "green",
            "BEARISH": "red",
            "VOLATILE": "yellow",
            "NEUTRAL": "white",
        }.get(p.impact, "white")
        console.print(
            f"  [{impact_style}]{p.impact:9s}[/{impact_style}] "
            f"[bold]{p.name}[/bold] (confidence: {p.confidence}%)"
        )
        console.print(f"             {p.description[:100]}")
        console.print(f"             [cyan]Action:[/cyan] {p.action}")
        console.print()


def _cmd_web(port: int = 8765) -> None:
    import threading
    import webbrowser

    try:
        import uvicorn
    except ImportError:
        console.print(
            "[red]uvicorn not installed.[/red] Run: [bold]pip install uvicorn[standard][/bold]"
        )
        return

    url = f"http://localhost:{port}"
    console.print(f"\n[bold cyan]Starting web server on {url}[/bold cyan]")
    console.print("[dim]Press Ctrl+C in this terminal to stop the server.[/dim]\n")

    def _open():
        import time as _time

        _time.sleep(1.2)
        webbrowser.open(url)

    threading.Thread(target=_open, daemon=True).start()
    uvicorn.run(
        "web.api:app",
        host="0.0.0.0",
        port=port,
        log_level="warning",
    )
    console.print("[dim]\nWeb server stopped. Back in REPL.[/dim]\n")


def run_repl() -> None:
    history_path = os.path.expanduser(HISTORY_FILE)
    os.makedirs(os.path.dirname(history_path), exist_ok=True)

    session: PromptSession | None = None
    try:
        session = PromptSession(
            history=FileHistory(history_path),
            completer=WordCompleter(COMMANDS, ignore_case=True),
            style=STYLE,
        )
    except Exception:
        session = None

    console.print("\n[dim]Type [bold]help[/bold] for commands, [bold]quit[/bold] to exit.[/dim]\n")

    # Auto-discover and register skill plugins
    try:
        from engine.skill_loader import auto_register_skills
        from agent.tools import build_registry as _build_skill_registry

        _skill_registry = _build_skill_registry()
        _registered = auto_register_skills(_skill_registry)
        if _registered:
            console.print(f"[dim]Skills loaded: {', '.join(_registered)}[/dim]")
    except Exception:
        pass

    def _build_prompt():
        try:
            from bot.status import get_badge

            badge = get_badge()
        except Exception:
            badge = ""
        if badge:
            return HTML(f'<b>trade</b><style fg="orange">{badge}</style> ❯ ')
        return "trade ❯ "

    while True:
        try:
            if session is not None:
                raw = session.prompt(_build_prompt).strip()
            else:
                raw = input("trade > ").strip()
        except EOFError:
            if session is None:
                break
            console.print("\n[yellow]Use 'quit' to exit.[/yellow]")
            continue
        except KeyboardInterrupt:
            console.print("\n[yellow]Use 'quit' to exit.[/yellow]")
            continue

        if not raw:
            continue

        parts = raw.split()
        command = parts[0].lower()
        args = parts[1:]

        try:
            # ── Session / Navigation ──────────────────────────
            if command in ("quit", "exit", "q"):
                console.print("[dim]Goodbye.[/dim]")
                import os as _os

                _os._exit(0)

            elif command == "help":
                cmd_help()

            elif command == "clear":
                agent = get_agent()
                agent.clear_history()
                from agent.harness import clear_history as clear_harness_history

                clear_harness_history()
                console.print("[dim]Context cleared.[/dim]")

            elif command == "provider":
                if args and args[0].lower() == "setup":
                    agent = get_agent()
                    agent.run_setup_wizard()
                elif args:
                    new_provider = args[0].lower()
                    new_model = args[1] if len(args) > 1 else None
                    if new_provider not in ALL_PROVIDERS:
                        console.print(
                            f"[red]Unknown provider '{new_provider}'.[/red] "
                            f"Valid: {', '.join(ALL_PROVIDERS)}\n"
                            f"  Or run [cyan]provider setup[/cyan] for the guided wizard."
                        )
                    else:
                        agent = get_agent()
                        agent.switch_provider(new_provider, new_model)
                else:
                    agent = get_agent()
                    agent.list_providers()

            elif command == "credentials":
                from config.credentials import cmd_credentials

                cmd_credentials(args)

            elif command == "telegram":
                sub = args[0].lower() if args else ""
                if sub == "setup":
                    try:
                        from bot.telegram_bot import run_setup_wizard

                        run_setup_wizard()
                    except Exception as e:
                        console.print(f"[red]Telegram setup failed:[/red] {e}")
                else:
                    try:
                        from bot.telegram_bot import run_bot_background, _load_chat_id

                        run_bot_background()
                        chat_id = _load_chat_id()
                        if not chat_id:
                            console.print(
                                "[green]Telegram bot started.[/green]\n"
                                "[dim]Send /start to your bot on Telegram to enable push notifications.[/dim]"
                            )
                        else:
                            console.print("[green]Telegram bot started.[/green]")
                    except Exception as e:
                        console.print(f"[red]Telegram bot failed:[/red] {e}")

            elif command == "tui":
                from ui.app import run_tui

                run_tui()

            elif command == "web":
                port = int(args[0]) if args and args[0].isdigit() else 8765
                _cmd_web(port)

            # ── Market Data ───────────────────────────────────
            elif command == "quote":
                if not args:
                    console.print(
                        "[red]Usage: quote <SYMBOL> [SYMBOL ...][/red]\n"
                        "[dim]  quote RELIANCE\n"
                        "  quote TCS INFY WIPRO\n"
                        "  quote NIFTY BANKNIFTY[/dim]"
                    )
                else:
                    idx_aliases = {
                        "NIFTY": "NSE:NIFTY50-INDEX",
                        "NIFTY50": "NSE:NIFTY50-INDEX",
                        "BANKNIFTY": "NSE:NIFTYBANK-INDEX",
                        "NIFTYBANK": "NSE:NIFTYBANK-INDEX",
                        "SENSEX": "BSE:SENSEX-INDEX",
                        "VIX": "NSE:INDIAVIX-INDEX",
                        "INDIAVIX": "NSE:INDIAVIX-INDEX",
                        "FINNIFTY": "NSE:FINNIFTY-INDEX",
                    }
                    resolved = [idx_aliases.get(a.upper(), a) for a in args]
                    cmd_quote(resolved)

            elif command == "earnings":
                from market.earnings import print_earnings_calendar

                syms = [a.upper() for a in args] if args else None
                print_earnings_calendar(syms)

            elif command == "flows":
                from market.flow_intel import print_flow_report

                print_flow_report()

            elif command == "events":
                from market.events import print_events

                days = int(args[0]) if args and args[0].isdigit() else 7
                try:
                    print_events(days)
                except Exception:
                    console.print(f"[dim]No upcoming major market events in next {days} days.[/dim]")

            elif command == "patterns":
                _handle_patterns_command()

            elif command == "macro":
                from market.macro import print_macro_snapshot

                sym = args[0].upper() if args else None
                print_macro_snapshot(sym)

            elif command in ("bulk-deals", "block-deals", "deals"):
                from market.bulk_deals import print_deals

                sym = args[0].upper() if args and not args[0].startswith("-") else None
                print_deals(symbol=sym)

            elif command in ("most-active", "active"):
                from market.active_stocks import print_most_active

                by = "value" if "--value" in args else "volume"
                print_most_active(by=by)

            elif command in ("oi-profile", "oi"):
                from market.oi_profile import print_oi_profile

                sym = args[0].upper() if args else "NIFTY"
                print_oi_profile(sym)

            elif command in ("iv-smile", "smile"):
                from analysis.volatility_surface import print_iv_smile

                sym = args[0].upper() if args else "NIFTY"
                print_iv_smile(sym)

            elif command == "gex":
                from analysis.gex import print_gex

                sym = args[0].upper() if args else "NIFTY"
                print_gex(sym)

            elif command == "scan":
                from market.options_scanner import print_scan_results

                quick = "--quick" in args
                syms = [a.upper() for a in args if not a.startswith("-")] or None
                print_scan_results(symbols=syms, quick=quick)

            elif command == "dcf":
                if not args:
                    console.print("[red]Usage: dcf SYMBOL [--growth 15] [--wacc 12][/red]")
                else:
                    from analysis.dcf import print_dcf

                    sym = args[0].upper()
                    growth = None
                    wacc_val = None
                    if "--growth" in args:
                        idx = args.index("--growth")
                        if idx + 1 < len(args):
                            try:
                                growth = float(args[idx + 1])
                            except ValueError:
                                pass
                    if "--wacc" in args:
                        idx = args.index("--wacc")
                        if idx + 1 < len(args):
                            try:
                                wacc_val = float(args[idx + 1])
                            except ValueError:
                                pass
                    print_dcf(sym, growth_rate=growth, wacc=wacc_val)

            # ── AI Analysis & Research ─────────────────────────
            elif command == "morning-brief":
                from app.commands.morning_brief import run as brief_run

                brief_run(use_agent=True)

            elif command == "analyze":
                symbol = args[0].upper() if args else ""
                inline_context = " ".join(args[1:]).strip() or None
                if not symbol:
                    console.print("[red]Usage: analyze <SYMBOL> [context hints][/red]")
                else:
                    agent = get_agent()
                    if inline_context:
                        console.print(f"[dim]  ◆ Context: {inline_context}[/dim]")

                    def _make_context_cb(_ctx):
                        def _cb():
                            return _ctx

                        return _cb

                    from agent.multi_agent import MultiAgentAnalyzer
                    from agent.core import build_fast_provider_from_env
                    from agent.scratchpad import get_scratchpad

                    get_scratchpad(symbol=symbol)
                    _fast_provider = build_fast_provider_from_env(registry=agent._registry)
                    _analyzer = MultiAgentAnalyzer(
                        registry=agent._registry,
                        llm_provider=agent._provider,
                        fast_llm_provider=_fast_provider,
                        parallel=True,
                        verbose=True,
                        risk_debate=False,
                        context_prompt_callback=_make_context_cb(inline_context),
                    )
                    _analyzer.analyze(symbol, "NSE")

            elif command == "deep-analyze":
                symbol = args[0].upper() if args else ""
                inline_context = " ".join(args[1:]).strip() or None
                if not symbol:
                    console.print("[red]Usage: deep-analyze <SYMBOL> [context hints][/red]")
                else:
                    agent = get_agent()
                    if inline_context:
                        console.print(f"[dim]  ◆ Context: {inline_context}[/dim]")
                    try:
                        from agent.deep_agent import DeepAnalyzer

                        deep = DeepAnalyzer(
                            registry=agent._registry,
                            llm_provider=agent._provider,
                            context=inline_context,
                        )
                        deep.analyze(symbol)
                    except Exception as e:
                        console.print(f"[red]Deep analysis failed:[/red] {e}")
                        agent.run_multi_agent_analysis(symbol)

            elif command == "quick":
                if not args:
                    console.print("[dim]Usage: quick <SYMBOL> [SYMBOL2 ...][/dim]")
                else:
                    from agent.quick_scan import QuickScanner

                    agent = get_agent()
                    scanner = QuickScanner(
                        provider=getattr(agent, "_provider", None),
                        registry=getattr(agent, "_registry", None),
                    )
                    symbols = [a.upper() for a in args if not a.startswith("-")]
                    if len(symbols) == 1:
                        sym = symbols[0]
                        console.print(f"\n  [dim]Scanning {sym}...[/dim]")
                        result = scanner.scan(sym)
                        if result.error:
                            console.print(f"  [red]Error:[/red] {result.error}")
                        else:
                            v_style = {"BUY": "green", "SELL": "red", "HOLD": "yellow"}.get(
                                result.verdict, "white"
                            )
                            console.print(
                                f"\n  [bold]{result.symbol}[/bold] · "
                                f"[{v_style}]{result.verdict}[/{v_style}] "
                                f"({result.confidence}%) · ₹{result.ltp:,.2f}"
                            )
                            for reason in result.reasons:
                                console.print(f"    • {reason}")
                            if result.entry:
                                console.print(
                                    f"\n  Entry: ₹{result.entry:,.2f}  "
                                    f"SL: ₹{result.sl:,.2f}  "
                                    f"Target: ₹{result.target:,.2f}"
                                    if result.sl and result.target
                                    else f"\n  Entry: ₹{result.entry:,.2f}"
                                )
                            console.print(f"  [dim]⏱ {result.elapsed_ms}ms[/dim]\n")
                    else:
                        console.print(f"\n  [dim]Quick-scanning {len(symbols)} symbols...[/dim]")
                        table = Table(show_header=True, header_style="bold cyan", box=None)
                        table.add_column("Symbol", style="bold", width=10)
                        table.add_column("Price", justify="right", width=10)
                        table.add_column("Verdict", width=8)
                        table.add_column("Conf", justify="right", width=6)
                        table.add_column("Top Reason", width=50)
                        table.add_column("⏱", justify="right", width=6)

                        for sym in symbols:
                            result = scanner.scan(sym)
                            v_style = {"BUY": "green", "SELL": "red", "HOLD": "yellow"}.get(
                                result.verdict, "white"
                            )
                            table.add_row(
                                result.symbol,
                                f"₹{result.ltp:,.0f}" if result.ltp else "-",
                                f"[{v_style}]{result.verdict}[/{v_style}]",
                                f"{result.confidence}%",
                                result.reasons[0] if result.reasons else "-",
                                f"{result.elapsed_ms}ms",
                            )
                        console.print(table)
                        console.print()

            elif command == "ai":
                message = " ".join(args).strip()
                if not message:
                    console.print("[dim]Usage: ai <your message>[/dim]")
                else:
                    agent = get_agent()
                    agent.chat(message)

            elif command == "harness":
                query = " ".join(args).strip()
                if not query:
                    console.print("[dim]Usage: harness <your question>[/dim]")
                else:
                    from agent.harness import run as harness_run

                    harness_run(query)

            elif command == "mtf":
                if not args:
                    console.print("[red]Usage: mtf <SYMBOL>[/red]")
                else:
                    from analysis.multi_timeframe import multi_timeframe_analysis

                    result = multi_timeframe_analysis(args[0].upper())
                    result.print_analysis()

            elif command == "strategy":
                from app.commands.strategy import run as strategy_run

                strategy_run(args)

            elif command == "persona":
                from app.commands.persona import run as persona_run
                from agent.tools import build_registry
                from agent.core import get_provider

                _persona_registry = build_registry()
                _persona_provider = get_provider(registry=_persona_registry)
                persona_run(
                    args,
                    registry=_persona_registry,
                    llm_provider=_persona_provider,
                )

            elif command == "debate":
                from app.commands.persona import run_debate_command
                from agent.tools import build_registry
                from agent.core import get_provider

                _debate_registry = build_registry()
                _debate_provider = get_provider(registry=_debate_registry)
                run_debate_command(
                    args,
                    registry=_debate_registry,
                    llm_provider=_debate_provider,
                )

            elif command == "sentiment":
                if not args:
                    console.print("[red]Usage: sentiment SYMBOL[/red]")
                else:
                    from market.sentiment import get_sentiment

                    sym = args[0].upper()
                    with console.status(f"[dim]Gathering sentiment for {sym}...[/dim]"):
                        sig = get_sentiment(sym)
                    icon = {"BULLISH": "▲", "BEARISH": "▼", "NEUTRAL": "◆"}[sig.overall_signal]
                    console.print(
                        f"\n{icon} [bold]{sig.overall_signal}[/bold]  "
                        f"confidence {sig.confidence}%  |  score {sig.score:+.2f}"
                    )
                    console.print(f"  Key driver: {sig.key_driver}")
                    for component, verdict in sig.breakdown.items():
                        c_icon = {"BULLISH": "▲", "BEARISH": "▼", "NEUTRAL": "◆"}[verdict]
                        console.print(f"  {c_icon} {component:<12} {verdict}")
                    if sig.sources:
                        console.print("\n  [dim]" + "\n  ".join(sig.sources) + "[/dim]")

            elif command == "fundamentals":
                if not args:
                    console.print("[red]Usage: fundamentals SYMBOL[/red]")
                else:
                    from analysis.fundamental import score_fundamentals

                    sym = args[0].upper()
                    with console.status(f"[dim]Scoring fundamentals for {sym}...[/dim]"):
                        fs = score_fundamentals(sym)
                    console.print(fs.as_text())

            elif command == "ensemble":
                if not args:
                    console.print("[red]Usage: ensemble SYMBOL[/red]")
                else:
                    from market.history import get_ohlcv
                    from analysis.ml_analyst import run_ml_analysis

                    sym = args[0].upper()
                    with console.status(f"[dim]Computing ensemble signals for {sym}...[/dim]"):
                        df = get_ohlcv(sym, days=250)
                        if df is not None and not df.empty:
                            res = run_ml_analysis(sym, df)
                            console.print(res.as_text())
                        else:
                            console.print(f"[red]Could not load history for {sym}.[/red]")

            # ── Memory & Learning ─────────────────────────────
            elif command == "memory":
                _handle_memory_command(args)

            elif command == "drift":
                from engine.drift import print_drift_report

                print_drift_report()

            elif command == "audit":
                if not args:
                    console.print("[red]Usage: audit <trade_id>[/red]")
                else:
                    from engine.audit import print_audit

                    print_audit(args[0])

            elif command == "profile":
                from engine.profile import print_profile

                print_profile()

            elif command == "search":
                query = " ".join(args).strip()
                if not query:
                    console.print("[dim]Usage: search <query>[/dim]")
                else:
                    from engine.search import analysis_search, print_search_results

                    analysis_search.index_from_memory()
                    results = analysis_search.search(query)
                    print_search_results(results, query)

            else:
                console.print(
                    f"[red]Unknown command:[/red] [bold]{command}[/bold]  "
                    f"(type [bold]help[/bold] for available commands)"
                )

        except KeyboardInterrupt:
            console.print("\n[dim]Command interrupted.[/dim]")
        except Exception as exc:
            console.print(f"[red]Error:[/red] {exc}")
