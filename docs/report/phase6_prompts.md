# Phase 6（機械学習の組み込み）各チャットへの指示文

> 作成: 2026-12-12 01:33（② 設計相談）
> 作業の一覧は `docs/08_progress.md` の **2i 章**、進め方の決まりは **3c 章**。
> 下の「```」の中身を、そのまま各チャットに貼る。

## 貼る順番

1. **Keigo**: 6-0（docs を main に入れる）。これが終わるまで、ほかのチャットは始めない
2. **すぐ始める**（互いに待たない）:
   - ① CLAUDE.md 編集
   - ②b 全体・②b-1・②b-3
   - back 共通・back 2.4・back 2.1・back 2.7・back 2.4b
   - front 共通・front S-13・front S-09
3. **あとから始める**:
   - front S-01（back 2.7 が本番に出てから）
   - back 2.3（手が空いたら）
   - front S-12（6-15・6-16 が見えてきたら）
4. **Keigo**: 写真を集める（6-19・6-21）

---

## 0. Keigo がやること（6-0）

`/home/keigo/hackathon` で、docs だけをコミットします。ほかにも登録済みの変更（`hasimoto.png` の削除、`.claude/docs-check/back-2.3.md`）があるので、**最後の `-- docs/` を必ず付ける**こと。

```bash
cd /home/keigo/hackathon && git add docs/ && git commit -m "docs: 2周目と Phase 6（機械学習の組み込み）の決定" -- docs/
```

```bash
git push origin hackathon-backend
```

そのあと、次の URL から main への PR を作り、main に入れます。

https://github.com/keigo-taskmanage/hackathon/compare/main...hackathon-backend

- hackathon-backend への push で Cloud Run も更新されます。今回はバックのコードは変わりません
- 5-7 の手順ファイル（e922411）は、もう push 済みです

---

## 1. ① CLAUDE.md 編集チャットへ

```
【CLAUDE.md 編集チャットへ】（設計相談から、2026-12-12）
- 何が困っているか:
  発表まで約12時間で、機械学習3つをアプリに入れる。12ほどのチャットが同時に動くので、今の CLAUDE.md だとぶつかるところがある。
  1. 状態の判定（A-32・A-38、OpenAI）を作る back のチャットが CLAUDE.md にない。
  2. back のチャットはみんな /home/keigo/hackathon（hackathon-backend）を同時に使う。git stash・reset・add . などで、ほかのチャットの作りかけを消すおそれがある。
  3. 機械学習の受け渡し物を、バックのどこに写すかが決まっていない。
  4. ②b-1 が、状態の判定の受け渡し物を置く場所がない（ml/ は ②b-2 の担当）。
- 提案（中身は docs/08_progress.md 3c 章・2i 章、docs/05_api.md 1.2・1.8）:
  a. 3.6 の back チャットの一覧に、次の行を足す。
     「back 2.4b AI | A-32, A-38（05 の 2.4b、ファイルは ai.py） | ―」
     back 2.4 の API は「A-31, A-33〜A-37」にする。
  b. 3.6「共通ファイルと担当の分け方」に、次の行を足す。
     「api/ml/<API名>/（機械学習の受け渡し物） | その API のチャット（a33 は back 2.4、a38 は back 2.4b） | hackathon-data/ml/deliver/<API名>/ からそのまま写す。中身は手で直さない」
  c. 3.5 front の「共通ファイル」に、次の行を足す。
     「src/api/ai.ts（A-32・A-38） | front 共通 | 使うだけ」
     「listings.ts は自分の関数のすぐ下に足す（ファイルの最後に足さない）」
  d. 3.4b の ②b-1 の書く場所に ml/deliver/a38/ を足す。
     「ml/deliver/<API名>/ は、その受け渡し物を作るチャットが書く（a33 は ②b-2、a38 は ②b-1）」
  e. 6章に「同じ作業フォルダで同時に動くとき（back）」を足す。
     - git stash・checkout -- ・restore・reset・commit -a・add .・add -A を使わない
     - git add は自分の担当ファイルを名前で指定する
     - push は Keigo が行う
     - 手元の API（port 8000）は1つだけ動かす。動いていれば止めない
  f. 6章に「締め切り」を足す。
     - 発表の3時間前で新しい機能を止め、バグ直しだけにする
     - 発表の2時間前からはデモの準備
```

---

## 2. ②b 機械学習 全体へ

```
このチャットは「②b 機械学習 全体」です。CLAUDE.md に従って docs 確認をしてから、次をやってください。

設計相談からの連絡（2026-12-12）:
- 状態の判定（07a）をアプリに入れることになった。Colab で Gemini で試した「履き口の写真を見せて 1〜4 を答えさせる」方法を、OpenAI に移す（02 の ML-04・F-17、05 の A-38）。学習はしないので、課題の教師ありには数えない（教師ありは価格予測のまま）。
- 07_ml.md で直してほしいところ:
  1. 0章の表: 状態予測を「Should。A-38（OpenAI）でアプリに入れる」にする
  2. 1章の図と 3章 H-1: 1段目の出力は A-38 の condition_rank。画面で売り手が直した値が A-33 に入る
  3. 3章: 受け渡しの置き場所の決まりを足す。ml/deliver/<API名>/ は、作るチャットが書く（a33 = ②b-2、a38 = ②b-1）。CLAUDE.md の書き換えは ① に頼んでいる
  4. 5章: OPEN-M5 を解決にする（OpenAI で判定する）
- 作業の一覧は docs/08_progress.md の 2i 章。②b-1 は 6-4、②b-3 は 6-9。2つの進み具合を見て、受け渡しの形（07_ml.md 3章）とずれていないか確かめてください。
```

---

## 3. ②b-1 状態予測へ（6-4）

```
このチャットは「②b-1 状態予測」です。CLAUDE.md に従って docs 確認をしてから、docs/08_progress.md 2i の 6-4 をやってください。

やること（Keigo の決定、2026-12-12）:
- 状態の判定は OpenAI で行う。Colab の hakiguti_gemini.py と同じやり方（判定のしかたの文 → 1〜4 と理由を JSON で返させる）を、OpenAI の API に移す。
- 同じ写真（hakiguti の 153 枚）で正解率を確かめる。
  - zero（文だけ）と few（見本4枚）を比べる。評価の仕方は 07a の「Gemini で直接判定する」と同じ
  - モデル名は OpenAI の画像を読めるモデルから選ぶ
  - 手元で動かすときのキーは環境変数 OPENAI_API_KEY（Keigo が入れる）。キーはファイルに書かない
- アプリ（A-38、back 2.4b）に渡すものを /home/keigo/hackathon-data/ml/deliver/a38/ に置く:
  - prompt.md … 判定のしかたの文（そのまま OpenAI に渡す）
  - config.json … モデル名・温度・画像の detail・few を使うか・返す JSON の形・level→condition_rank の対応（1→A・2→B・3→C・4→D）
  - few を使うなら、見本の写真（4枚まで。1枚 200KB くらいまでに縮める）
  - README.md … back が呼ぶときの手順（送る形・返る形・失敗したとき）
- 返す形は docs/05_api.md の A-38 に合わせる（level 1〜4 か null、reason は日本語 100 文字まで）。
  - 履き口が写っていない写真は level を null にする
- 07a を更新する（結果・選んだやり方・OPEN-M5 の解決）。
- ml/deliver/a38/ に書いてよいことは CLAUDE.md に入れる途中（① に依頼済み）。Keigo の指示として書いてよい。
- 時間の目安: 2時間以内に deliver を置く。正解率が低くても、まず置いて報告する（アプリでは売り手が直せるため）。
```

---

## 4. ②b-3 グループ分けへ（6-9）

```
このチャットは「②b-3 グループ分け」です。CLAUDE.md に従って docs 確認をしてから、docs/08_progress.md 2i の 6-9 をやってください。

- clusters.csv・cluster_weights.csv を作り、/home/keigo/hackathon-data/ml/grouping/out/ に置く。形は 07_ml.md 3章 H-3 のとおり。
- OPEN-M13（weight の計算）と OPEN-M14（MerRec の 33 種類とアプリの 36 モデルの対応）は、案を決めて 07c に書いてから進める。迷うところは、1つ案を選んで報告で伝える。
- 大事な決まり:
  - 街歩きの 36 モデルのどれも、少なくとも 1 つのグループに weight を持つようにする（どの普段の靴でもおすすめが出るように）
  - グループの name は画面に出る（例:「Samba・Gazelle 系」）。50 文字まで
  - brand・model_code は hackathon-backend/migrations/data/models_town.csv の値に合わせる。2026-12-11 に型番 9 件が変わったので、hackathon-data/models_town.csv ではなくこちらを見る
- 時間の目安: 2時間以内に CSV を置き、Keigo に報告する（back 共通が DB に入れる 6-10 が待っている）。
```

---

## 5. back 共通へ（6-5 → 6-10 → 6-20）

```
このチャットは「back 共通」です。CLAUDE.md に従って docs 確認をしてから、docs/08_progress.md 2i の 6-5 → 6-10 → 6-20 の順にやってください。進め方は 3c 章（同じフォルダで back のチャットが同時に動く）。

- 6-5: requirements.txt に openai を足す。.env.example に OPENAI_API_KEY= を足す（値は空。説明は 06 の4章）。
  - これを先に終わらせてコミットする（back 2.4b が待っている）
  - Cloud Run にはキーがもう入っている（06）
- 6-10: ②b-3 の /home/keigo/hackathon-data/ml/grouping/out/clusters.csv・cluster_weights.csv を migrations/data/ に写し、手順ファイルで model_clusters・model_cluster_weights に入れる。
  - brand・model_code で shoe_models を探す（07_ml.md H-3）
  - 見つからない行があれば止めて報告する
  - CSV が届くまでは、先に 6-20 の準備をしてよい
- 6-20: Keigo がバケットの models/ に入れた画像の URL を、手順ファイルで shoe_models.image_url に入れる（04 の shoe_models）。
  - 入れるのは街歩きの 36 モデル（id 21〜56）
  - URL は https://storage.googleapis.com/<バケット名>/models/<ブランド>_<型番>.jpg（ブランドは adidas・nike・asics・newbalance）
  - 一覧は /home/keigo/hackathon-data/photos/models/model_images.csv（Keigo が作る）
  - 画像がまだないモデルは NULL のまま
- 手順ファイルを作るのは back 共通だけ（ほかのチャットは作らない）。
```

---

## 6. back 2.4 出品へ（6-1 → 6-16）

```
このチャットは「back 2.4 出品」です。CLAUDE.md に従って docs 確認をしてから、docs/08_progress.md 2i の 6-1 → 6-16 の順にやってください。進め方は 3c 章（同じフォルダで back のチャットが同時に動く。git stash・add . などは使わない）。

- 6-1: A-33 を学習したモデルに入れ替える（docs/05 の A-33、07b の6章、07_ml.md の H-2）。
  - /home/keigo/hackathon-data/ml/deliver/a33/ の4つのファイルを hackathon-backend/api/ml/a33/ にそのまま写す
  - 中身は直さない。predict_a33.py は import できる形にするため、置き場所だけ変えてよい
  - 新しいライブラリは要らない
  - PricePredictor は起動時に1回だけ読む
  - model_id から shoe_models（model_code・retail_price_jpy）と brands.name を取って predict に渡す。「その他」は None
  - A-33〜A-35 に item_name・color を足す（05 の A-34 の文字の長さの上限）
  - 確かめる:
    - 36 モデルのいくつか × 状態 A〜D で、curl で円が返る
    - 「その他」・商品名なしでも 200
- 6-16: A-37 新しいモデルを足す（05 の A-37、04 の shoe_models）。
  - is_verified は DB の初期値が true なので、A-37 で足すときは false を明示して書く（back 共通の報告）
- A-32 は作らない（新しい back 2.4b の担当になった。05 の 2.4b）。
```

---

## 7. back 2.4b AI へ（新しいチャット。6-6 → 6-15）

```
このチャットは「back 2.4b AI」です（2026-12-12 に新しく作った。CLAUDE.md への追加は ① に頼んでいる途中なので、ここに書いた範囲で動いてください）。
docs 確認（.claude/docs-check/back-2.4b.md を作る）をしてから、docs/08_progress.md 2i の 6-6 → 6-15 の順にやってください。進め方は 3c 章（同じフォルダで back のチャットが同時に動く。git stash・add . などは使わない）。

- 読むもの:
  - CLAUDE.md
  - docs/05_api.md（0〜1章。特に 1.2 AI、2.4b、2.8、3章の A-31/A-32・A-38）
  - docs/06_architecture.md（3章・4章）
  - docs/02_requirements.md（F-17・F-20・F-21）
  - docs/07_ml.md（3章 H-1）
- 書くファイル:
  - api/routers/ai.py・api/services/ai.py（新しく作る）
  - api/schemas.py（A-32・A-38 の型だけ。2.4b の見出しで足す）
  - api/main.py の V1_ROUTERS に1件
  - api/ml/a38/
- 6-6: A-38 状態の判定（POST /listings/condition-prediction）。
  - ②b-1 が /home/keigo/hackathon-data/ml/deliver/a38/ に置く判定の文・設定を api/ml/a38/ にそのまま写して使う
  - 届くまでは、05 の A-38 の形で、仮の文で作っておいてよい
  - OpenAI のキーは環境変数 OPENAI_API_KEY（.env に Keigo が入れる。コード・ログに書かない）
  - openai ライブラリは back 共通が requirements.txt に足す（6-5）
  - 送られた URL が自分のバケットの URL か確かめる（05 の 1.2）
  - 20 秒で返らなければ 503 AI_UNAVAILABLE
- 6-15: A-32 タグの読み取り（05 の A-31/A-32）。同じ ai.py に作る。
- 確かめる:
  - バケットに上げた履き口の写真の URL を curl で送り、level・condition_rank・reason が返る
  - ほかの URL は 400、トークンなしは 401
```

---

## 8. back 2.1 会員・足の情報へ（6-11）

```
このチャットは「back 2.1 会員・足の情報」です。CLAUDE.md に従って docs 確認をしてから、docs/08_progress.md 2i の 6-11 をやってください。進め方は 3c 章（同じフォルダで back のチャットが同時に動く。git stash・add . などは使わない）。

- A-05・A-06 に普段の靴の model_id（null 可）・model_name を足す（05 の A-01〜A-07、04 の reference_shoes。列は 5-2 で本番にある）。
- A-61 のおすすめは、普段の靴の model_id でグループを決める。なので、model_id が保存されることが大事。
```

---

## 9. back 2.7 機械学習へ（6-12）

```
このチャットは「back 2.7 機械学習」です。CLAUDE.md に従って docs 確認をしてから、docs/08_progress.md 2i の 6-12 をやってください。進め方は 3c 章（同じフォルダで back のチャットが同時に動く。git stash・add . などは使わない）。

- A-61 GET /recommendations を作る（05 の A-61、04 の model_clusters・model_cluster_weights、07_ml.md H-3）。
  - ファイルは api/routers・services・repositories の recommendations.py
  - schemas.py は A-61 の型だけ
  - main.py の V1_ROUTERS に1件足す
- グループのデータ（6-10）と普段の靴の model_id（6-11）は、まだ入っていないことがある。
  - 手元の DB に仮のグループを手で入れて確かめてよい（手順ファイルは作らない）
  - 確かめ終わったら消す
- 「合うサイズ」（is_my_fit）は A-21 と同じ判定。back 2.3 の関数を import して使う（コピーしない）。
```

---

## 10. back 2.3 検索・閲覧へ（6-3、手が空いたら）

```
このチャットは「back 2.3 検索・閲覧」です。CLAUDE.md に従って docs 確認をしてから、docs/08_progress.md 2i の 6-3 をやってください。進め方は 3c 章。

- A-23 に item_name・color・is_model_verified を足す（05 の A-23、5-9）。列は 5-7 で本番にある。
```

---

## 11. front 共通へ（6-7）

```
このチャットは「front 共通」です。CLAUDE.md に従って docs 確認をしてから、docs/08_progress.md 2i の 6-7 をやってください。

- 始める前に、自分のブランチに origin/main を取り込む（git merge origin/main）。
- src/api/ai.ts を新しく作る（05 の 1.8・2.4b・2.8・3章 A-32・A-38）。
  - recognizeSizeTag（A-32）と predictCondition（A-38）の関数と、型（TagRecognitionRequest/Response・ConditionPredictionRequest/Response）を書く
  - apiFetch を使う
  - 503 AI_UNAVAILABLE は ApiError のまま投げる（画面側で手で選ぶ形に戻す）
- 小さい作業なので、できたらすぐ PR で main に入れる（S-13・S-09・S-12 が使う）。
```

---

## 12. front S-13 出品：詳細入力へ（6-2 → 6-8）

```
このチャットは「front S-13 出品：詳細入力」です。CLAUDE.md に従って docs 確認をしてから、docs/08_progress.md 2i の 6-2 → 6-8 の順にやってください。

- 始める前に git merge origin/main（front デザインが main に入っている。見た目は docs/11_design.md に合わせる）。
- 6-2: 商品名・色の欄を足す（03 の S-13、05 の A-33〜A-35）。
  - 部品 ListingForm に足すので、S-15（編集）にも出る
  - 予測価格の A-33 に item_name・color も送る
  - 色は S-12 から state.color が来れば最初に入れる
  - listings.ts は自分の関数のすぐ下に書き足す（S-12 も同じファイルを触る）
- 6-8: 履き口の写真の欄を足す（03 の S-13、05 の A-38）。
  - 選ぶと A-31 で送り、続けて predictCondition（front 共通が作る src/api/ai.ts）で判定し、状態を選んだ形にする
  - 「AI の判定: B（理由）」を出し、売り手が選び直せるようにする
  - 判定できない・503 のときは手で選ぶ
  - この写真は出品の写真の1枚に数える
  - S-15 では判定しない
- ai.ts が main に入るまでは 6-2 を先に進める。
```

---

## 13. front S-09 足の情報へ（6-13 → 6-18）

```
このチャットは「front S-09 足の情報」です。CLAUDE.md に従って docs 確認をしてから、docs/08_progress.md 2i の 6-13 → 6-18 の順にやってください。

- 始める前に git merge origin/main（front デザインが main に入っている。見た目は docs/11_design.md に合わせる）。
- 6-13: 普段の靴にモデルの選択を足す（03 の S-09、05 の A-05・A-06・A-12）。
  - ブランドを選ぶ → そのブランドのモデル（A-12）から選ぶ。「一覧にない」も選べる
  - ブランドは adidas・NIKE・asics・New Balance を含む4つ以上
  - A-06 に model_id を送る
  - ホームのおすすめ（A-61）は、この model_id でグループを決める
- 6-18: タグの写真から普段の靴を読み取る（03 の S-09、05 の A-32。recognizeSizeTag は src/api/ai.ts）。
  - 写真は保存しない
  - 優先は B。6-13 を先に main に入れる
```

---

## 14. front S-01 ホームへ（6-14。back 2.7 が本番に出てから）

```
このチャットは「front S-01 ホーム」です。CLAUDE.md に従って docs 確認をしてから、docs/08_progress.md 2i の 6-14 をやってください。

- 始める前に git merge origin/main（front デザインが main に入っている）。
- まだ main に入っていない「出品する」ボタン（e07c651）があれば、先に main に入れる。
- 「あなたへのおすすめ」を足す（03 の S-01、05 の A-61。関数は src/api/recommendations.ts に getRecommendations を新しく作る）。
  - ログインしていて cluster_id があるときだけ出す。グループの名前も出す
  - items が空のとき・未ログインのときは、この欄を出さない
  - カードは今の検索結果のカードに合わせ、押すと S-04 へ
```

---

## 15. front S-12 出品：モデル選択へ（6-17。B）

```
このチャットは「front S-12 出品：モデル選択」です。CLAUDE.md に従って docs 確認をしてから、docs/08_progress.md 2i の 6-17 をやってください。優先は B（発表の3時間前までに main に入らなければやめる）。

- 始める前に git merge origin/main。
- タグの写真を A-31 で送ったあと、recognizeSizeTag（src/api/ai.ts）で読み取る（03 の S-12、05 の A-32・A-37）。
  - model_id があればそのモデルを選んだ形にする
  - なければ「新しいモデルとして登録する」（A-37。createModel は listings.ts の自分の関数のすぐ下に足す）
  - S-13 へ size_label・color を渡す
- 503・読めないときは、今までどおり手で選ぶ。
```

---

## 16. front S-13 へ（6-8 の続き。2026-12-12）

```
6-2 は main に入りました。続けて 6-8 をお願いします。
08 の 2i の 6-8、03 の S-13「履き口の写真」、05 の A-38 を読んでください（5章の docs 確認から）。
- 履き口の写真を A-31 で上げたら、A-38 を呼び、状態に condition_rank を最初に入れる。「AI の判定: B（理由）」を出す
- 売り手は状態を変えられる。503・判定できない（null）のときは、売り手が選ぶ
- ai.ts の predictCondition（front 共通）を使う。S-15 では判定しない
終わったら、本番の A-38 で確かめて報告してください。
```

## 17. front S-09 へ（6-18。B）

```
6-13 は終わっています。続けて 6-18（優先 B）をお願いします。
08 の 2i の 6-18、03 の S-09、05 の A-32 を読んでください（5章の docs 確認から）。
- 普段の靴を、タグの写真から読み取って入れる（ai.ts の recognizeSizeTag を使う）
- 読み取った値は最初に入れるだけ。会員が直せる。503 のときは手で選ぶ
発表の 3 時間前までに main に入らなければ、入れずに止めます。
```

## 18. back 共通へ（6-23 デモの出品）

```
6-23 をお願いします。08 の 2i の 6-23 と 3c 章「デモの出品」、docs/report/demo_listings.csv を読んでください（5章の docs 確認から）。
手順ファイル（Alembic）で、demo_listings.csv の 19 件を listings・listing_images（・売れた 1 件は orders）に入れてください。
- 会員はニックネームで探す: アカウント 1 =「（ニックネーム）」、2 =「（ニックネーム）」、3 =「（ニックネーム）」
  見つからないとき（手元の DB）は何も入れず、エラーにしない
- 写真の URL: https://storage.googleapis.com/uttc-c10-watanabe-keigo-48adca-images/listings/demo/<no>/{01,02,heel,tag}.jpg
- size_cm はサイズ表から写す。サイズ表にないサイズがあれば、入れずに報告
- predicted_price は A-33 と同じ計算で入れる（できなければ NULL）。created_at は数日に散らす
- downgrade で、写真の URL が listings/demo/ の出品と orders を消す
手元で upgrade → downgrade → upgrade を確かめてから、Keigo に push を頼んでください。
```
