# 2-of-3 Multisig

ローカル Kaspa Devnet の 10 KAS の UTXO を、Alice・Bob・Carol のうち異なる二人の Schnorr 署名で支出します。資金元には既存の Wallet を使います。三者の鍵はそれぞれ独立して生成され、同じアプリ内の一時セッションに置かれます。単一ブラウザで署名者を切り替える学習用シミュレーションです。

## 仕様と方式

Kaspa Script の `OpCheckMultiSig` は、鍵リストを順方向に走査し、一つの鍵位置を使って次の署名へ進みます。署名の並びは鍵の登録順に対応させ、登録する鍵自体も重複させない必要があります。

このサンプルでは **Silverscript の個別 `checkSig`** を選び、二人の枠と署名を明示しました。P2SH の redeem script は三つの x-only 公開鍵が相互に異なることと、枠番号が `0 ≤ first < second ≤ 2` を満たすことを検証します。その後、各枠に対応する公開鍵と Schnorr 署名を検証します。同じ人物を二つの枠に指定すると要件を満たせません。 [Kaspa v2.1.0 Opcode 実装](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/opcodes/mod.rs) · [マルチ署名 VM 実装](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/crypto/txscript/src/lib.rs) · [Silverscript v1.0.0](https://github.com/kaspanet/silverscript/blob/v1.0.0/docs/TUTORIAL.md)

WASM SDK の `createInputSignature` に SIGHASH ALL を指定します。署名対象には支出入力・参照する UTXO 情報と出力を含む取引の内容が入り、送金先や金額の変更を検出します。アプリは提案 ID と入力を照合し、枠番号ごとに部分署名を保持します。再提案で署名は空になり、古い提案 ID は拒否されます。

クリック順に関係なく、送信時は枠番号の順に二つを並べます。公式 Python SDK がコンパイルした ABI に従って呼び出しスクリプトを作り、WASM SDK で P2SH の redeem script を追加します。署名作成後、確定させるのはノードの検証と REST／wRPC での承認です。 [WASM 署名 API](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/wallet/core/src/wasm/signer.rs) · [Sighash 実装](https://github.com/kaspanet/rusty-kaspa/blob/v2.1.0/consensus/core/src/hashing/sighash.rs)

## Ethereum との比較

| 観点 | Ethereum の Safe 型 Multisig | Kaspa の本サンプル |
|---|---|---|
| モデル | コントラクトアカウントに資産や所有者、しきい値を保持 | UTXO ごとに P2SH へ資産をロックし、redeem script に鍵としきい値を記述 |
| 言語 | Solidity を EVM で実行 | Silverscript を Kaspa Script にコンパイル |
| 署名対象 | Safe アカウントの操作内容、nonce、ドメイン等を署名 | 参照入力・UTXO・出力を含む Kaspa トランザクションの SIGHASH ALL |
| 署名管理 | 所有者が署名し、集約した署名を契約へ渡す | 学習アプリ内の三つの鍵で部分署名し、枠番号順に P2SH 支出へ渡す |
| 資金と制約 | 同じアカウントが継続して資金を持ち、実装により所有者やしきい値を更新できる | 一つの UTXO を消費。設定変更は別の Script への移動を必要とし、このサンプルは全額送金と一時鍵に限定 |

[Safe の所有者・しきい値・署名](https://docs.safe.global/advanced/smart-account-concepts) · [Ethereum Accounts](https://ethereum.org/en/developers/docs/accounts/)

[画面操作ガイド](USAGE.md) · [検証記録](../../../docs/phase-5-multisig-verification.md)
