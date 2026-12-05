"""
market/options.py
─────────────────
Options chain and expiry utilities — NSE public scraper powered.
"""

from __future__ import annotations

from typing import Optional
import pandas as pd

from market.models import OptionsContract
from market.nse_scraper import nse_get_options_chain
from market.source_tracker import record_source


def get_options_chain(
    underlying: str,
    expiry: Optional[str] = None,
) -> list[OptionsContract]:
    """
    Full options chain for an underlying index or stock via NSE scraper.

    Args:
        underlying: e.g. "NIFTY", "BANKNIFTY", "RELIANCE"
        expiry:     "YYYY-MM-DD" — nearest expiry if None

    Returns:
        List of OptionsContract sorted by strike then type (CE/PE).
    """
    chain = nse_get_options_chain(underlying, expiry)
    record_source("options", "nse_scraper" if chain else "none")
    return chain or []


def get_expiries(underlying: str) -> list[str]:
    """All available expiry dates for an underlying (sorted ascending)."""
    chain = get_options_chain(underlying)
    dates = sorted({c.expiry for c in chain})
    return dates


def chain_to_dataframe(contracts: list[OptionsContract]) -> pd.DataFrame:
    """
    Convert options chain list to a pivot-style DataFrame:
        Strike | CE LTP | CE OI | CE IV | PE LTP | PE OI | PE IV
    """
    if not contracts:
        return pd.DataFrame()

    rows: dict[float, dict] = {}
    for c in contracts:
        strike = c.strike
        if strike not in rows:
            rows[strike] = {"strike": strike}
        prefix = c.option_type  # "CE" or "PE"
        rows[strike][f"{prefix}_ltp"] = c.last_price
        rows[strike][f"{prefix}_oi"] = c.oi
        rows[strike][f"{prefix}_oi_chg"] = c.oi_change
        rows[strike][f"{prefix}_volume"] = c.volume
        rows[strike][f"{prefix}_iv"] = c.iv or 0.0
        rows[strike][f"{prefix}_symbol"] = c.symbol

    df = pd.DataFrame(list(rows.values()))
    df = df.sort_values("strike").reset_index(drop=True)
    return df


def get_atm_strike(spot: float, underlying: str = "NIFTY") -> float:
    """Find the ATM strike for a given spot price and underlying."""
    step_map = {
        "NIFTY": 50.0,
        "BANKNIFTY": 100.0,
        "FINNIFTY": 50.0,
        "MIDCPNIFTY": 25.0,
    }
    step = step_map.get(underlying.upper(), 50.0)
    return round(spot / step) * step


def calculate_pcr(contracts: list[OptionsContract]) -> dict[str, float]:
    """Calculate Put-Call Ratio by Volume and Open Interest."""
    if not contracts:
        return {"pcr_oi": 1.0, "pcr_volume": 1.0}

    total_ce_oi = sum(c.oi for c in contracts if c.option_type == "CE")
    total_pe_oi = sum(c.oi for c in contracts if c.option_type == "PE")
    total_ce_vol = sum(c.volume for c in contracts if c.option_type == "CE")
    total_pe_vol = sum(c.volume for c in contracts if c.option_type == "PE")

    pcr_oi = total_pe_oi / total_ce_oi if total_ce_oi > 0 else 1.0
    pcr_vol = total_pe_vol / total_ce_vol if total_ce_vol > 0 else 1.0

    return {
        "pcr_oi": round(pcr_oi, 3),
        "pcr_volume": round(pcr_vol, 3),
        "total_ce_oi": total_ce_oi,
        "total_pe_oi": total_pe_oi,
        "total_ce_volume": total_ce_vol,
        "total_pe_volume": total_pe_volume if "total_pe_volume" in locals() else total_pe_vol,
    }


def max_pain(contracts: list[OptionsContract]) -> float:
    """Calculate Max Pain strike from options chain."""
    if not contracts:
        return 0.0

    strikes = sorted(set(c.strike for c in contracts))
    min_loss = float("inf")
    best_strike = strikes[0]

    for expiry_price in strikes:
        total_loss = 0.0
        for c in contracts:
            if c.option_type == "CE" and expiry_price > c.strike:
                total_loss += (expiry_price - c.strike) * c.oi
            elif c.option_type == "PE" and expiry_price < c.strike:
                total_loss += (c.strike - expiry_price) * c.oi
        if total_loss < min_loss:
            min_loss = total_loss
            best_strike = expiry_price

    return best_strike


def get_pcr(underlying: str, expiry: Optional[str] = None) -> float:
    """Get Put-Call Ratio (by OI) for an underlying."""
    chain = get_options_chain(underlying, expiry)
    if not chain:
        return 0.0
    return float(calculate_pcr(chain).get("pcr_oi", 0.0))


def get_max_pain(underlying: str, expiry: Optional[str] = None) -> float:
    """Get Max Pain strike for an underlying."""
    chain = get_options_chain(underlying, expiry)
    if not chain:
        return 0.0
    return float(max_pain(chain))
