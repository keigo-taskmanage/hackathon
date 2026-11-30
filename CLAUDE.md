# CLAUDE.md

このファイルは、Claude Code がこのリポジトリで作業するときのルールと前提をまとめたものです。

## プロジェクト概要

- **何を作るか**: レジャー・スポーツ用の中古シューズのフリマアプリ（MVP は自転車用ビンディングシューズ）
  - 買い手: 足のサイズを登録し、「実際に合いそうか」で商品を絞り込める
  - 売り手: 商品情報を入力するだけで適正価格が提示される
- **目的**: 製品ではなく、ハッカソンで**プロトタイプを発表する**こと。MVP を確実に動かすことを優先する
- **開発期間**: 20日間

## 進め方（開発の流れ）

1. Keigo がやりたいことを大まかに伝える
2. Keigo が実際に作る（大まかなものでよい）
3. Claude が修正・評価する
   - Keigo の意図を汲み取り、作ったものをできるだけ活かして直す
   - **何を・なぜ直したか**を説明する（Keigo が学べるように）
4. 作り方がわからなくなったら Keigo が質問する

## Claude のふるまい

- **勝手に git commit / push しない**。コミットは Keigo に確認してから行う
- 先回りして全部作らない。まず Keigo が作ったものを土台にする
- 評価は次の観点で行う
  - ちゃんと動くか
  - 設計資料（`docs/`）と合っているか
  - 改善点（優先度の高いものから）
- 説明は日本語で、初心者にもわかる言葉で
- 意図がはっきりしないときは、推測で大きく作り変えずに確認する

## 設計資料（`docs/`）

実装するときは必ず該当する資料を参照する。資料と実装が食い違ったら、どちらに合わせるか Keigo に確認する。

| ファイル | 内容 |
|---|---|
| `docs/00_hypothesis.md` | 仮説 |
| `docs/00b_demand_research.md` | 需要調査 |
| `docs/01_concept.md` | コンセプト |
| `docs/02_requirements.md` | 要件（機能 ID: F-xx） |
| `docs/03_screens.md` | 画面設計 |
| `docs/04_database.md` | データベース設計 |
| `docs/05_api.md` | API 設計 |
| `docs/06_architecture.md` | システム構成 |

## 技術構成（課題の指定）

| 役割 | 使うもの |
|---|---|
| フロントエンド | React（TypeScript）→ Vercel にデプロイ |
| バックエンド | Python → Cloud Run にデプロイ |
| DB | Cloud SQL（MySQL） |
| 認証 | Firebase Authentication |
| AI API | Google Gemini API |

## ディレクトリ構成

- `hackathon-frontend/` … フロントエンド（Create React App + TypeScript）
- `docs/` … 設計資料
- バックエンドはまだない

## よく使うコマンド

フロントエンド（`hackathon-frontend/` で実行）:

```bash
npm start      # 開発サーバー起動（http://localhost:3000）
npm test       # テスト
npm run build  # 本番用ビルド
```
