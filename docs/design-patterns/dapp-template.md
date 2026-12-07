# DApp template

この雛形はディレクトリとレビュー項目を定義します。例えば [DAO](../../examples/05-governance/dao/) の構成から開始できます。

```text
examples/<category>/<sample>/
  README.md             # scope, architecture, threat model, limitations
  USAGE.md              # buttons, expected UTXO changes, session and funds
  index.html            # shared stylesheet and browser API
  contracts/<name>.sil  # spend rules and invariants
  scripts/compile.py   # fixed source, constructor, public ABI arguments
  scripts/<sample>.mjs # API actions, transaction builder, signing, acceptance
  tests/policy.py       # synthetic Script controls and edge cases
  tests/live.py         # optional resumable Devnet scenario
docs/phase-<n>-<sample>-verification.md
```

README にはサンプルで学ぶこと、実装範囲、操作ガイドへの入口を置きます。USAGE は画面リンクから始め、準備、実際のボタン名、承認・状態の確認、資金の回収の順に書きます。画面の標準リンクは起動ガイドと同じポートを使い、検証用に別ポートを載せる場合はその起動コマンドと組にします。

分岐する支出経路や複数 UTXO の変化には Mermaid を使えます。コマンド、入力値、ボタン名は実行手順にも残してください。実測値や TXID は検証記録へ置き、再現できる範囲を明記します。

最小レビュー記入欄を README に置きます。

```markdown
## Scope
Local Devnet version, dependency versions, implemented behavior, deferred levels.
## Transaction
Inputs and roles → outputs and authorizing inputs. Declare ABI argument types.
## Security model
Allowed signers, amounts, destinations, covenant and state invariants, recovery.
## Verification
Unit / local Script / browser / live node / independent race evidence.
```

API は同一オリジンの Devnet ルートで、公開状態のみ返します。Builder と署名の共通機能は既存のヘルパーを利用し、ABI と契約ルールはサンプルで維持します。安全な Unit・Script・HTTP テストから始めます。ライブ検証を追加する場合は、ジャーナルに秘密を含めないこと、送信結果が不明なとき再送しないこと、承認と UTXO の照合、資金返却と未回収出力の報告を含めます。[アーキテクチャ](../architecture/README.md) · [検証基盤](../verification-framework.md)
