"""
market/quotes.py
────────────────
Live market quotes via Yahoo Finance (yfinance) and NSE scrapers.
"""

from __future__ import annotations

from market.models import Quote


def _yf_fallback_quotes(instruments: list[str]) -> dict[str, Quote]:
    """Fetch quotes from yfinance."""
    try:
        from market.yfinance_provider import yf_get_quotes, yf_available

        if yf_available():
            return yf_get_quotes(instruments)
    except Exception:
        pass
    return {}


def get_quote(instruments: list[str]) -> dict[str, Quote]:
    """
    Live quotes for one or more instruments.

    Args:
        instruments: List of "EXCHANGE:SYMBOL" strings.
                     e.g. ["NSE:RELIANCE", "NSE:NIFTY 50", "NFO:NIFTY24APR22900CE"]

    Returns:
        Dict keyed by instrument string -> Quote dataclass.
    """
    return _yf_fallback_quotes(instruments)


def get_ltp(instrument: str) -> float:
    """Last traded price for a single instrument."""
    quotes = _yf_fallback_quotes([instrument])
    if instrument in quotes:
        return quotes[instrument].last_price
    return 0.0


def get_ltp_many(instruments: list[str]) -> dict[str, float]:
    """Last traded prices for multiple instruments in one call."""
    quotes = get_quote(instruments)
    return {k: v.last_price for k, v in quotes.items()}


def get_quote_for_symbol(symbol: str, exchange: str = "NSE") -> Quote | None:
    """Convenience helper: get Quote for a single bare symbol."""
    sym = symbol.upper()
    if sym in ("NIFTY", "NIFTY 50", "NIFTY50"):
        inst = "NSE:NIFTY50-INDEX"
    elif sym in ("BANKNIFTY", "NIFTY BANK"):
        inst = "NSE:NIFTYBANK-INDEX"
    elif sym in ("SENSEX",):
        inst = "BSE:SENSEX-INDEX"
    elif sym in ("VIX", "INDIA VIX", "INDIAVIX"):
        inst = "NSE:INDIAVIX-INDEX"
    else:
        inst = f"{exchange}:{sym}-EQ"

    quotes = get_quote([inst])
    return quotes.get(inst)
