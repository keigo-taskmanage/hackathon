# git 操作メモ

## 基本の3ステップ（変更を GitHub に送るまで）

```bash
git add .                     # ① 変更を「次のコミットに入れるもの」に登録する
git commit -m "変更の説明"     # ② 登録した変更を1つの記録（コミット）として保存する（まだ自分のPCの中だけ）
git push                      # ③ コミットをリモート（GitHub）に送る
```

イメージ: **荷物を箱に入れる（add）→ 箱に封をしてラベルを貼る（commit）→ 発送する（push）**

### ポイント
- `git add .` の `.` は「**今いるフォルダ以下すべて**」という意味。サブフォルダの変更も含まれる
  - リポジトリ直下（`~/hackathon`）で実行すれば全部が対象になる
  - 特定のファイルだけなら `git add CLAUDE.md` のようにファイル名を指定する
- `add` しただけではまだ記録されない。`commit` して初めて記録になる
- `commit` しただけでは GitHub には届かない。`push` して初めて届く
- `-m` を付けないと、メッセージ入力用のエディタが開く（慣れないうちは `-m` を付けるのがおすすめ）

## 状態を確認するコマンド（困ったらまずこれ）

```bash
git status          # 何が変わっているか、何が add 済みかを見る
git diff            # まだ add していない変更の中身を見る
git diff --staged   # add 済みの変更の中身を見る
git log --oneline   # これまでのコミットの一覧を見る
```

`git status` の見方:
- `Changes to be committed`（緑）… add 済み。次の commit に入る
- `Changes not staged for commit`（赤）… 変更したけど add していない
- `Untracked files`（赤）… git がまだ一度も管理していない新しいファイル

## よくある「しまった」

```bash
git restore --staged <ファイル>   # add を取り消す（変更そのものは残る）
git restore <ファイル>            # ファイルの変更を捨てて元に戻す（⚠ 元に戻せない）
git commit --amend -m "新しい説明" # 直前のコミットのメッセージを直す（push 前だけ）
```

## 最新を取ってくる

```bash
git pull   # リモート（GitHub）の最新の変更を自分のPCに取り込む
```
