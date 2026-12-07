# ZK Lab の読み方

ZK Lab は研究資料です。以下は関連する実行可能なサンプルです。

- ポート 8860 のアプリ · [Commit-Reveal を開く](http://127.0.0.1:8860/commit-reveal) · [Secret Voting を開く](http://127.0.0.1:8860/secret-voting)

[実現性の記録](../../../docs/research/zk-verification-feasibility.md)で、公開入力、秘密 witness、オフチェーンと実ノードの検証層を確認します。次の実験では、正常証明と同じ公開入力の改変版、別 membership root、別 challenge、nullifier 再利用を個別に試し、各検証層の成否と証明サイズ・実行時間を記録します。

現在ブラウザから操作できるサンプルは [Commit-Reveal](../commit-reveal/USAGE.md) と [Secret Voting](../secret-voting/USAGE.md) です。
