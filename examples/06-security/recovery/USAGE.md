# Native Social Recovery の使い方

[画面を開く（8787）](http://127.0.0.1:8787/recovery) · [画面・仕様・ボタン](#画面仕様ボタン) · [学習ガイド](../../../docs/learning-guide/recovery.md)

## 準備と通常支払い

1. **Wallet** で開発用ウォレットを作り、Recovery に戻って **Generate Participants** を押します。
2. **Role addresses and public keys** を開いて Owner と Executor のアドレスを確認します。**Faucet** から Owner に 16 KAS、Executor に 4 KAS を払い出します。競合を検証する場合だけ Outsider に 3 KAS を追加します。払い出しが承認されるまで待ちます。
3. **Recovery delay** は既定の 300 DAA のままにします。必要なら **Compile** で P2SH アドレス、スクリプトのサイズとバイトコードを確認します。
4. 金額 `1000000000` sompi（10 KAS）で **Create Wallet** を押します。**Refresh** で承認を確認します。追加で入金する場合は金額を指定して **Deposit** を使います。
5. 送付先ロールと金額を選んで **Pay as Current Owner** を押します。例えば `100000000` sompi は 1 KAS です。支払い後は少なくとも 1 KAS を Covenant に残します。手数料は Executor の別入力から支払われます。

## 鍵の回復

1. **Replacement owner** と **Guardian pair** を選んで **Prepare Recovery** を押します。表示される TXID、現在の状態入力、候補者、後継出力、手数料を確認します。準備し直すと署名を集め直します。
2. 選んだ2人について **Approve as …** をそれぞれ押します。双方が署名すると **Submit Recovery Request** を押せます。候補鍵の保有証明も取引に含まれます。
3. **Refresh** を押して **Pending Recovery** を確認します。Owner、元本、Covenant ID と nonce は維持されます。取消なら **Cancel as Current Owner** を押します。
4. 残り DAA がゼロになったら **Finalize as Executor** を押します。**Refresh** で承認、Owner の変更、nonce の増加、同じ Covenant ID と元本を確認します。DAA の増分は実時間に換算できません。
5. 新 Owner で再び支払いできます。2回目は **Next candidate** を選択できます。**Transaction history** の入力、出力、承認状態でどの UTXO が使われたかを追えます。

## 終了と資金回収

Active に戻った段階で **Close to Current Owner** を押し、承認を確認します。**Return to Faucet** を使い、残高のある各ロールから返却します。残高が複数の UTXO に分かれているロールは、承認を待って繰り返します。ウォレットと鍵は一時セッションに保持されます。返却と残高確認をアプリ再起動やセッション失効の前に済ませてください。

異常系を試す場合は **Devnet rejection and competition tests** を開き、シナリオを選択します。競合試験は実際に状態を更新し、先に受理された取引が承認される場合があります。**Refresh** で最新 outpoint を確認してから次の操作を行います。

## 所有者の鍵を交代する流れ

Guardian 2人の承認と候補鍵の保有証明で回復を開始します。Pending 中も旧 Owner と元本が維持されます。確定と取消が同じ Pending UTXO を使うため、先に成立した操作によって次の状態が決まります。

```mermaid
flowchart TB
    owner["Active：現在の Owner"] -->|Guardian 2人と候補鍵で認可| pending["Pending：旧 Owner のまま待機"]
    pending -->|待機後に Executor が確定| replacement["Active：新しい Owner<br/>nonce を更新"]
    pending -->|現在の Owner が取消| canceled["Active：現在の Owner を維持"]
    classDef input fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef state fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef result fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    class owner input
    class pending state
    class replacement,canceled result
```

## 操作のシーケンス

```mermaid
sequenceDiagram
    autonumber
    actor Learner as 操作者
    participant UI as ブラウザ
    participant App as サンプル API
    participant Node as Devnet ノード
    Learner->>UI: 候補者と Guardian の組を選び Prepare Recovery
    UI->>App: POST /api/devnet/recovery/prepare
    App-->>UI: 確認する回復案
    loop 選んだ Guardian 2人
        Learner->>UI: Approve as …
        UI->>App: POST /api/devnet/recovery/approve
    end
    Learner->>UI: Submit Recovery Request
    UI->>App: POST /api/devnet/recovery/submit
    App->>Node: Pending 出力を作る取引を提出
    Note over Learner,UI: Refresh で Pending の承認と残り DAA を確認
    alt 待機後に回復を確定
        Learner->>UI: Finalize as Executor
        UI->>App: POST /api/devnet/recovery/finalize
        App->>Node: Owner を交代する取引を提出
    else 現在の Owner が取消
        Learner->>UI: Cancel as Current Owner
        UI->>App: POST /api/devnet/recovery/cancel
        App->>Node: 現在の Owner に戻す状態更新を提出
    end
    UI->>App: GET /api/devnet/recovery/status
    App-->>UI: 承認状態・Owner・nonce を表示
```

## 画面・仕様・ボタン

![Social Recovery の初期画面](../../../docs/learning-guide/images/recovery/01-initial.png)

### 仕様

| 観点 | このサンプルの動作 |
|---|---|
| 入力条件 | 回収待機幅（DAA）、候補の新所有者、承認する Guardian の組を指定します。通常支払額や入金額は sompi です。 |
| 実行できる状態 | 未使用の Recovery UTXO、登録済み Guardian の閾値承認、候補鍵の証明が必要です。確定は相対待機条件に従います。 |
| 操作後の結果 | 回収を待機状態へ移し、条件に沿って現所有者による取消、または新所有者への交代を行います。 |
| 主な拒否・エラー | 古い outpoint、承認不足、範囲外の数値、費用不足、早期確定を拒否します。 |

### 入力欄とボタン

| 画面の表示 | 入力する内容・操作の結果 |
|---|---|
| **Generate Participants** | このサンプルの参加者役に使う開発用ウォレットを作ります。表示されたアドレスに資金を用意する工程は別です。 |
| **Refresh** | 現在の状態や履歴を読み直し、画面を更新します。 |
| **Recovery delay (DAA score units)** | 回収経路を使えるようになるまでの DAA Score の差を設定します。 |
| **Deposit or payment (sompi)** | 入金または支払に使う KAS を sompi の整数で入力します。 |
| **Payment recipient** | 現所有者が支払う資金の受取先を指定します。 |
| **Create Wallet** | 所有者と Guardian による回収条件を持つ保管用ウォレットを設定します。 |
| **Deposit** | 設定した保管先に Deposit or payment (sompi) の金額を入金します。 |
| **Pay as Current Owner** | 登録済みの現所有者として通常の支払いを行います。 |
| **Close to Current Owner** | 保管状態を閉じ、資金を現所有者へ戻します。 |
| **Replacement owner** | 回収後に新しい所有者となる候補鍵を選びます。 |
| **Guardian pair** | 回収承認に使う登録済み Guardian の2人を選びます。 |
| **Prepare Recovery** | 所有者の交代を申請する取引案を準備します。 |
| **Approve as Alice / Approve as Bob / Approve as Carol** | 該当する Guardian として現在の回収案に署名します。 |
| **Submit Recovery Request** | 承認がそろった回収要求を提出し、待機状態に進めます。 |
| **Cancel as Current Owner** | 待機中の回収要求を現所有者の権限で取り消します。 |
| **Finalize as Executor** | 待機条件成立後に実行者役で所有者交代を確定します。 |
| **Compile** | 表示している契約をコンパイルし、支出条件に使う成果物を確認します。 |
| **Rejection scenario** | 権限・待機・出力条件などを変えた拒否ケースを選びます。 |
| **Test Invalid Transaction** | 選んだ異常候補の拒否を検証します。 |
| **Competing transactions** | 同じ入力を使うどの操作を競合させるか選びます。 |
| **Submit Competing Transactions** | 同じ現在出力を参照するテスト取引を提出し、どの経路が採用されるかを確認します。 |
| **Wallet** | 資金を返却する開発用ウォレットの役を選びます。 |
| **Return to Faucet** | 選択した役の回収可能な KAS を Faucet に戻します。 |
