# Incastro payment rules

Asset: native ETH. Network: configurable EVM; production default Robinhood Chain 4663. There is no ERC-20 approval or token fee. The contract is intentionally independent of the chosen INCASTRO ticker.

1. Customer records a brief with customer/payee wallets, future deadline, sequential stages, exact positive ETH amounts and criteria. The content fingerprint binds these fields on-chain. Plaintext code and criteria stay local.
2. Customer signs fund and deposits the exact total. No funding record is created from a hash alone: network, exact bytecode, parties, brief, deadline, milestone count and amounts are checked against confirmed chain state.
3. Payee finishes a coding task. Tests must pass, review must finish, and a commit must exist before the local board prepares a delivery receipt. Check each criterion. The receipt fingerprint is submitted on-chain by the payee.
4. Customer independently inspects the work. Accept releases that stage to the payee's claimable balance; reject resets the current delivery. Accepted stages cannot be undone by the operator.
5. Payee withdraws released funds to their chosen address. Failed transfers revert without consuming the balance. A refund is also a claimable balance withdrawn by the customer.
6. Both parties can request cancellation; after both agree, the remaining budget is credited to the customer. A new delivery or acceptance clears prior cancellation votes.
7. After the overall deadline, the customer can refund the remaining budget only if the current stage has no submission. Submitted work has no automatic refund or payout. A nonresponsive customer can lock submitted funds indefinitely until resolution or mutual cancellation.

No external arbitration, automatic acceptance, credit pool, lending or guarantee is included. An independent audit has not been performed. Automated tests establish behavior for tested cases only. A receipt hash proves a reference was recorded; it does not prove code correctness, authorship, test adequacy, or customer satisfaction. A private local audit table is append-only at application level; the machine owner can still modify database files outside the application.

## Counterparties

Use Export agreement to produce `incastro-work-1` JSON. This includes the brief and prepared delivery references. Import on the other party's machine. Imported evidence is explicitly counterparty-supplied. Customers check their own criteria and inspect referenced commits/PRs before accepting. The on-chain fingerprint must match the prepared receipt. Do not share full state directories or credentials to transfer an agreement.

## Recovery

Keep a local backup of agreement JSON, source/PR, receipt data, contract address, chain ID and transaction hashes. Funds are in the contract, not the SQLite file. A wallet may call verified contract methods through trusted tools even if the local dashboard is lost. Do not deploy a new contract to recover an existing contract's funds; it is a different address with different state.
