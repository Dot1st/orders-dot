<p align="center"><img src="web/mark.svg" width="92" alt="Orders.Dot"></p>

# Orders.Dot

**Earn together. Split smarter.** A Mobile-first Telegram Mini App and chat bot for shared income. Track agreed shares, payment fees, receipts and outstanding balances in USD, EUR, toman and rial. Money moves outside the app.

**نسخهٔ آزمایشی** · [راهنمای فارسی](docs/fa.md) · [Privacy](PRIVACY.md)

The English interface uses Tailwind CSS, daisyUI, Lucide icons and a self-hosted Inter variable font. Persian and Arabic numerals are accepted in amount fields.

## Split in seconds

Send `7m 4.46 6` in the private bot chat for seven million at $4.46 each, split six ways. Append `5%` or a fixed fee. In Home, enter the same three numbers or select Total price. Time uses whole minutes and Cash accepts 300K or 2M. Save only when you want to track the order. The first players get any spare cents in an equal split.

## Shared orders

Open Team → Invite friends to share a 24-hour group link. The owner approves each request and may map it to an existing alias. Use Link Telegram for a single-use invitation tied to a specific local member. A verified Telegram identity determines who is acting. A new group link replaces the current issuer's previous one.

By default, linked members can create orders. Only the creator can change the split or close an open order, subject to team permissions. Participants log their own cash and minutes in Orders. Everyone included on the order can review the contribution totals and recent updates. Equal and manual splits stay fixed. For live splits, the creator selects logged cash or minutes before saving. Cash must reach the target before delivery. The named receiver or team owner can confirm a receipt. The receiver keeps their share. Payouts offset debts per pair and currency. A payer marks a transfer as sent, then the payee confirms it. The team owner may settle directly. Pending amounts cannot be paid twice.

## Corrections and recovery

History lists transfers and order adjustments by date. A correction recalculates net positions without editing money already sent. Voiding keeps payments and removes the order's shares. Review effects before confirming. Corrections to converted orders use the original receipt rate. When several orders shared one receipt, the other orders retain their allocations.

The owner may open Team → Ledger settings → Reset finances. Check the exact team, download the verified encrypted backup, save it securely and confirm the displayed code. All financial records in the selected team are cleared. Previously saved drafts and pending chat confirmations are invalidated. Other teams and membership are preserved. Restoration creates a separate ledger without member links. The original encryption key is required.

## Local demo

Use Node.js 24 and npm. No Telegram credentials are needed.

```sh
npm ci
npm test
npm run preview
```

Open [the loopback preview](http://127.0.0.1:4187). The demo uses local browser storage in plain text and simulated identity. Use invented data. To clear it, remove that site's storage. Never host the demo on a shared machine with real records.

## Test deployment

1. Enable Serverless on your own test bot in BotFather. Link it privately with `npx tgcloud login` using the **CLI access token**. Never commit or send tokens, screenshots of tokens or the CLI state.
2. Run `npx tgcloud status`. For an existing cloud bot, inspect remote changes before pushing. Use a fresh project for these instructions.
3. Run `npm run deploy` to test, build and push. Run `npx tgcloud migrate --dry-run` and review, then `npx tgcloud migrate --safe` to create the table. Check `npx tgcloud webhook`.
4. Set the hosted URL printed by the CLI as the Main Mini App in BotFather. Set the profile image from [avatar.png](avatar.png), publish an accessible operator privacy policy and configure commands and descriptions via `npx tgcloud run tasks/profile`.
5. Test two distinct accounts and two teams. Try simultaneous confirmations, interrupted requests, stale previews and restoring an export. Confirm access isolation, runtime capabilities, quotas and storage safeguards before entering actual data. Production deployment is unverified.

## How it works

- `/calc 21 USD 4`, `/calc 150 EUR 3 5%`, `/fx 12 USD IRT 100000` work in a private bot chat. Try `/orders`, `/add o5 300K`, `/balance` and `/pay m2 USD 5` with actual IDs. Payment confirmation records an external transfer.
- `/members` lists team identifiers. `/new 21 USD m1,m2=6,m3 Demo` reserves six dollars for the second member and splits the remainder after confirmation. `/done o4` marks delivery. Confirm customer receipt separately in the Mini App.
- Team owners can use aliases or issue expiring single-use invitations. They must approve identity linkage. The owner or creator can correct or void a received order. The owner must first verify the receiver of older orders. Each participant can have distinct order permissions. Financial visibility applies to the whole team. Creators with edit rights can reopen their own draft inputs.
- Fixed and percentage fees apply in entry order. Percentages use the remaining base. A receipt nets its withdrawal fee exactly once. Choose gross when a deduction is internal to the team and net when the platform already withheld it. Never account for the same cost twice.
- Integer money units, BigInt ratios, half-up rounding and largest remainders with stable ties preserve pooled totals. Partial payments allocate in order creation order. Manual conversion means units of target currency per one source unit. USD/EUR indicative rates come from [Frankfurter](https://frankfurter.dev/) filtered to ECB. Iranian market rates currently require manual entry.
- One encrypted team document per row, optimistic version checks, authenticated XChaCha20-Poly1305 and a separate key in Telegram KV. This design targets small teams. Browser state in Telegram is transient except explicit saved drafts. SDK operations require live verification. A database export alone cannot recover a lost KV key.
- The CI suite runs the calculation engine, authorization, SQLite adapter and rollback tests using mock Telegram interfaces. Optional UI check after building with Python Playwright and Edge on Windows or Chromium on Linux via `python scripts/ui_check.py`.

## Boundaries

This repository contains the public accounting product. Personal relay sessions, account credentials and marketplace integrations are excluded. Check [Telegram Serverless](https://core.telegram.org/bots/serverless/) before deployment. Review quotas for growing teams. Restores are owner-bound, create a new team and do not re-link members. Test backup size limits before relying on them.

MIT license. The project layout originates from the Telegram CLI. See dependency licenses for third-party code.
