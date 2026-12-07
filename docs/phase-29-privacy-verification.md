# Phase 29 Native Privacy 検証

## 構成と再現

既存の kaspa-dev-lab、Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer、Faucet と公式 WASM／Python SDK v2.1.0 を使用。既存ノード・Indexer・REST の設定変更はない。Devnet 用のアプリをループバックの別ポートに起動し、専用 Chrome プロファイルの DevTools 経由で検証した。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8844:8787 --name kaspa-privacy-verification node-connection
PYTHONDONTWRITEBYTECODE=1 python3 examples/07-privacy/commit-reveal/tests/live.py 9256 /tmp/privacy-public.json 8844
docker exec -i kaspa-privacy-verification node --input-type=module -e "$(cat examples/07-privacy/commit-reveal/tests/inspect.mjs)" < /tmp/privacy-public.json
docker exec -i -w /app kaspa-privacy-verification python3 -c 'import sys; path=sys.argv.pop(); globals()["__file__"]=path; exec(compile(sys.stdin.read(),path,"exec"))' /app/07-privacy/commit-reveal/tests/policy.py < examples/07-privacy/commit-reveal/tests/policy.py
```

Chrome でポート 9256 のローカル DevTools を開き、Python の `websockets` を使用する。Cookie はポート間で共有されるため、既存の資金入りセッションで別ポートの Wallet を作成する前に専用プロファイルを分ける。追加試験は独立したプロファイルとジャーナルで `--cancel`、`--race` または `--cancel-race` を指定する。公開ジャーナルに開示情報を保存しない。試験途中の TXID 不明時は履歴を照合し、同じ操作を自動で再送しない。 [Commit-Reveal の操作](../examples/07-privacy/commit-reveal/USAGE.md) · [Secret Voting の操作](../examples/07-privacy/secret-voting/USAGE.md)

| Level | 結果 |
|---|---|
| 1 Hash Commitment | ブラウザ Web Crypto と固定長 SHA-256。既知ベクトル、Salt 差分、書式・ドメイン・バージョン・文脈・鍵・メッセージ変更を確認 |
| 2 Native Commit-Reveal | 3 KAS の Commit、300 DAA、所有者署名と公開開示、元本返却、別セッションの Cancel を実 Devnet で承認 |
| 3 Secret Voting | 3 Commitment、Reveal への遷移、3開示、YES 2／NO 1 で確定、3 KAS 回収を実 Devnet で承認 |
| 4 ZK Voting | 調査のみ |
| 5 ZK Authentication | 調査のみ |

## 公開データの照合

ブラウザで Salt を生成し、同じ値で Salt を替えるとハッシュが変わることを確認した。公開ジャーナルの SDK シリアライズ済み Commit とブラウザ内 Salt の照合では、一致する開示データが含まれなかった。開示前の API に送ったのは digest と公開メタデータであり、メッセージ値は Commit の引数にも入らない。REST に収録された Genesis と3票の Commit の payload、入力 witness、出力 Script が SDK の公開表現と一致した。Genesis の payload は空であり、投票中の Commit 時点の集計は常に 0対0。Reveal 取引でメッセージと Salt を公開する。

各更新の承認は REST と wRPC の承認ブロックで照合し、旧 Covenant 出力の消費、新規出力の outpoint、金額、Covenant ID を確認した。署名や Salt だけが異なる版で TXID が一致する場合は、個別のノード応答で拒否を確認した。固定フォーマットと脅威モデルは別記。 [設計](research/privacy-design.md)

## 異常系

| 層 | 観測結果 |
|---|---|
| アプリ | 消費済みの開示、同じ Voter の二度目の開示、Reveal Phase 中の Commit を HTTP 409。隔離 Simnet 設定で HTTP 403 |
| 公式 SDK／Script VM | 固定の SHA-256 ベクトル、入力幅、ドメイン・バージョン・文脈、必要な Commit／Reveal 数、Covenant ID・元本・bitmap・集計の変更拒否を確認 |
| 実 Devnet ノード | 早期開示、Sequence 0・disabled bit、メッセージ・Salt・署名者の置換、二重 Commit、Covenant ID 置換、全員 Commit 前の Reveal Phase、集計・bitmap 改変、元本減額を拒否 |

現在のデモには絶対時刻の期限上限がない。Commit-Reveal は匿名投票、投票売買防止、強制耐性、永久秘匿、ZK Proof Verification を提供しない。最大手数料・mass、偽 genesis を用いた実署名転用、実ノードでの別 Proposal への開示転用、独立した Proposal の負荷試験は未実測。 [ZK 実現性](research/zk-verification-feasibility.md)

## 計測

Commitment hash と Salt は各32 bytes、メッセージは1 byte。初回コンパイルの Script サイズは Commit-Reveal 395 bytes、Secret Voting 1,718 bytes。取引に埋め込んだ Script の長さは状態によって変わりうる。Phase の変更を含め、元本は 3 KAS。Covenant とスポンサー入力の compute budget は各30。表の mass は SDK の構築値。

| 操作 | TXID | 入力 / 出力 | SDK mass | Fee KAS |
|---|---|---:|---:|---:|
| standalone-commit | `cb2e8cc1fe122cc93bdf7d5512cb670cc8e95615bb1c2e02630a185264e93042` | 1 / 2 | 13765 | 0.01746500 |
| standalone-reveal | `291ba29383978b1120d48dfc613e604a8b6061dff916bafaef92b4def5bad9b6` | 2 / 2 | 1723 | 0.00842300 |
| proposal | `716acf8f5ca51fdbed53fd45e09fc26c0ab509131e06a3581a32e22465ff5d84` | 1 / 2 | 14423 | 0.01812300 |
| commit-alice | `fbc158748653953785bb65d414e80cce0e56d1d9e471da3192fa4279a50260b3` | 2 / 2 | 3057 | 0.00975700 |
| commit-bob | `2126f352b8996d720824e72cf4f2584aa39ada4c9254e57bd51b09c2a561de5f` | 2 / 2 | 3057 | 0.00975700 |
| commit-carol | `847f4826b9c5b9dd3264b7673105e16906739aaf02e4b024d2122d987c6d3e42` | 2 / 2 | 3057 | 0.00975700 |
| open | `d945c4bdeff6104a8c04f6d96f63c9ed1036cabf651823bde5e0284b97147bcb` | 2 / 2 | 2957 | 0.00965700 |
| reveal-alice | `1ed8b53456150b92151ca534b9acfb304c4b33f052455a941a529bb5af35093d` | 2 / 2 | 3058 | 0.00975800 |
| reveal-bob | `c4afcb31416a53ce40eb6c3cf58c98b215a268d57e15ac0bc5c11c5d97f943ad` | 2 / 2 | 3059 | 0.00975900 |
| reveal-carol | `0906d9fdcb2ed1855bdc0850d264f7e184d33f700754d4c506a980d9f5020112` | 2 / 2 | 3058 | 0.00975800 |
| finalize | `0b9a65a1f0878eab449060099591f1490c53d49f8d060773f5d9e7230ea666eb` | 2 / 2 | 2957 | 0.00965700 |
| close | `3418b77ef2e3a614117c3f5d96edc7af35bf76521156a7c71f73e842a82fc85a` | 2 / 2 | 3012 | 0.00971200 |
| cancel fixture standalone-commit | `e213ef3b47bfb945e7b79ad588ba42287bc25dad3c6e9b182c9b2e87483fbe27` | 1 / 2 | 13765 | 0.01746500 |
| cancel fixture cancel | `d9fed411f87b06f08bce39f44a07f526babb71058fb3920c619e8de166f71e79` | 2 / 2 | 1689 | 0.00838900 |

## 競合と中断後の再開

別 Borsh wRPC 接続と別手数料入力から競合する取引を提出した。各試験で一方だけが承認され、他方をノードが拒否した。Commit 競合後は承認された後継 UTXO を取得し、相対 DAA 下限を経て Refund が 3 KAS を Owner に戻した。

| 競合 | 承認された TXID | 拒否された TXID |
|---|---|---|
| reveal-reveal | `0306432ec6abe3750939c4488ba65e6a50c1763e378d72c8e130baa737ceca58` | `ad4bb4b9c8f921aaa26bacf34640b03d5ecf663d9cf4a16456c9af4927d1de19` |
| commit-commit | `332f80d733b39411d3839fe1a79a4c3d282cf0186b853ff94640643eeb6dbe42` | `dd2e00b6fb94d1313d488ca33788b6b22cc55499b93cbd6bd02e0f7fc208db89` |
| cancel-reveal | `74a5fbdcce4f82fa9e81fc5cd56e930cef334ccda2288671cfbaf2a4ce91343a` | `86fd215c7c93e5a99c5c25a3a02cee286090d05c86530b8fcf986def63046050` |

Refund は `587fcfd36708ce52d2e96bdd69e3cda8e1c2382f57f9cde7347bd42db040de35`、入力 2／出力 2、SDK mass 3011、Fee 0.00971100 KAS。

全員 Commit 済みの状態でのみ Open が有効で、その状態に未使用の Commit スロットはない。全員 Reveal 済みでのみ Finalize が有効で、その状態に未使用の Reveal スロットはない。フェーズ跨ぎの対は、両方が有効という条件の競合を作れない。異なる Proposal 同士の独立並列性は未計測。

競合試験中に既存ノードが OOM で終了し、Miner も停止した。ユーザー承認後に既存設定で両方を起動した。中断直前の返却を REST と wRPC で照合し、同じアプリ・ブラウザセッションで再送せずに続行した。

## 検証資金と回帰

- 本検証では 15 KAS を払い出し、5 取引で 14.86029700 KAS を Faucet へ返した。対象ロール残高ゼロ、未回収 Covenant UTXO ゼロ。
- 独立 Cancel 検証では 12 KAS を払い出し、3 取引で 11.96927400 KAS を Faucet へ返した。対象ロール残高ゼロ、未回収 Covenant UTXO ゼロ。
- Reveal／Commit 競合・Refundは 18 KAS を払い出し、7 取引で 17.92515500 KAS を返却した。対象ロール残高と未回収 Covenant UTXO はゼロ。
- Cancel／Reveal 競合は 14 KAS を払い出し、4 取引で 13.96761700 KAS を返却した。対象ロール残高と未回収 Covenant UTXO はゼロ。
- 初期ビルドでは SDK の固定長リテラルの扱いを誤り、Commit が作成されなかった。別ポートでの再検証時に、同一ホストのセッション Cookie が上書きされた。初期ビルドに Owner 10 KAS と Executor 2 KAS の通常 UTXO が残っている。セッションを迂回する内部診断経由の返却は自動承認レビューで拒否されたため実施していない。初期試行の未回収 Covenant UTXO はゼロ。
- 既存回帰は JavaScript 27 件と Python SDK／共通セッション 47 件が成功。Privacy の公式 Script VM とエンコード試験は5件が成功。
