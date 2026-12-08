# 学習ガイドレビュー

44画面のガイドに仕様、画面、操作表と関連 Phase の証跡へのリンクがあります。教材としての課題は、ページ固有の因果関係を説明する深さに差があることです。

| 範囲 | 現状 | 改善の基準 |
|---|---|---|
| 目的・実例・前提 | 具体例はあるが、ブロックチェーンを使う理由が抽象的なページもある | 各役のシナリオと、DB で管理する情報とチェーンに拘束する情報を説明 |
| 画面・入力・操作 | 初期画面と操作表を掲載。資金を使う途中の状態は公開証跡で補足 | 各段階の入力と出力、無効ボタンの理由、次の操作を結ぶ |
| 構成・ディレクトリ・API | 共通図とソースリンクはある。具体的な JSON と応答の深さはばらつく | 各カテゴリ1本から、HTML の selector → event handler → HTTP → handler の引数と結果を追う |
| Transaction・UTXO・Script | Transfer と Counter は実測値を追える。高度な例は共通説明が多い | 各 DApp の取引を1件使い、消費入力と後継・終了出力、制約のソース箇所を説明 |
| 安全性・異常系・性能 | 個別 Phase に記録。本文からはアプリ・SDK・VM・ノードを見分けにくい場合がある | 実証された拒否を1件示して判定層を明記し、実測のない Mass 等は未測定とする |
| 実践課題・理解度 | 初級から上級まで形式はあるが、別サンプルで同じ課題を繰り返す | このサンプル固有の状態不変条件をコードと証跡の両方で説明する課題にする |

推奨順序は **基礎知識 → 開発環境 → Wallet → UTXO → Transfer → Transaction → Script → Silverscript → Covenant → Counter → 基本 DApp → 高度な DApp → Security → Advanced Cryptography** です。カテゴリ分類は検索用、学習順序は前提の依存用にします。難易度、前後章、到達目標はステージの入口に絞ります。

- Transfer は[画面](../../examples/01-basics/transfer/index.html) → [フォーム処理](../../examples/01-basics/basics.js#L735) → [preview](../../examples/01-basics/wallet/devnet.mjs#L268) → [承認照会](../../examples/scaffold/lib/client.mjs#L20) を、[実測取引](../phase-1-verification.md)の支払い・釣銭・Fee の3値と結び付ける教材にできます。
- Counter では [add の条件](../../examples/01-basics/counter/counter.sil) と[実装](../../examples/01-basics/counter/counter.mjs)から出力が変化する理由を説明します。Scaffold Counter は費用と終了条件が異なります。
- 応用例では [AMM handler](../../examples/04-defi/amm/scripts/amm.mjs) を使い、Quote の計算と Swap で現行入力を再確認する箇所を結びます。

[学習ロードマップ](../learning-guide/learning-roadmap.md) · [ソースレビュー](source-code-review.md)
