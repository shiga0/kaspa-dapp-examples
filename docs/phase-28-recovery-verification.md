# Phase 28 Native Social Recovery 検証

## 構成と再現

既存 kaspa-dev-lab のローカル Devnet v2.1.0、Borsh wRPC、REST、Simply Kaspa Indexer、既存 Miner と Faucet、WASM SDK／Python SDK v2.1.0 を使用した。検証用アプリのみループバックの別ポートで動かした。専用ブラウザプロファイルで Chrome のローカル DevTools ポート 9256 を開き、Python の `websockets` で以下を実行する。

```sh
docker compose build node-connection
docker compose run -d --rm --no-deps -p 127.0.0.1:8841:8787 --name kaspa-recovery-verification node-connection
PYTHONDONTWRITEBYTECODE=1 python3 examples/06-security/recovery/tests/live.py 9256 /tmp/recovery-public.json 8841
docker exec -i -w /app kaspa-recovery-verification python3 -c 'import sys; path=sys.argv.pop(); globals()["__file__"]=path; exec(compile(sys.stdin.read(), path, "exec"))' /app/06-security/recovery/tests/policy.py < examples/06-security/recovery/tests/policy.py
```

ブラウザで Wallet、参加者、Faucet と Compile、最初の Recovery ドラフトと Alice の承認を操作した。残りの遷移は同一ブラウザセッションで UI が呼ぶ API を実行した。共通公開ジャーナルを使用し、TXID 不明の送信は履歴で照合する。承認の判定は REST と wRPC の承認ブロック照合後に行い、支出した UTXO の消費、新規 UTXO の outpoint・金額・Covenant ID を wRPC で確認した。 [画面操作](../examples/06-security/recovery/USAGE.md) · [設計と一次資料](research/recovery-design.md)

## 到達レベル

| Level | 結果 |
|---|---|
| 1 Recoverable Wallet | 10 KAS の初期残高、2 KAS 入金、Owner 支払い、残高維持、全額終了 |
| 2 Guardian Recovery | A+B、A+C、B+C の全組み合わせ。Owner 署名なし、候補鍵の保有証明あり |
| 3 Delayed Recovery | 300 DAA を強制。Owner 取消、独立 Executor による確定、二度目の回復、新 Owner の支払い |
| 4 Guardian Management | Guardian と閾値は固定。変更は設計候補 |
| 5 Advanced Recovery | 独立端末の鍵保管と署名連携、自動監視、複数資産は研究範囲 |

## 異常系と競合

| 検証層 | 結果 |
|---|---|
| アプリ | 不足資金、0・1承認、承認の重複、期限前 Finalize、古い outpoint、取消済みドラフトを HTTP 409。隔離 Simnet 設定で HTTP 403 |
| 公式 Script VM | 正規の Deposit を許可。別 genesis ID から正規 ID への束縛、後継欠落、減額、nonce 巻き戻し、Owner・Guardian・待機下限を変更した後継を拒否。同一スクリプトによる別系譜は自身の Covenant ID で動作 |
| 実ノード | 認可 Guardian 1人相当、同一 Guardian 重複、未登録鍵、偽候補証明、候補・nonce・Delay・Wallet ID・Covenant ID 改変、元本減額、別手数料の取引への署名転用、Guardian による支払い・取消、第三者取消、旧 Owner 支払い、Finalize での候補改変と元本減額を拒否 |
| 実ノードの時間条件 | 正しい Sequence 300 の期限前取引は Sequence lock で拒否。Sequence 0 と disabled bit は Script が拒否。下限経過後に正規の Finalize が承認 |
| 競合 | 独立した Borsh wRPC と手数料スポンサーで4組を実行。各組1件をノードが拒否し、勝者の承認と後継を照合 |

同一取引の署名だけを置き換えた試験では TXID が共通になる。拒否は各投入のノード応答で判定した。無効版が拒否されても、有効な署名を付けた同じ TXID は承認されうる。

未実測は別ウォレットへの実署名転用、独立した複数ウォレットの同時更新、破損署名の専用ケース、最大許容を超える mass や任意の高額手数料、reorg 後の復旧。Guardian Rotation と Recovery の競合は Rotation を実装していない。Rotatable key policy の検証や Mainnet 性能評価は本段階の範囲外。署名と後継制約の確認は、公開ウォレットとしてのセキュリティ監査を代替しない。

## 承認済み取引と計測

初期 Script は 1663 bytes。Covenant ID は `09d8072405fe12c8ebdff0d5f4fbcdd2c45e763217990223966f5ecd10b04201`。オフチェーンの準備と個別承認に独立した取引 mass や手数料は発生しない。

| 操作 | TXID | 入力 / 出力 | SDK mass | 手数料 KAS | 後継元本 KAS |
|---|---|---:|---:|---:|---:|
| create | `81b5400b69bcf1d620392e8cdb44df9ffbddf86c865075c3eec07e60a274497e` | 1 / 2 | 5044 | 0.00874400 | 10.00000000 |
| deposit | `97f514a5ca8ed9a89f9d771498c690b2a7346fb05cd8d57a4b8a3d386d671917` | 2 / 2 | 2902 | 0.01080200 | 12.00000000 |
| pay-original | `fe1e6ea7c10e345dd1244de07a836fe2211595212332f4e3ae6c0c725e3010b3` | 2 / 3 | 10522 | 0.01842200 | 11.00000000 |
| request-ab | `aac376af7825ef7657a1013e43dac2ab2b221f88774ed440db791cec4930276e` | 2 / 2 | 3135 | 0.01103500 | 11.00000000 |
| cancel | `57816729935a202fd8c8057a6bf59a7a0c9794004275d7d3e3602d49e7e89322` | 2 / 2 | 2968 | 0.01086800 | 11.00000000 |
| request-ac | `90103e462229ffbd43ea7aed3a5f854e9c64f273f61e38a242571edf32ee20b9` | 2 / 2 | 3135 | 0.01103500 | 11.00000000 |
| finalize-first | `d75d4d555d7660b34c8fe71d8db526416f6786e875631f4011f016f512479143` | 2 / 2 | 2902 | 0.01080200 | 11.00000000 |
| replacement-pay | `24e521563cf55fb00da8d0432c05047ea6dcddcd0ecc1bb83a068a37bd7a9aa0` | 2 / 3 | 10527 | 0.01842700 | 10.00000000 |
| request-bc | `3081e4c4235077359264413a722ad460ce74e6fd872d6c2d2259742d4ce64eec` | 2 / 2 | 3135 | 0.01103500 | 10.00000000 |
| finalize-race | `8beee801fa59bdb45bedfbe53574b79d51e5a5cfc250cf2bfe6475e9980b8f8e` | 2 / 2 | 2902 | 0.01080200 | 10.00000000 |
| payment-race | `a2b80061331f2deb6dddc7338628bedd920838aab725cc06050b239b8345274f` | 2 / 3 | 10547 | 0.01844700 | 9.00000000 |
| request-race | `f1e6235fbf134fc92acab15ce99f3a2c75cc5cb347db602ee5df4b42903a872a` | 2 / 2 | 3135 | 0.01103500 | 9.00000000 |
| cancel-finalize-race | `492fa1efce6083c597eb193e4cb744ee1e61680ffd82a75658a10d41bad9f415` | 2 / 2 | 2968 | 0.01086800 | 9.00000000 |
| close | `efa786b94f827b6146ee1b5ca951e4a6b430a83d8b336667d10f4b401d08e3b5` | 2 / 2 | 2957 | 0.01085700 | 0 |

競合時にノードが拒否した TXID。

- finalize-race、`820bccc7fb7a6397cb180f5f01e9aa26544272e85569acaeaef5138343fed2cd`
- payment-race、`a933c1a262086931b02ebb8de2f1c5b621120e2a998e5cd44e76de45643a6eea`
- request-race、`01d86fedb5ef789fc283e5babff7ac1e3957d7eed49f1b4812ae3780069a8c38`
- cancel-finalize-race、`9b1de4192dd9b77e5af1cb0de6bf921acb7e6b82c664d757701a19210607b877`

300 DAA の測定。

- Pending 作成 DAA 807058、下限 807358、下限経過の観測 DAA 807364。
- Pending 作成 DAA 807587、下限 807887、下限経過の観測 DAA 807893。
- Pending 作成 DAA 808138、下限 808438、下限経過の観測 DAA 808450。

回帰テストは既存 JavaScript 27 件、既存 Python SDK／共通セッション 43 件、Recovery 追加の公式 Script VM 4 件が成功。

## 資金回収

- 初回試行は 23 KAS を払い出し、5 取引で 22.94665600 KAS を Faucet へ返却。全9ロールの最終残高はゼロ、未回収 Covenant UTXO はゼロ。差分は手数料。
- 本検証は 23 KAS を払い出し、7 取引で 22.81545300 KAS を Faucet へ返却。全9ロールの最終残高はゼロ、未回収 Covenant UTXO はゼロ。差分は手数料。

初回試行では3つの Schnorr 検証に対する入力予算が不足した。旧セッションで通常の Close を承認させて資金を回収し、修正版では Covenant 入力の計算予算を42に設定した。
