# Faisal Jutt AI Scanner V2

Mobile-first trading analysis app source archive.

## Source archive
Download `Faisal_Jutt_AI_Scanner_V2_DTC_Trend_Indicator.zip` from the repository and extract it to work with the full application source.

## DTC 1.3.6 Trend Scanner
The SMC & AI Scanner page includes a separate DTC-style module at the very bottom:
- 11 EMA ribbon periods: 3, 5, 8, 10, 12, 15, 18, 21, 24, 27 and 30
- Green bullish and red bearish ribbon
- BUY/SELL markers based on closed candles
- Entry, Stop Loss and TP1–TP5 planning levels
- DTC Info panel for position, sensitivity, state, volatility, activity and New York session

This is a rule-based visual recreation based on supplied screenshots, not the original proprietary DTC source. Signals are estimates, not guarantees. If the live provider is not configured, the app may use simulated candles.

## Validation
GitHub Actions runs the source archive's production build, TypeScript check and test suite when the ZIP is added or updated.
