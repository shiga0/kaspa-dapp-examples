# Kaspa DApp Examples 学習ガイド

Rails などで Web バックエンドを書いてきた開発者向けの日本語ガイドです。実画面を操作し、ブラウザ・HTTP・SDK・ノードのどこで何を判断しているかを説明できるようになることを目標にします。

個別ガイドの「仕様」では、入力条件、実行できる状態、操作後の結果、主な拒否・エラーを比較できます。画面の項目ごとの説明は「入力欄とボタンの意味」にあります。

## Stage 1｜最初に読む

1. [開発環境と独立した実験領域](environment.md)
2. [全体アーキテクチャと C4 図](architecture.md)
3. [Kaspa 共通基礎](foundations.md)
4. [検証と性能の読み方](verification.md)

契約コードを読む前に [Silverscript の概要と基本構文](silverscript.md)へ進めます。ノードやコンパイラの実装を読みたいときは [Rust 入門](rust-basics.md)を参照してください。

[学習ロードマップ](learning-roadmap.md) · [用語集](glossary.md) · [画面の棚卸しと撮影範囲](screenshots.md)

## Stage 2｜Basics

- [Node Connection](node-connection.md) · Phase 0
- [Wallet](wallet.md) · Phase 1
- [Balance](balance.md) · Phase 1
- [UTXO Management](utxo-management.md) · Phase 1
- [Transfer](transfer.md) · Phase 1
- [Faucet](faucet.md) · Phase 1
- [Counter](counter.md) · Phase 2

## Stage 3｜Payments

- [Payment](payment.md) · Phase 20
- [Tipping](tipping.md) · Phase 20
- [Micropayment](micropayment.md) · Phase 20
- [Subscription](subscription.md) · Phase 21
- [Escrow](escrow.md) · Phase 7
- [Crowdfunding](crowdfunding.md) · Phase 8

## Stage 4｜Assets

- [Native Token](token.md) · Phase 9
- [Native NFT](nft.md) · Phase 10
- [Native Ticket](ticket.md) · Phase 11
- [NFT Marketplace](marketplace.md) · Phase 12
- [Asset Composability](asset-composability.md) · Phase 19

## Stage 5｜DeFi

- [Atomic Swap](atomic-swap.md) · Phase 13
- [Orderbook](orderbook.md) · Phase 14
- [Native AMM](amm.md) · Phase 15
- [Advanced Native AMM](advanced-amm.md) · Phase 23
- [Native Oracle](oracle.md) · Phase 24
- [Stablecoin Oracle](stablecoin-oracle.md) · Phase 26
- [Native Lending](lending.md) · Phase 25
- [Native Stablecoin](stablecoin.md) · Phase 26

## Stage 6｜Governance

- [Simple Voting](voting.md) · Phase 3
- [Native DAO](dao.md) · Phase 16
- [DAO Treasury](treasury.md) · Phase 27

## Stage 7｜Security

- [Timelock](timelock.md) · Phase 4
- [Multisig](multisig.md) · Phase 5
- [Vault](vault.md) · Phase 6
- [Social Recovery](recovery.md) · Phase 28
- [Post-Quantum Lab](post-quantum-vault.md) · Phase 17

## Stage 8｜Privacy

- [Commit-Reveal](commit-reveal.md) · Phase 29
- [Secret Voting](secret-voting.md) · Phase 29

## Stage 9｜Games

- [Dice](dice.md) · Phase 30
- [Lottery](lottery.md) · Phase 30
- [Tic-Tac-Toe](tic-tac-toe.md) · Phase 30
- [Prediction Market](prediction-market.md) · Phase 30

## Stage 10｜Advanced Cryptography

- [Cryptography Lab](cryptography.md) · Phase 31
- [Hash Authorization](hash-authorization.md) · Phase 31

## Stage 11｜Developer Tools

- [Scaffold Kaspa](scaffold.md) · Phase 32
- [Speedrun Kaspa](speedrun.md) · Phase 33

## 画面と機能の数え方

リリース報告の「従来の42項目」は機能分類です。現在はホームを含め45 HTML ルートで、独自 HTML テンプレートは42個です。トップに直接リンクがあるのはホームを含め44ルートです。Stablecoin Oracle は Stablecoin から移動します。Asset Composability、Advanced AMM、Stablecoin Oracle はテンプレートを共有し、表示と動作を URL ごとに切り替えます。

Voting Level 2・Proposal は DAO 画面、Advanced Orderbook は Orderbook に含まれます。Lamport と SHA-256 は Cryptography Lab、ML-DSA と SLH-DSA は Post-Quantum Lab、Merkle は Hash Authorization です。ZK Voting、ZK Authentication、Native ZK の研究は実ノードで確認した独立画面に数えません。[ZK 研究ガイド](../../examples/07-privacy/zk-lab/USAGE.md) · [従来の機能別ステータス](../release/verification-summary.md) · [共通の未達事項](../release/known-limitations.md)

Phase 18 の設計整理は画面の追加を伴わないため、[アーキテクチャレビュー](../phase-18-architecture-review.md)と[共通検証](verification.md)から読みます。

## Stage 12｜復習

[学習ロードマップ](learning-roadmap.md)で理解度を確認し、分からない概念は[用語集](glossary.md)から戻ります。
