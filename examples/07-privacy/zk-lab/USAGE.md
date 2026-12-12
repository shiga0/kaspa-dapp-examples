# ZK Lab の読み方

ZK Lab は研究資料です。以下は関連する実行可能なサンプルです。

- ポート 8787 のアプリ · [Commit-Reveal を開く](http://127.0.0.1:8787/commit-reveal) · [Secret Voting を開く](http://127.0.0.1:8787/secret-voting)

[実現性の記録](../../../docs/research/zk-verification-feasibility.md)で、公開入力、秘密 witness、オフチェーンと実ノードの検証層を確認します。次の実験では、正常証明と同じ公開入力の改変版、別 membership root、別 challenge、nullifier 再利用を個別に試し、各検証層の成否と証明サイズ・実行時間を記録します。

## 設計候補で何を公開するか

次の図は、提案の登録メンバーであることを示す ZK Voting の設計候補です。**Witness** は証明を作る人だけが使う秘密入力、**membership root** は登録者集合を表す公開値、**nullifier** は同じ提案での再投票を検出するための公開値です。

```mermaid
flowchart TB
    witness["秘密 witness：メンバー鍵・登録経路・票と乱数"] --> prover["証明生成器の候補"]
    public["公開入力：登録者集合の root・提案 ID・nullifier・票のコミットメント"] --> prover
    prover --> proof["生成した証明"]
    public --> verify["検証器の候補"]
    proof --> verify
    verify --> policy["正規 root と提案を確認し、未使用の nullifier か照合"]
    classDef secret fill:#ede9fe,stroke:#7c3aed,color:#3b0764
    classDef visible fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef decision fill:#ccfbf1,stroke:#0d9488,color:#134e4a
    class witness,prover secret
    class public,proof visible
    class verify,policy decision
```

## 将来の検証手順

```mermaid
sequenceDiagram
    autonumber
    participant Prover as 証明生成器の候補
    participant Verifier as 検証器の候補
    participant State as 提案ごとの状態
    Prover->>Verifier: 証明と公開入力を渡す
    Verifier->>Verifier: 公開入力と証明が対応するか検証
    alt 証明と公開入力が対応しない
        Verifier-->>Prover: 検証失敗
    else 証明が有効
        Verifier->>State: 正規 root・提案 ID・nullifier の使用状況を照合
        alt 提案や root が一致しない、または nullifier が使用済み
            State-->>Verifier: 状態を更新せず拒否
        else 状態の条件も成立
            State-->>Verifier: 票を受理し nullifier を消費する設計
        end
    end
```

これは操作手順ではなく検証計画です。証明の生成と検証、Script VM と実 Devnet ノードでの照合、Covenant 状態の更新はいずれも未実施です。ZK Authentication の候補では、投票の代わりに公開 challenge と認証先を照合し、再使用を制限します。

現在ブラウザから操作できるサンプルは [Commit-Reveal](../commit-reveal/USAGE.md) と [Secret Voting](../secret-voting/USAGE.md) です。
