# AMM の流動性と持分

| 方式 | Reserve と持分の認証 | 回収・競合・Mass |
|---|---|---|
| A. 単一 Pool Covenant | 同じ状態遷移で Reserve と持分供給を照合する | Pool 入力で直列化。状態を増やすほど Script が大きくなる |
| B. Pool と LP Covenant の分離 | 正規の Pool/LP genesis と双方の Script を同一取引で検証する必要がある | LP 入力と Pool 入力が必要。LP 台帳の分離だけで Reserve の競合は消えない |
| C. 独立 LP Position | 各ポジションの発行元、残高、Pool との対応を検証する必要がある | ポジションの移転は分離可能。共通 Reserve の払い戻しには Pool 入力が必要 |
| D. 固定参加者 | A と組み合わせ、登録鍵と整数残高を Pool に固定する。追加・焼却・受取先を同時に検証する | 無制限の管理者回収を設けず、最後の提供者が端数を受け取る。参加者数は固定 |
| E. 移転可能 LP Token | 偽 genesis・不正発行・別 Pool の LP・二重焼却を拒否する発行および焼却規則が必要 | 転送・分割・結合と償還を結ぶ取引で追加の入力や Script が必要 |
| F. 共通資産とアプリの分離 | Token 自身が Pool の署名なし支出や認証された委任を認め、同じ genesis で数量を維持できる必要がある | Phase 19 の既存 Token は所有者署名を要求する。署名なしの双方向交換を同じ資産で成立させる経路は未実証 |

Phase 23 は A と D を採用する。初期持分は 1,000 とし、固定の初期 Reserve に対応付ける。平方根による初期発行は計算と丸めの証明が増える。比例入金は整数 sompi で厳密に一致する場合に受け付けるため、余剰入金の移動や返金取引を必要としない。比例回収の端数は残る Reserve に含まれ、最後の回収で全額を払い出す。

プールの各状態で各 LP が持分を全て焼却したときに 1 KET と 1 KAS 以上を受け取れることを Script で要求する。個別の引き出しにも同じ最小受取を適用する。LP 鍵、追加の標準 KAS 入力、ノードが受理する fee と storage mass が回収の前提となる。

Swap に必要なのは KAS 支払者または売却トークン所有者の署名。現在の HTTP サンプルは生成済みの役割を使うが、Swap の Script は LP や Issuer の承認を求めない。Covenant ID が一致するだけでは正規性を証明できないため、Script では後継のテンプレート・整形済みの状態と認証された出力索引を、アプリでは UTXO の Script・ID・金額・outpoint を検査する。

一次資料は [rusty-kaspa v2.1.0](https://github.com/kaspanet/rusty-kaspa/releases/tag/v2.1.0)、[公式 Python SDK](https://github.com/kaspanet/kaspa-python-sdk)、[Silverscript](https://github.com/kaspanet/silverscript)、[KIP-20](https://github.com/kaspanet/kips/blob/master/kip-0020.md)、[KIP-9 Storage Mass](https://github.com/kaspanet/kips/blob/master/kip-0009.md)、[Uniswap v2 Whitepaper](https://uniswap.org/whitepaper.pdf)、[UniswapV2Pair.sol](https://github.com/Uniswap/v2-core/blob/master/contracts/UniswapV2Pair.sol)。
