# Stellar Change Alerts

Get a Telegram message when a Stellar smart contract's code changes.

**Live channel:** https://t.me/stellar_change_alerts

## The problem

Some Soroban contracts can replace their own code. Someone who trusted a contract last week may be using different code today, and has to go looking to find out.

## What it does

For each contract in `watchlist.json`, the watcher:

1. reads the current code from the network (read-only, no keys needed),
2. compares it with what it saw last time,
3. if it changed, lists the functions added and removed and posts an alert to Telegram.

It also alerts when **who is in control** changes, even if the code does not:

- an admin, operator or owner address stored by the contract is replaced, added or removed,
- a signer, signer weight or the medium signature threshold changes on an admin account.

It also reads an upgrade notice (`UpgradeDeadline` and `FutureWASM` in contract storage, a pattern used by Aquarius) so it can announce an upgrade before it is applied.

```
Stellar RPC --> watch.mjs --> compare with saved state --> Telegram channel
                   ^
          GitHub Actions (started by a timer or by hand)
```

An alert looks like this:

```
Demo single key (testnet)
CODE CHANGED
  removed: is_paused
  removed: set_paused

Risk notes are guesses from function names, not proof.
https://stellar.expert/explorer/testnet/contract/CCAXM7J7FNUBM7S3JJQ47QYNQE2GOOQHIHLC3FIO637NIB7JHQGV4VAT
```

## Run it

You need Node.js 24 or newer.

```
git clone https://github.com/Investordaniel-lgtm/stellar-scorecard
cd stellar-scorecard
npm ci
npm test
node watch.mjs
```

The first run records each contract in `state.json` and prints `first look`. Later runs print `no change` or the changes.

### Telegram alerts (optional)

Create a bot with @BotFather, add it as an administrator of your channel, and create a file named `.env`:

```
TELEGRAM_BOT_TOKEN=your-bot-token
TELEGRAM_CHAT_ID=@your_channel_name
```

```
node --env-file=.env watch.mjs --test
node --env-file=.env watch.mjs
```

### Run it on GitHub Actions

`.github/workflows/watch.yml` runs the watcher on GitHub. It has a 15 minute schedule, but GitHub did not start any scheduled run for this repository while we tested, so the live channel is driven by a free timer ([cron-job.org](https://cron-job.org)) that starts the workflow every 15 minutes through the GitHub API. To copy that, give the timer a fine-grained token limited to your repository with Actions read and write, and send a `POST` to `https://api.github.com/repos/OWNER/REPO/actions/workflows/watch.yml/dispatches` with the body `{"ref":"main"}`. In your copy, enable Actions and add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` as repository secrets. What was last seen is saved in `ci-state.json`.

## See it catch a real change

This uses your own testnet contract. You need the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) and Rust with the `wasm32v1-none` target.

```
stellar keys generate me --network testnet --fund
stellar contract build
stellar contract deploy --wasm target/wasm32v1-none/release/upgradeable.wasm --source me --network testnet -- --admin me
```

Add the contract ID that is printed to `watchlist.json` (with `"network": "testnet"`) and run `node watch.mjs`. Then upload version 2 and upgrade, using the hash printed by the first command:

```
stellar contract upload --wasm target/wasm32v1-none/release/upgradeable_v2.wasm --source me --network testnet
stellar contract invoke --id YOUR_CONTRACT_ID --source me --network testnet -- upgrade --new_wasm_hash HASH_FROM_UPLOAD
node watch.mjs
```

It should report `set_paused` and `is_paused` as added.

To see a control change, add a second signer to your admin account and run the watcher again:

```
stellar keys generate backup --network testnet
stellar keys address backup
stellar tx new set-options --source me --network testnet --signer ADDRESS_FROM_ABOVE --signer-weight 1
node watch.mjs
```

## Evidence on testnet

Demo contract `CCAXM7J7FNUBM7S3JJQ47QYNQE2GOOQHIHLC3FIO637NIB7JHQGV4VAT`:

- [Upload of version 2](https://stellar.expert/explorer/testnet/tx/b76b3a43a3c5bb1aa790a7b19947eabbd2e8741664cc30da9e0de6f16ed242b7)
- [Upgrade to version 2](https://stellar.expert/explorer/testnet/tx/50ea249885bedc4c43fe81ced16f400b0445d30983bf329a7087a9fb028dd907)
- [Switch back to version 1](https://stellar.expert/explorer/testnet/tx/b20ea3a58625a01aabf2b46d2c4a5a502c93127d39ac450b56823e03007d4356)
- [Second signer added to the admin account](https://stellar.expert/explorer/testnet/tx/a5034356392b6ca4f97f4888736c41aeaca4c68880034ae379d66cdfb42eb05f) (the code did not change, and the channel was alerted)

Other demo contracts are listed in `DEPLOYMENTS.md`.

## What is real and what is not

| Part | Status |
|---|---|
| Reading code from mainnet and testnet | Real |
| Detecting a code change | Tested with a real testnet upgrade |
| Telegram alert from a GitHub Actions run | Tested, started by hand |
| Upgrade announcement and cancellation | Tested with sample data only; no real pending upgrade seen yet |
| Reading admins of mainnet contracts | Real |
| Alert when a signer is added to an admin account | Tested with a real testnet change |
| Alerts for a replaced admin or changed threshold | Tested with sample data only |
| Demo contracts | Test contracts written for this project |

## Limits

- Only contracts in `watchlist.json` are watched. Users cannot yet add their own through Telegram.
- A change is seen at the next run, not instantly.
- Admins are found by name in the contract's instance storage. Roles kept elsewhere are missed, and some contracts (such as the Soroswap router) store no admin there.
- A contract that does not announce upgrades is reported only after its code has changed.
- Risk notes come from function names. They are not a security audit.
- Other setting changes, such as fees or limits, are not reported.

## Next

Let users subscribe to the contracts they care about and support other projects' upgrade notices.

## Author

Built solo during Stellar Hacks: Full Orbit. The commit authors `MaranathaD12` and `Investordaniel-lgtm` are both my accounts.
