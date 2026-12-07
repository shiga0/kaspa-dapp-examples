# Phase 16 Native DAO 検証記録

## 実装範囲

提案ごとに単一 Governance State UTXO を持つ方式を採用しました。Level 1 は固定公開鍵ごとに1票を Silverscript で強制します。Level 2 は Founder が生成した genesis を起点に DAO ID、Proposal ID、提案内容、票数と可否を追跡します。提案への承認により資金移動は発生しません。取引情報は REST の indexer と wRPC を照合し、承認前や対応する現在の UTXO を読めない場合は投票ボタンを無効化します。

Level 3 Treasury と Level 4 Proposal Execution は未達です。10 KAS の Treasury は作成していません。別 Covenant にまたがる任意の genesis を排除し、正規可決提案の1回限りの消費、指定先への2 KAS、Treasury への8 KAS継承を同時に強制する取引は未検証です。期限上限と可決後の実行 Timelock は導入していません。[設計・比較・公式参照先](../examples/05-governance/dao/README.md)

## 再現方法

既存の kaspa-dev-lab の Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer、Miner と既存 Faucet を使いました。既存アプリとノードの再起動は行っていません。コンパイラは Python SDK 2.1.0、取引の構築・署名は WASM SDK 2.1.0 です。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8805:8787 --name kaspa-dao-verification node-connection
python3 -B examples/03-assets/shared/verification/test_session.py
```

ブラウザで `http://127.0.0.1:8805/dao` を使用します。自動検証には Python の `websockets` と、別端末で起動したローカル Chrome が必要です。

```sh
profile=$(mktemp -d /tmp/kaspa-dao-chrome.XXXXXX)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
  --remote-debugging-address=127.0.0.1 --remote-debugging-port=9235 \
  --user-data-dir="$profile" about:blank
python3 -B examples/05-governance/dao/tests/live.py 9235 /tmp/kaspa-dao-verification.json
```

Phase 11 の公開ジャーナルと読み取りの再試行を再利用します。払い出し、提案、投票、競合、返却を開始前に記録します。次の実行で同じ Chrome セッションを利用し、TXID のある段階は観測のみを再開します。TXID 不明の段階は自動再送を止めます。初回の承認確認で検証スクリプトの戻り値の形式を修正し、同じジャーナルの初回提案から再開しました。全検証後に同じセッションで再実行し、追加払い出し・提案・投票・返却を行わずに完了しました。

## 実 Devnet の結果

A は YES 3 / NO 0 で可決、B は YES 0 / NO 2 で否決しました。Alice は A と B の両方に投票できました。C では同じメンバーの相反する票と、異なるメンバーが同じ提案状態を参照する票を、それぞれ独立した Borsh wRPC 接続から送信しました。各競合で一方だけが承認され、異なるメンバーの競合では敗者が最新 UTXO から作り直して投票できました。競合で拒否された両候補が REST で未承認であることも確認しました。

| 操作 | TXID | YES / NO | 状態 | SDK mass | Fee (sompi) |
| --- | --- | --- | --- | ---: | ---: |
| A 初期状態 | `3dd42ff2e2d8045020c3eb25c6a1b101e7282cdba7f0cd65ffd4bbdf9d01f6fe` | 0 / 0 | Active | 40187 | 4388700 |
| A Alice YES | `e9a21d24c1261ff6421f40fbe5fbd6746ba23525cdb623675a2342223744885c` | 1 / 0 | Active | 30135 | 3683500 |
| A Bob YES | `f690bdc69d3c42932ef4f152d401b0141613b970b6061cacb1f3be7fe1808076` | 2 / 0 | Active | 30088 | 3678800 |
| A Carol YES | `0aae214867490123319736d518b6398d867e57388c1f825e05b8b6b9aad80086` | 3 / 0 | Approved | 30045 | 3674500 |
| B 初期状態 | `74437dd3c0702b73f36a3d0db8f4e6a1177352c7b3b7a64264aa17bd882af756` | 0 / 0 | Active | 40263 | 4396300 |
| B Alice NO | `07ee545f826ddd163bc8c48651f22eb83bda40b99a78ea2acdc3db63f64704db` | 0 / 1 | Active | 28504 | 3520400 |
| B Bob NO | `becc899a9f228702768ad15c130bd265a416ddcf0f07dca5dc0be377eb246593` | 0 / 2 | Rejected | 28445 | 3514500 |
| C 初期状態 | `7bcb9fc89486b71a11797d29051e6f97a4485140c1a676ad7b8df4317429c35f` | 0 / 0 | Active | 40389 | 4408900 |
| C 同一メンバーの競合 | `72f915de872763ad98aa72cda0f1d31b836cbc7d6e33f0f311486c6a8ac51ba5` | 0 / 1 | Active | 20864 | 2756400 |
| C 異なるメンバーの競合 | `a026399c466ae7e1e86b44f354fd135e22d8b4ccac416dcff549fb62a2c09421` | 1 / 1 | Active | 20739 | 2743900 |
| C 最新状態から再構築 | `05a5db9f1d87de4810f5679ae7adbd63f4e93d4dcaea0102dfc4b9f1e41376ea` | 2 / 1 | Active | 26326 | 3302600 |

競合で拒否された候補の TXID

- same member · `41eee2a2e287c67cc96d059edbe7c59bca2129a7bd2f7255e80c8a90801234e1`
- different members · `16d5970e7e62840e79f036cb0afe25231dd078b5a689a3665cbf3fb4c0443fb7`

各有効取引について REST の受理情報と wRPC の accepting block を確認しました。新しい状態出力の元本・Covenant ID・Script を照合し、消費済み outpoint が wRPC の UTXO 一覧から消えたことを確かめました。

## 異常系と回帰

- 実ノードは未登録鍵、破損した署名、票数水増し、ビットマップ巻き戻し、提案コミットメント差し替え、元本の減額、二重投票、可決後の投票を拒否しました。未登録鍵と破損署名のケースは、署名部分以外が同じ有効票と同一 TXID を持ちます。ノードによる各送信の応答で判定しました。
- アプリは可決後の投票と古い outpoint を HTTP 409 で拒否しました。Testnet を設定したアプリは DAO API を HTTP 403 で拒否しました。Node 15件、既存 Silverscript 30件、共通検証3件、既存画面と DAO を含む HTTP 23ルートが通過しました。
- 別提案への既存署名の移植、偽 genesis の注入、票数減少や両方向同時増加の個別試験、手数料・mass 境界の直接送信は未実施です。Treasury と実行に関する異常系は実装対象がありません。

## 資金返却と未回収出力

Founder に8 KAS、Executor に3 KASを払い出しました。2件の承認済み返却で Faucet に 7.59053500 KAS を戻し、両役の通常 KAS 残高が0になりました。提案・投票・返却のネットワーク手数料は合計 0.40946500 KAS でした。次の状態出力に合計3 KASが残っています。

- Approved · `0aae214867490123319736d518b6398d867e57388c1f825e05b8b6b9aad80086:0` · 1 KAS · Covenant ID `2d639c022c068e9b8b2b8e0b5c22db28b5a8c4f941e449c4f8cf4ea004fd5f11`
- Rejected · `becc899a9f228702768ad15c130bd265a416ddcf0f07dca5dc0be377eb246593:0` · 1 KAS · Covenant ID `8419a53317f0f6ee7cefca73adf67230883e44a7e12636ccc3b2aac4fc6c432c`
- Active · `05a5db9f1d87de4810f5679ae7adbd63f4e93d4dcaea0102dfc4b9f1e41376ea:0` · 1 KAS · Covenant ID `6a23207814a0a404fc9ad038e30e684a6bd56e10f1b5e1ccd0fd46d202f8244a`
