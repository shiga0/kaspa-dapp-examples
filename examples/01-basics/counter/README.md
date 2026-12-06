# Counter

[画面操作ガイド（日本語）](USAGE.md)

[アプリを起動](../../../docs/getting-started.md)し、Wallet を生成して [Faucet](../faucet/README.md) で入金します。Counter は当該ブラウザの一時ウォレットにつき 1 つ作れます。送金用の変更可能な UTXO には手数料と釣り銭に必要な余裕を含め、1 KAS を超える金額を用意してください。

1. `/counter` でソースを読み、**Compile** を押します。初期状態の bytecode と P2SH アドレスを確認できます。
2. **Create Counter · lock 1 KAS** で初期状態 `count = 0` を持つ出力を作ります。**Refresh state and acceptance** で承認まで確認します。
3. **Test invalid +2 locally** は、`add(1)` を呼びながら出力の count を 2 増やす状態を公式 SDK で検証します。この操作は送信しません。
4. **Add 1** を押して承認を待ちます。Transaction history の入力、後続 UTXO、手数料、Covenant ID を確認します。

初期トランザクションでは v1 入力の署名と、出力 0 の genesis binding を作成します。数値を更新すると、P2SH アドレスも変わり、Covenant ID は同じままです。更新は公開されたルールに従う限り第三者も行えるため、他の取引によって入力が消費された場合はサンプルからの更新を拒否します。手数料は次の Counter 出力の額から差し引き、初期トランザクションでは釣り銭に反映します。

履歴とブラウザ用ウォレットはアプリのメモリ内にあり、アプリを再起動するとブラウザからは復元できません。TXID と UTXO は Devnet に残ります。

## SDK の役割

JavaScript の公式 WASM SDK 2.1.0 は covenant binding、genesis ID 派生、P2SH、取引作成・署名・送信に対応します。SDK 配布物には Silverscript のコンパイルと宣言のローカル実行 API がないため、公式 Python SDK の `kaspa.experimental.silverscript` をその 2 処理に使用します。Python プロセスには公開状態だけを渡し、既存の Node.js ワーカーが鍵と RPC を管理します。Python SDK 2.1.0 は ISC、ハッシュ固定の Linux ARM64／x86-64 wheel を使用し、実行時の追加 Python パッケージ依存はありません。[公式 Counter 参考例](https://github.com/kaspanet/kaspa-python-sdk/blob/v2.1.0/examples/silverscript/counter.py) · [Python SDK 配布物](https://pypi.org/project/kaspa/2.1.0/)

`kaspa-dev-lab` では成熟確認・送金・Counter の手順と実装を参照しました。同リポジトリで独立したライセンスファイルは確認できなかったため、ローカルスクリプトを同梱せず公式 SDK の API を使用しています。
