# Privacy notice for operators

Replace this template with the operator's identity, private contact, retention periods, jurisdiction and procedures before public use. Review the [Telegram developer terms](https://telegram.org/tos/bot-developers).

The service handles Telegram IDs, team aliases, invitations, access controls, explicitly saved drafts, order details, contributions, fees, receipt amounts, rates and settlement history to calculate shares and track payments. No bank password, card details, buyer identity or receipt image is needed. Use aliases with permission. The optional public exchange-rate request sends a currency pair without team data. Telegram hosts the bot, database and separate key store. Do not promise end-to-end encryption.

Team members see linked Telegram names, usernames and IDs. Order participants can review logged cash, minutes and recent corrections. Owners see the team ledger. Linked users see their own account and owner-enabled order information. Expiring invite links should only be shared privately. Backup files contain financial data. Delete unneeded copies. User-managed copies cannot be recalled remotely.

Send /delete in the bot's private chat to queue a deletion request. The operator must monitor requests and handle them promptly. Inspect with `npx tgcloud run tasks/privacy`, then pass a numeric uid to review scope. Verify the request and affected teams. The explicit confirm value ERASE- followed by the user ID removes owned ledgers and unlinks the profile elsewhere. Resolve shared claims before erasure. Check residual free-form labels, backups, messages and incident notifications separately. Never expose the operator task as a public endpoint.

The standalone local demo uses unencrypted local storage for synthetic data. Clear browser storage to remove it.
