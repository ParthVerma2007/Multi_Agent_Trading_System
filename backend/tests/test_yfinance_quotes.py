"""Unit tests for yfinance symbol mapping and sparse quote/OHLCV fallbacks."""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import pandas as pd


class TestYfinanceSymbolMapping:
    def test_index_aliases_map_to_yahoo_tickers(self):
        from market.yfinance_provider import _to_yf_symbol

        assert _to_yf_symbol("NIFTY50-INDEX") == "^NSEI"
        assert _to_yf_symbol("NIFTYBANK-INDEX") == "^NSEBANK"
        assert _to_yf_symbol("INDIAVIX-INDEX") == "^INDIAVIX"
        assert _to_yf_symbol("FINNIFTY") == "^CNXFIN"
        assert _to_yf_symbol("SENSEX-INDEX", exchange="BSE") == "^BSESN"
        assert _to_yf_symbol("NSE:RELIANCE-EQ") == "RELIANCE.NS"
        assert _to_yf_symbol("^NSEI") == "^NSEI"
        assert _to_yf_symbol("TCS.NS") == "TCS.NS"


class TestYfinanceQuoteFallback:
    def test_backfills_sparse_fast_info_from_5d_history(self):
        from market.yfinance_provider import yf_get_quote

        hist = pd.DataFrame(
            {
                "Open": [63000.0, 63285.7],
                "High": [63500.0, 64379.7],
                "Low": [62500.0, 62616.0],
                "Close": [63163.95, 64118.75],
                "Volume": [0, 1200],
            },
            index=pd.to_datetime(["2026-12-03", "2026-12-04"]),
        )
        ticker_mock = MagicMock()
        ticker_mock.fast_info = {}  # sparse / empty fast_info
        ticker_mock.history.return_value = hist

        with patch("yfinance.Ticker", return_value=ticker_mock):
            q = yf_get_quote("NIFTYBANK-INDEX")

        assert q.last_price == 64118.75
        assert q.close == 63163.95
        assert q.open == 63285.7
        assert q.high == 64379.7
        assert q.low == 62616.0
        assert q.change == 954.8
        assert q.change_pct == 1.51
