# セキュリティモデル

| 境界 | 強制主体 | 内容 |
|---|---|---|
| Asset Identity | KIP-20 とアプリ | ノードの ID 整合性と、利用者側で信頼する genesis outpoint／ID を選ぶことを分離。同名や同一 Script でも別 genesis は別 |
| Asset custody | ExampleToken Script | 現所有者の有効署名、出力のテンプレート、数量と carrier KAS を確認。複数入力では各所有者が認可 |
| Application settlement | 取引組立と Sighash All | 両者が同じ全体取引に署名。後から支払先・額・Token の受取先を変えると署名が無効 |
| Indexer | REST と wRPC 照合 | 引用された受理ブロックの仮想チェーン所属と、outpoint、Covenant ID、carrier 実額、Script を再確認 |
| Recovery | セッションと通常 KAS | 取引が未成立なら既存 Token 入力の所有権に従う。通常 KAS は検証後に返却。各 Token UTXO の1 KASは保護額として残る |
| Upgrade / DApp 追加 | 契約と明示的なアダプター | KCT の任意移行、代理支出、管理者引き出しは設けない。委任型を検討する場合は価格、期限、数量、宛先、正規 ID を新たに拘束 |

Session history の数量を唯一の根拠にしません。各動作の対になる Script を公開数量と鍵から構築し、実 UTXO に照合します。記録外に移った資産を独立に発見する本番 indexer は範囲外です。受け取った KCT を再移転し、後続にも固定供給ルールが続くことを照合します。ブラウザ内の役割切り替えは独立した参加者間の署名通信を再現していません。

Orderbook・AMM・NFT Marketplace の委任権限、複数の実在 genesis 混合のノード試験、独立クライアントの同時 swap、mass 上限、過大手数料を正規署名者が意図して署名する場合は個別の追加検証が必要です。
