"""
market/models.py
────────────────
Core domain data models for quotes, options, and market snapshots.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Optional


@dataclass
class UserProfile:
    user_id: str
    name: str
    email: str
    broker: str = "PAPER"


@dataclass
class Funds:
    available_cash: float
    used_margin: float
    total_balance: float
    currency: str = "INR"


@dataclass
class Holding:
    symbol: str
    exchange: str
    quantity: int
    avg_price: float
    last_price: float
    pnl: float
    pnl_pct: float
    day_change: float = 0.0
    day_change_pct: float = 0.0


@dataclass
class Position:
    symbol: str
    exchange: str
    product: str
    quantity: int
    avg_price: float
    last_price: float
    pnl: float
    instrument_type: str = "EQ"
    expiry: Optional[str] = None
    strike: Optional[float] = None
    lot_size: int = 1


@dataclass
class Quote:
    symbol: str
    last_price: float
    open: float
    high: float
    low: float
    close: float
    volume: int
    oi: Optional[int] = None
    bid: Optional[float] = None
    ask: Optional[float] = None
    change: float = 0.0
    change_pct: float = 0.0


@dataclass
class OptionsContract:
    symbol: str
    underlying: str
    expiry: str
    strike: float
    option_type: str
    last_price: float
    oi: int
    oi_change: int
    volume: int
    iv: Optional[float] = None
    bid: Optional[float] = None
    ask: Optional[float] = None
    lot_size: int = 1
    exchange: str = "NFO"


@dataclass
class OrderRequest:
    symbol: str
    exchange: str
    transaction_type: str
    quantity: int
    order_type: str
    product: str
    price: Optional[float] = None
    trigger_price: Optional[float] = None
    validity: str = "DAY"
    tag: Optional[str] = None


@dataclass
class OrderResponse:
    order_id: str
    status: str
    message: str = ""
    average_price: Optional[float] = None
    filled_quantity: int = 0


@dataclass
class Order:
    order_id: str
    symbol: str
    exchange: str
    transaction_type: str
    quantity: int
    price: Optional[float]
    status: str
    order_type: str
    product: str
    placed_at: datetime
    average_price: Optional[float] = None
    tag: Optional[str] = None
