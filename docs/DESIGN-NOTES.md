# UPI Down Design Notes

## Direction & Craft Principles
- Grounded in `refero-design` craft standards (`craft-details.md` and `anti-ai-slop.md`) and UPI Down's existing high-contrast technical status-board identity (dark `#0f110e` + light theme, sharp 3-4px radii, monospace tabular numbers, semantic status colors with icons).
- Note: Refero MCP and Mobbin MCP connectors were unavailable without paid subscriptions, so decisions were grounded in the bundled craft rules and real status-board / Indian UPI payment UX constraints.

## Decision Ledger
| Decision | Principle / Constraint | Why |
| --- | --- | --- |
| Always show IST last-updated time + 15m report total in Hero | 2-second status comprehension | Users arriving after a failed payment immediately see data freshness and report volume without scrolling. |
| Pair every status count in Hero with its icon | Never rely on color alone (WCAG + color-blind safety) | Down, Slow, Working, and No Info are distinguishable by shape and label as well as color. |
| Skeleton placeholders when snapshot is null | Prevent layout shift (CLS) | Avoids header/hero jumps on slow mobile networks before cached or live status arrives. |
| Quick-pick popular bank chips + Pinned banks + live status in BankPick | Minimize taps to report (Indian UPI mobile UX) | Cuts reporting from typing + scrolling to 2 taps while showing live bank status right in the picker. |
| Disable search autoFocus on mobile/native | `craft-details.md` touch ergonomics | Stops the mobile keyboard from covering the quick-pick bank buttons when opening the report sheet. |
| Plain-language summary above 24h bar chart | Non-technical clarity | Translates raw hourly bars into one plain sentence (e.g., "Reports peaked at 7 PM IST (14 reports), mostly payment failures") strictly from real reports. |
| 44px minimum touch targets + `touch-action: manipulation` + `:focus-visible` | Mobile accessibility & keyboard polish | Eliminates 300ms tap delay, ensures comfortable thumb targets, and keeps keyboard navigation crisp. |
| Hide external donation links in native Android build | Google Play Payments Policy (Sec. 3.2 & 4) | Prevents Play Store rejection while keeping optional Razorpay/PayPal support calm and clear on the web. |
