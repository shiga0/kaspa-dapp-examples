# 02 Build a Counter

課題 01 までを終え、通常送金と釣銭を確認してから進みます。Genesis で count 0 を作り、Increment が旧 UTXO を消費し、同じ Covenant ID の後継に次の値を保存します。

`counter.sil` の learner guard を編集します。ヒントは旧 count の範囲、delta の許容範囲、加算後の上限の順に考えることです。マーカー外の署名チェック、元本検証、後継検証、Close は固定です。ABI を確認し、3 KAS の Genesis、Unexpected successor の拒否、Increment で count 1、Close、Sweep の順に進みます。

正常な更新の承認後、Close の前に Dashboard で次の UTXO と Covenant ID を確認します。Close の支払いは元の所有者に固定され、手数料は追加の入力から支払います。[完成済みリファレンス](../../../examples/scaffold/templates/counter.sil)
