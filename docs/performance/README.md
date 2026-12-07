# Transaction Mass and Fees

Devnet で承認された取引の手数料と Mass を比較できます。各行の「証跡」から計測条件を確認してください。

- **—** は元の検証記録に数値がない欄です。
- **Mass** は元資料の集計値です。Compute と Storage の内訳は未記録で、入出力・署名・費用入力によって値は変わります。

[初期サンプルの測定](#初期サンプルの測定) · [オフチェーン測定](#オフチェーン測定) · [Payment Suite 以降](#phase-20-native-payment-suite)

## 初期サンプルの測定

| 取引／遷移 | In / Out | Script B | Mass | Fee KAS | ロックまたは資産額 | 証跡 |
|---|---|---|---|---|---|---|
| Transfer Alice → Bob | 1 / 2 | — | — | 0.002036 | 10 KAS 受取 | [Phase 1](../phase-1-verification.md) |
| Counter genesis | — | — | — | 0.042026 | 1 KAS ロック | [Phase 2](../phase-2-counter-verification.md) |
| Counter 0→1 | — | — | — | 0.002249 | 0.997751 KAS 後継 | [Phase 2](../phase-2-counter-verification.md) |
| Timelock ロック | — | — | — | 0.002047 | 1 KAS ロック | [Phase 4](../phase-4-timelock-verification.md) |
| Timelock 回収 | — | — | — | 0.002267 | 0.997733 KAS 受取 | [Phase 4](../phase-4-timelock-verification.md) |
| Voting YES 0 / NO 0 | — | — | — | 0.042026 | 1 KAS | [Phase 3](../phase-3-voting-verification.md) · `d79b60eb2e2633b0a389c5a6ea8196bcac927829ab32c3cbcd2c57c257fcf8a5` |
| Voting YES 1 / NO 0 | — | — | — | 0.002323 | 0.997677 KAS | [Phase 3](../phase-3-voting-verification.md) · `5bf82dfb57ae0a951e56367616e9c72ace366cac8b9f7f74cb5186a58edea976` |
| Voting YES 1 / NO 1 | — | — | — | 0.002323 | 0.995354 KAS | [Phase 3](../phase-3-voting-verification.md) · `add03613c4c59f3f983e10ff72b68bd4d20f2336b7408320b49d6f45723b47b2` |
| Voting YES 2 / NO 1 | — | — | — | 0.002323 | 0.993031 KAS | [Phase 3](../phase-3-voting-verification.md) · `d1d7671108203474e336978c05a880475258b0fe28ea3ec8f8b62aa4d62de0c3` |
| Multisig Alice + Bob | — | — | — | 0.003761 | 10 KAS ロック → 9.996239 KAS | [Phase 5](../phase-5-multisig-verification.md) · `a410caf3cce5be46253c2847de76d19819683f6848b4566168cf3005e5211904` |
| Multisig Alice + Carol | — | — | — | 0.003761 | 10 KAS ロック → 9.996239 KAS | [Phase 5](../phase-5-multisig-verification.md) · `e8f69e76e7493e028a82e1a763cfce0ff3ff10f8a3d89aeb6e81bcef2e6c872b` |
| Multisig Bob + Carol | — | — | — | 0.003761 | 10 KAS ロック → 9.996239 KAS | [Phase 5](../phase-5-multisig-verification.md) · `0a17139dd7c3a668cea15147c3746f336b8ec1991405f6ec9740fd976a7f609a` |
| Vault 通常出金 Vaulted | — | — | — | 0.009274 | 10 KAS | [Phase 6](../phase-6-vault-verification.md) · `82b2c579beb062060c523e5a50baa61d6f0ee8daf723113237e5cce9017ec84e` |
| Vault 通常出金 Pending | — | — | — | 0.006425 | 10 KAS | [Phase 6](../phase-6-vault-verification.md) · `10381c1f706ad5111cc7fee43208fbf204b098bd3bb38e110356da7cf67173aa` |
| Vault 通常出金 Withdrawn | — | — | — | 0.006414 | 10 KAS | [Phase 6](../phase-6-vault-verification.md) · `93efddd06cacd612e85357b5ffd8544a4c1047cbb2b02551c1ee86eb910f5e95` |
| Vault 緊急回収 Vaulted | — | — | — | 0.009274 | 10 KAS | [Phase 6](../phase-6-vault-verification.md) · `8b65c6537dd194b54eb7da9152e7a57667231f9aa9590cdf6beb33d9dff4f55b` |
| Vault 緊急回収 Pending | — | — | — | 0.006425 | 10 KAS | [Phase 6](../phase-6-vault-verification.md) · `684e172c4cc031156c085350a19259a24be2807f1ea6977ce34fcb54ff4e0f1c` |
| Vault 緊急回収 Recovered | — | — | — | 0.006414 | 10 KAS | [Phase 6](../phase-6-vault-verification.md) · `eda9c16ea0bf5f862779b922ba234d296356bbe147691817d811604af64e94f3` |
| Escrow 正常支払い | — | — | — | 0.00747200 | 10 KAS 元本 | [Phase 7](../phase-7-escrow-verification.md) · `1fb7af7f867900584cb633fa0929442c8a9c26389251695eeccaaa68d1f5a907:0` |
| Escrow 合意返金 | — | — | — | 0.00753800 | 10 KAS 元本 | [Phase 7](../phase-7-escrow-verification.md) · `458862bd39245f1c382598b0e4b07c8e6bc16f36102786f6ce76ae05265686a6:0` |
| Escrow Seller への仲裁 | — | — | — | 0.00753800 | 10 KAS 元本 | [Phase 7](../phase-7-escrow-verification.md) · `36532c94d621c2e3d3f5a26628bbf0a425cd2506d3ad95b3fbf182840e9c7189:0` |
| Escrow Buyer への仲裁 | — | — | — | 0.00753800 | 10 KAS 元本 | [Phase 7](../phase-7-escrow-verification.md) · `cc32f5dc17f624a9ff230907117a84134aa407eaf1676dfead46474dcb4f1db4:0` |
| Crowdfunding create | — | — | — | 0.04422700 | — | [Phase 8](../phase-8-crowdfunding-verification.md) · `d3afdf292770302694c790972f1651d36da65fb753d0b0f470c176999814922f` |
| Crowdfunding contribute alice | — | — | — | 0.01055900 | — | [Phase 8](../phase-8-crowdfunding-verification.md) · `4549dd1fc818c84ee2ad1ec9335911d900d9ef17a6dca2841c9d5440af53d18f` |
| Crowdfunding contribute bob | — | — | — | 0.01055900 | — | [Phase 8](../phase-8-crowdfunding-verification.md) · `b99a267628dc24d37d001d41fca1f98ae05a6d9b6c5c61f960a43a823fd4fa52` |
| Crowdfunding contribute carol | — | — | — | 0.01055800 | — | [Phase 8](../phase-8-crowdfunding-verification.md) · `9c57aeda9566dab635fa36d7107655910162e04d3777d3677d11ffefeb0725e8` |
| Crowdfunding claim creator | — | — | — | 0.01848400 | — | [Phase 8](../phase-8-crowdfunding-verification.md) · `95ec5bf122ca953f0e3c54669bf3aa4f3d1e4cbb1e9810cd7ac9853f175770b2` |
| Crowdfunding create | — | — | — | 0.04370100 | — | [Phase 8](../phase-8-crowdfunding-verification.md) · `44cfe344385048a9d3bd26d3f6cb6f04a09283a0f8b4d655fd1f9b8a61090bb3` |
| Crowdfunding contribute alice | — | — | — | 0.01055900 | — | [Phase 8](../phase-8-crowdfunding-verification.md) · `7e0a624c2395fc7a8e70c62f566237697480b31e77ecc369b8f311c177776df0` |
| Crowdfunding contribute bob | — | — | — | 0.01055900 | — | [Phase 8](../phase-8-crowdfunding-verification.md) · `65b971474c702bc740cdbbb7f41d0847540e939aedaff7beb5d2bf6ae3e0e734` |
| Crowdfunding refund alice | — | — | — | 0.01096500 | — | [Phase 8](../phase-8-crowdfunding-verification.md) · `5eed0e3d37680ced37a1e3b4ef75eb2810baa7744ad51e5bde3da6387d584e4c` |
| Crowdfunding refund bob | — | — | — | 0.01778900 | — | [Phase 8](../phase-8-crowdfunding-verification.md) · `914ceb2addd1a3355aecade77847e54028a20f88aa1603ab9bb86023d8b77df7` |
| Token 初期発行 | — | — | 40351 | 0.04405100 | issuer 1000 KET | [Phase 9](../phase-9-token-verification.md) · `3c13fb4c3e2f4e6fdd4fa718700389eee49f0e0b3e632ec4ee37e67f084f886b` |
| Token Issuer から Alice | — | — | 26923 | 0.03362300 | alice 1000 KET | [Phase 9](../phase-9-token-verification.md) · `1d1cc63aeed9003d661de7478b30b13d99085d5ceb2c28e5f53f67fc00269538` |
| Token Alice から Bob | — | — | 69175 | 0.07587500 | bob 400 KET、alice 600 KET | [Phase 9](../phase-9-token-verification.md) · `45181dce66d5478fc9f39884057795c88eb249fa8a420397c6e81c9b0abfd063` |
| Token Bob の分割 | — | — | 69175 | 0.07587500 | bob 100 KET、bob 300 KET | [Phase 9](../phase-9-token-verification.md) · `7953330002d34176ab487450afac1b7b6a3346eb6a769ea8116f94a4d3198a14` |
| Token Bob の結合 | — | — | 5587 | 0.01528700 | bob 400 KET | [Phase 9](../phase-9-token-verification.md) · `9d70418118a06367faa1fe806e21a5a53a2512503ccab816377f8bb6bb96340e` |
| Token Bob から Alice | — | — | 28676 | 0.03537600 | alice 400 KET | [Phase 9](../phase-9-token-verification.md) · `af968adc6038970e52db1edcb279ea00a4b2c0591bf0fdd79b6d8c3dd0cfdc24` |
| Token Alice の結合 | — | — | 5587 | 0.01528700 | alice 1000 KET | [Phase 9](../phase-9-token-verification.md) · `0c39227069e28bb2d09b7a96608ea67cdf4dfa8943174b9d777970996b7cc7a7` |
| NFT 初回発行 | — | — | 40527 | 0.04422700 | issuer · output 0 | [Phase 10](../phase-10-nft-verification.md) · `c23dbacc9489c5499b7c551eac8399debba9863a20bcf7dabcff29131a39f9fa` |
| NFT Issuer から Alice | — | — | 24388 | 0.03108800 | alice · output 0 | [Phase 10](../phase-10-nft-verification.md) · `2fd53d930d14a7f0ca1e4c344079df40fe0662a2fc845ee87c484a436e23ee4c` |
| NFT Alice から Bob | — | — | 27013 | 0.03371300 | bob · output 0 | [Phase 10](../phase-10-nft-verification.md) · `708c662d22aa94a981cfcfa7f2c8d285fc00bfb0ac4e8024e4fa4d96e7319edf` |
| NFT Bob から Issuer | — | — | 27013 | 0.03371300 | issuer · output 0 | [Phase 10](../phase-10-nft-verification.md) · `2f175934aaba8defc86c6ee304767045a7c1c741f0975c4ba38440242be36e9a` |
| NFT 同一メタデータでの別発行 | — | — | 40925 | 0.04462500 | issuer · output 0 | [Phase 10](../phase-10-nft-verification.md) · `c499ed16bcee0d1935de4ae51fba022b38cd0a3627f2116d0e90dfbb853f1178` |
| Ticket A 発行 | — | — | 40527 | 0.04422700 | 1 KAS Ticket 担保 | [Phase 11](../phase-11-ticket-verification.md) · `48c32007592bfed064a1273dca4fcb6134b26ca69358908302607920bb5e1d8b` |
| Ticket A Bob へ移転 | — | — | 27013 | 0.03371300 | 1 KAS Ticket 担保 | [Phase 11](../phase-11-ticket-verification.md) · `e77b1727322e88e0e7a4d1c6995aeba0ead398327684b8e3464a28586325c22f` |
| Ticket A 利用 | — | — | 27013 | 0.03371300 | 1 KAS Ticket 担保 | [Phase 11](../phase-11-ticket-verification.md) · `b2c2f811bb3e2a9e0de8f333c452482f988b59f7986dcf305c3ffa1acb30d375` |
| Ticket B 別発行 | — | — | 40908 | 0.04460800 | 1 KAS Ticket 担保 | [Phase 11](../phase-11-ticket-verification.md) · `fdef83c1c8e2725e2970780057c1841ae50003e1ab7bedfe74df7563e5c25379` |
| Ticket C 別発行 | — | — | 41925 | 0.04562500 | 1 KAS Ticket 担保 | [Phase 11](../phase-11-ticket-verification.md) · `c1e6a822d50597d236bbd354e2b29b462b27950d8645df991d765c7406379e20` |
| Ticket C 競合で承認された利用 | — | — | 26943 | 0.03364300 | 1 KAS Ticket 担保 | [Phase 11](../phase-11-ticket-verification.md) · `84072dd405c074c6720640d12e67abfa9250c4e8d20a3e0c87348d17b5656b57` |
| Marketplace A 購入 Mint | — | — | 40187 | 0.04388700 | — | [Phase 12](../phase-12-marketplace-verification.md) · `6cc4313bc382404a315baf3af40bfe256aae91656b30ddedb345fd2697f4c07e` |
| Marketplace A 購入 Seller へ移転 | — | — | 30135 | 0.03683500 | — | [Phase 12](../phase-12-marketplace-verification.md) · `5e2aa07f8d51477429cba073a702d296e0ace319e66c33962949a90e696993be` |
| Marketplace A 購入 出品 | — | — | 31256 | 0.03795600 | — | [Phase 12](../phase-12-marketplace-verification.md) · `ab311bf58b6aed033fc2fd993e9ffdff63eb64d7cf3c8d23b5535b984f49ba6e` |
| Marketplace A 購入 Buyer 購入 | — | — | 39761 | 0.04646100 | — | [Phase 12](../phase-12-marketplace-verification.md) · `3be0275292df7fd462507fb3b460e909a833bc21e46f9646327f57063dd25de2` |
| Marketplace B 取消 Mint | — | — | 40257 | 0.04395700 | — | [Phase 12](../phase-12-marketplace-verification.md) · `e5d2fd16d23fff0807d53b37ab9aeb15085e4607b7c7b73dc8571ad3f65b9bd1` |
| Marketplace B 取消 Seller へ移転 | — | — | 28623 | 0.03532300 | — | [Phase 12](../phase-12-marketplace-verification.md) · `5723e0d648850e41740f02e0cefb9fdb2b2776700701cb74940286ae0f8c523f` |
| Marketplace B 取消 出品 | — | — | 39209 | 0.04590900 | — | [Phase 12](../phase-12-marketplace-verification.md) · `816efde1902d336f4fd70ea19939a78815740c95ba46624ff5fb38f8a4cc619f` |
| Marketplace B 取消 Seller 取消 | — | — | 39209 | 0.04590900 | — | [Phase 12](../phase-12-marketplace-verification.md) · `70b7232e3d9e7bb4831db0da810d6bc32f7297165ccb69a5aa81c497330b7ff9` |
| Marketplace C 競合 Mint | — | — | 40373 | 0.04407300 | — | [Phase 12](../phase-12-marketplace-verification.md) · `3b36281be6144b2431f45731c73b4f517d5c03930b529845e87d1bb07511f627` |
| Marketplace C 競合 Seller へ移転 | — | — | 26571 | 0.03327100 | — | [Phase 12](../phase-12-marketplace-verification.md) · `b38b9b232d1ee0ea8edf7e95fd1311e66b078fd11b9420589bd0e9e8b3c1a269` |
| Marketplace C 競合 出品 | — | — | 39209 | 0.04590900 | — | [Phase 12](../phase-12-marketplace-verification.md) · `5105d66185909657f99b30e13591f56591b8ad263ca9e2dc843c6ebb3ea7e927` |
| Marketplace C 競合 Buyer2 購入 | — | — | 41270 | 0.04797000 | — | [Phase 12](../phase-12-marketplace-verification.md) · `ed2f45db90b362072f4d1ef284bbeedf517778a3f2728597368fcf0827954ff6` |
| Atomic Swap KET/KAS | — | — | 39506 | 0.04620600 | — | [Phase 13](../phase-13-atomic-swap-verification.md) · `d620ab5fe5e8bd8f0d99024e55dcb9ed000594ae69f67e1e9b34f15cbf12ed3c` |
| Atomic Swap KET/KEU | — | — | 65927 | 0.07562700 | — | [Phase 13](../phase-13-atomic-swap-verification.md) · `3993288e4ee89f78dc7be397fb83f4d6629a3939129dbdb5a0c078370cc2aec4` |
| Orderbook A 出品 | — | — | 31256 | 0.03795600 | — | [Phase 14](../phase-14-orderbook-verification.md) · `76dfd807136010436696f9bc0e6761d82abd1e7aec6fecbb610adbd284bccf4b` |
| Orderbook A 全量約定 | — | — | 39861 | 0.04656100 | 100 KET / 50 KAS | [Phase 14](../phase-14-orderbook-verification.md) · `b92c481509a282e0f74ec242425fdcf309354805c03267bffa922963806e61d8` |
| Orderbook C 出品 | — | — | 38436 | 0.04513600 | — | [Phase 14](../phase-14-orderbook-verification.md) · `85f4d6e761b33858b9726bbde7e51fc1eedfadb82b73203a742875efcb042961` |
| Orderbook C 取消 | — | — | 38436 | 0.04513600 | — | [Phase 14](../phase-14-orderbook-verification.md) · `e6ff0060004a65add08a76263d5fc3b5bf2b6e30000787848fe1586b4659b199` |
| Orderbook D 出品 | — | — | 38433 | 0.04513300 | — | [Phase 14](../phase-14-orderbook-verification.md) · `433d0d66f17f65ffb119c44013e6242ad733766d1e7e78b5e26a39dfe8712f07` |
| Orderbook D 部分約定（残70） | — | — | 80218 | 0.08691800 | 30 KET / 15 KAS | [Phase 14](../phase-14-orderbook-verification.md) · `5bcea98266d9f6c5e6ea0ed8eabbb650ab3cb7ed8713338aa26ba2b34c89c247` |
| Orderbook D 部分約定（残50） | — | — | 80506 | 0.08720600 | 20 KET / 10 KAS | [Phase 14](../phase-14-orderbook-verification.md) · `4c6c7c2be253782a4a1dc4013ecb5b24508ef85b654b34a905a716dd2be10ac1` |
| Orderbook D 残量約定 | — | — | 39878 | 0.04657800 | 50 KET / 25 KAS | [Phase 14](../phase-14-orderbook-verification.md) · `5b1e9c315ffaac6d45b56e2073dce0a024bd8ec3fde4d7b2eb966f6256aadc27` |
| Orderbook E 出品 | — | — | 38433 | 0.04513300 | — | [Phase 14](../phase-14-orderbook-verification.md) · `bac89db30aef4f7819038ecee9343ea69af28952d4e10864539914334c026df8` |
| Orderbook E 買い手同士の勝者 | — | — | 39506 | 0.04620600 | 100 KET / 50 KAS | [Phase 14](../phase-14-orderbook-verification.md) · `04e630a86e3ed08d5e7709a72795b2461d8b87f4fbb0b699ae3ddc000c051159` |
| Orderbook F 出品 | — | — | 38436 | 0.04513600 | — | [Phase 14](../phase-14-orderbook-verification.md) · `c2dd6b86bec3ccedaf6a0c8489af774210f5602fff6cd926d1dc3752e895c794` |
| Orderbook F 約定と取消の勝者 | — | — | 38436 | 0.04513600 | — | [Phase 14](../phase-14-orderbook-verification.md) · `22e8b903a14e1c6ba0453fcbb28eecada41ddd4e66bf032560f7789602fd319b` |
| AMM mint | — | — | 41783 | 0.04548300 | — (KET / KAS) | [Phase 15](../phase-15-amm-verification.md) · `060cb813251933015bc351dd319b6226ad9b4270d2a7de5fcdfe18e0fd04da58` |
| AMM initialize | — | — | 42204 | 0.04890400 | 1000 / 10.00000000 (KET / KAS) | [Phase 15](../phase-15-amm-verification.md) · `f8492188ecf34a2fe3867175354283d5059d6eb98754f3af475669a728323967` |
| AMM buy | — | — | 40540 | 0.04724000 | 910 / 11.00000000 (KET / KAS) | [Phase 15](../phase-15-amm-verification.md) · `5b190a2ab33f308b1250522a7713a06d5638cc8059317f5c1a81385edb2b0f4f` |
| AMM sell | — | — | 4172 | 0.01387200 | 1000 / 10.01000000 (KET / KAS) | [Phase 15](../phase-15-amm-verification.md) · `7dc347caa1b51530693e23e2e163f617b9fadfb29905e3c481d0f6164ee13705` |
| AMM sequential | — | — | 40543 | 0.04724300 | 910 / 11.01000000 (KET / KAS) | [Phase 15](../phase-15-amm-verification.md) · `5e38c1948c109cf6cf07ffe10f2e8ed4004cf774a331e607ca8e35a095196857` |
| AMM race | — | — | 42571 | 0.04927100 | 835 / 12.01000000 (KET / KAS) | [Phase 15](../phase-15-amm-verification.md) · `22fa034b165ab474eb61e1651181012f65bd0ef88bc92178d21aaec12f1f29d6` |
| DAO A 初期状態 0 / 0 Active | — | — | 40187 | 0.04388700 | 1 KAS 状態担保 | [Phase 16](../phase-16-dao-verification.md) · `3dd42ff2e2d8045020c3eb25c6a1b101e7282cdba7f0cd65ffd4bbdf9d01f6fe` |
| DAO A Alice YES 1 / 0 Active | — | — | 30135 | 0.03683500 | 1 KAS 状態担保 | [Phase 16](../phase-16-dao-verification.md) · `e9a21d24c1261ff6421f40fbe5fbd6746ba23525cdb623675a2342223744885c` |
| DAO A Bob YES 2 / 0 Active | — | — | 30088 | 0.03678800 | 1 KAS 状態担保 | [Phase 16](../phase-16-dao-verification.md) · `f690bdc69d3c42932ef4f152d401b0141613b970b6061cacb1f3be7fe1808076` |
| DAO A Carol YES 3 / 0 Approved | — | — | 30045 | 0.03674500 | 1 KAS 状態担保 | [Phase 16](../phase-16-dao-verification.md) · `0aae214867490123319736d518b6398d867e57388c1f825e05b8b6b9aad80086` |
| DAO B 初期状態 0 / 0 Active | — | — | 40263 | 0.04396300 | 1 KAS 状態担保 | [Phase 16](../phase-16-dao-verification.md) · `74437dd3c0702b73f36a3d0db8f4e6a1177352c7b3b7a64264aa17bd882af756` |
| DAO B Alice NO 0 / 1 Active | — | — | 28504 | 0.03520400 | 1 KAS 状態担保 | [Phase 16](../phase-16-dao-verification.md) · `07ee545f826ddd163bc8c48651f22eb83bda40b99a78ea2acdc3db63f64704db` |
| DAO B Bob NO 0 / 2 Rejected | — | — | 28445 | 0.03514500 | 1 KAS 状態担保 | [Phase 16](../phase-16-dao-verification.md) · `becc899a9f228702768ad15c130bd265a416ddcf0f07dca5dc0be377eb246593` |
| DAO C 初期状態 0 / 0 Active | — | — | 40389 | 0.04408900 | 1 KAS 状態担保 | [Phase 16](../phase-16-dao-verification.md) · `7bcb9fc89486b71a11797d29051e6f97a4485140c1a676ad7b8df4317429c35f` |
| DAO C 同一メンバーの競合 0 / 1 Active | — | — | 20864 | 0.02756400 | 1 KAS 状態担保 | [Phase 16](../phase-16-dao-verification.md) · `72f915de872763ad98aa72cda0f1d31b836cbc7d6e33f0f311486c6a8ac51ba5` |
| DAO C 異なるメンバーの競合 1 / 1 Active | — | — | 20739 | 0.02743900 | 1 KAS 状態担保 | [Phase 16](../phase-16-dao-verification.md) · `a026399c466ae7e1e86b44f354fd135e22d8b4ccac416dcff549fb62a2c09421` |
| DAO C 最新状態から再構築 2 / 1 Active | — | — | 26326 | 0.03302600 | 1 KAS 状態担保 | [Phase 16](../phase-16-dao-verification.md) · `05a5db9f1d87de4810f5679ae7adbd63f4e93d4dcaea0102dfc4b9f1e41376ea` |

Crowdfunding は達成例で計100 KAS、返金例で30・50 KASを個別返金しました。Marketplace の購入は NFT 出力と Seller への100 KAS を含みます。Atomic Swap の KET/KAS 実測例では100 KET と50 KASを交換しました。それぞれの取引条件は証跡を参照してください。

## オフチェーン測定

Phase 17 ラボの ML-DSA-44 署名は2,420 B、SLH-DSA-SHA2-128s は7,856 B、合成 Script の BLAKE3 プローブは58 B。これらは on-chain 取引の Mass、手数料、実行時間とは別の値です。[Phase 17](../phase-17-post-quantum-vault-verification.md)

## Phase 20 Native Payment Suite

| Micropayment | 入力 / 出力 | SDK mass | 手数料 KAS | Fee / Payment | Node |
| --- | --- | ---: | ---: | ---: | --- |
| 1 KAS | 1 / 2 | 10,206 | 0.002036 | 0.2036% | 固定入力で構築のみ |
| 0.2 KAS | 1 / 2 | 50,037 | 0.002036 | 1.0180% | 固定入力で承認 |
| 0.5 KAS | 1 / 2 | 20,101 | 0.002036 | 0.4072% | 0.2 KAS 送信後の新入力で承認 |
| 0.1 KAS 以下の7候補 | — | — | — | — | SDK storage mass 上限で拒否、未送信 |

固定入力は 7.488702 KAS の通常 UTXO です。0.2 KAS は今回の送信試験で承認された最少額です。これらは SDK の集約 mass で、Compute と Storage の内訳は計測していません。[Phase 20 測定条件と TXID](../phase-20-payment-suite-verification.md)

## Phase 21 Subscription

| 取引 | SDK mass | 手数料 KAS |
|---|---:|---:|
| 手動請求の初回 / 更新 | 5,034 / 5,042 | 各 0.002036 |
| 3期事前払い | 2,036 | 0.002036 |
| Covenant A deposit | 7,113 | 0.010813 |
| Covenant A 2回目 | 16,253 | 0.022953 |
| Covenant A 最終支払い | 1,693 | 0.008393 |

Covenant 初期元本は6 KAS、各支払は2 KAS。固定返金先・元本を Script が拘束し、手数料は別入力から支払います。Script サイズ、競合、全取引の実測は検証記録を参照してください。[Phase 21](../phase-21-subscription-verification.md)

## Phase 22 Advanced Native Orderbook

| 経路 | SDK mass | 手数料 KAS | 条件 |
|---|---:|---:|---|
| Sell 作成 | 24,519 | 0.031219 | 20 KET |
| Sell 部分約定 | 77,377 | 0.084077 | 5 / 20 KET |
| Buy 作成 | 5,549 | 0.009249 | 15 KET、8.6 KASをロック |
| Cross Match | 34,669 | 0.100000 | 15 KET / 7.5 KAS、2入力 / 3出力 |
| Buy 取消 | 46,260 | 0.100000 | 6.1 KAS全額返却、2入力 / 2出力 |

Phase 14 の全量と部分約定は数量・費用と取引形状が異なります。Storage Mass と Compute Mass の内訳は記録していません。[Phase 22](../phase-22-advanced-orderbook-verification.md)

## Phase 23 Advanced Native AMM

初期化・双方向 Swap・LP 追加・部分および全回収の入力数、出力数、Script 長、mass、ネットワーク手数料は [Phase 23 実測](../phase-23-advanced-amm-verification.md) に記録します。Phase 15 と Phase 23 は支出 Script、入力構成、Reserve、fee estimate が異なります。

## Phase 24 Native Oracle

署名レポート、Script サイズ、初期化・更新・Consumer 決済・回収の mass、入出力数、ネットワーク手数料と承認観測時間を [Phase 24 検証記録](../phase-24-oracle-verification.md) に記録します。

## Phase 25 Native Lending

融資成立・追加・返済・期限後処分・Oracle 評価の mass、Script サイズ、fee、担保と債務を [Phase 25 検証](../phase-25-lending-verification.md) に記録します。

## Phase 26 Native Stablecoin

Genesis、担保付き発行、移転、部分焼却、全額焼却・回収の mass とネットワーク手数料を [検証記録](../phase-26-stablecoin-verification.md) に記録します。

## Phase 27 DAO Treasury

Genesis、入金、提案、投票、実行、全額終了と carrier 返却の SDK mass と手数料は [検証記録](../phase-27-treasury-verification.md) に記録します。

- Phase 28 は Recovery Covenant の bytecode、Genesis・Deposit・Payment・Request・Cancel・Finalize・Close の SDK mass と実手数料を記録します。オフチェーン承認に独立した取引はありません。[計測](../phase-28-recovery-verification.md)

- Phase 29 は Salt／hash の固定長、Script サイズ、入力予算、取引 mass と手数料を記録します。[計測](../phase-29-privacy-verification.md)

- Phase 30 は Genesis、ゲーム内更新、Oracle 同時消費、終端と回収の SDK mass・手数料・compute budget を記録します。[計測](../phase-30-games-verification.md)

- Phase 31 の実 Devnet mass・手数料と、既存 PQ Lab の7回のオフチェーン測定を分けて掲載。[計測](../phase-31-cryptography-verification.md)
