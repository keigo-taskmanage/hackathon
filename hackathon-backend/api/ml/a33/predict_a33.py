"""A-33 予測価格の計算（②b-2 価格予測、2026-12-11）。設計は docs/07b_ml_price.md の 6章。

back 2.4 はこのファイルと同じフォルダの3つのファイルをバックエンドに写して使う:
  - price_model.json … 学習した LightGBM の木（LightGBM の dump_model の形）。Python の標準の機能だけで読む
  - a33_config.json  … 単語の一覧・日本語→英語の対応表・状態の割合の表など
  - model_map.csv    … アプリのモデル（brands.name, model_code）→ 学習で使ったモデルの名前

新しいライブラリは要らない（json・csv・re・math・unicodedata だけ）。

使い方:
    predictor = PricePredictor('/path/to/a33')        # 起動時に1回だけ
    yen = predictor.predict(brand_name='adidas', model_code='B75806', retail_price_jpy=15950,
                            condition_rank='B', item_name='Samba OG ホワイト/ブラック', color='ホワイト/ブラック')
    # 「その他」（model_id が null）のときは brand_name・model_code・retail_price_jpy を None にする
"""
import csv
import json
import math
import os
import re
import unicodedata

_TOKEN_RE = re.compile(r'[a-z0-9]+')


def tokenize(text, ja_to_en, token_norm):
    """商品名・色の文字 → 英語の単語の集まり（学習のときも同じ関数を使う）。
    全角を半角にし、小文字にし、日本語の言葉は対応表で英語に置きかえる（長い言葉から先に）。"""
    if not text:
        return set()
    t = unicodedata.normalize('NFKC', str(text)).lower()
    for ja, en in ja_to_en:
        if ja in t:
            t = t.replace(ja, f' {en} ')
    return {token_norm.get(w, w) for w in _TOKEN_RE.findall(t)}


def _go_left(node, x):
    """LightGBM の木の分かれ目で、左へ進むか"""
    v = x[node['split_feature']]
    if node['decision_type'] == '==':  # カテゴリ: threshold は '1||3||5' の形
        cats = node.get('_cats')
        if cats is None:
            cats = node['_cats'] = {int(c) for c in str(node['threshold']).split('||')}
        return (not math.isnan(v)) and v >= 0 and int(v) in cats
    missing = node.get('missing_type', 'None')
    if (missing == 'NaN' and math.isnan(v)) or (missing == 'Zero' and v == 0.0):
        return node['default_left']
    if math.isnan(v):
        v = 0.0
    return v <= node['threshold']


def _predict_tree(node, x):
    while 'leaf_value' not in node:
        node = node['left_child'] if _go_left(node, x) else node['right_child']
    return node['leaf_value']


class PricePredictor:
    def __init__(self, folder):
        with open(os.path.join(folder, 'a33_config.json'), encoding='utf-8') as f:
            self.cfg = json.load(f)
        with open(os.path.join(folder, 'price_model.json'), encoding='utf-8') as f:
            self.trees = [t['tree_structure'] for t in json.load(f)['tree_info']]
        self.model_map = {}
        with open(os.path.join(folder, 'model_map.csv'), encoding='utf-8') as f:
            for r in csv.DictReader(f):
                self.model_map[(r['brand'].strip().lower(), r['model_code'].strip().upper())] = r['model_key']
        c = self.cfg
        self.ja_to_en = sorted(c['ja_to_en'].items(), key=lambda kv: -len(kv[0]))
        self.vocab_index = {w: i for i, w in enumerate(c['vocab'])}
        self.model_keys = {k: i for i, k in enumerate(c['model_keys'])}
        self.brands = {b: i for i, b in enumerate(c['brands'])}

    # ---- 学習したモデル（LightGBM）で出品価格（ドル）を出す ----
    def _features(self, model_key, brand, rank, words):
        c = self.cfg
        x = [0.0] * (3 + len(c['vocab']))
        x[0] = float(self.model_keys.get(model_key, self.model_keys['other']))
        x[1] = float(self.brands.get(brand, self.brands['other']))
        x[2] = float(c['cond_to_num'][rank])
        for w in words:
            i = self.vocab_index.get(w)
            if i is not None:
                x[3 + i] = 1.0
        return x

    def predict_usd(self, model_key, brand, rank, words):
        x = self._features(model_key, brand, rank, words)
        log_price = sum(_predict_tree(t, x) for t in self.trees)
        return math.exp(log_price)

    # ---- A-33 の手順（07b 6章） ----
    def predict_detail(self, brand_name=None, model_code=None, retail_price_jpy=None,
                       condition_rank=None, item_name=None, color=None):
        c = self.cfg
        rank = condition_rank if condition_rank in c['cond_to_num'] else c['default_rank']
        brand_l = brand_name.strip().lower() if brand_name else None
        brand = c['brand_norm'].get(brand_l, 'other') if brand_l else 'other'
        key = self.model_map.get((brand_l, model_code.strip().upper())) if brand_l and model_code else None
        words = tokenize(f'{item_name or ""} {color or ""}', self.ja_to_en, c['token_norm'])
        retail = retail_price_jpy if retail_price_jpy and retail_price_jpy > 0 else None

        if key in c['learned_keys']:
            # ① 学習に入っているモデル: 学習したモデルの予測 × 150 円。定価があれば定価で頭打ち
            yen = self.predict_usd(key, brand, rank, words) * c['usd_to_jpy']
            method = 'model'
            if retail is not None and yen > retail:
                yen, method = retail, 'model_capped'
        elif retail is not None:
            # ② 学習にない（件数が少ない）モデルで、定価がある: 定価 × 状態の割合（5c）
            yen = retail * c['ratio_by_rank'][rank]
            method = 'ratio'
        else:
            # ③ 定価がないモデル（A-37 で足したものなど）・④「その他」: 「その他のモデル」として学習したモデルで予測
            yen = self.predict_usd('other', brand, rank, words) * c['usd_to_jpy']
            method = 'model_other'

        step = c['round_yen']
        yen = max(c['min_yen'], int(yen / step + 0.5) * step)  # 100 円単位に四捨五入
        return {'predicted_price': yen, 'method': method, 'model_key': key, 'condition_rank': rank}

    def predict(self, **kwargs):
        return self.predict_detail(**kwargs)['predicted_price']
