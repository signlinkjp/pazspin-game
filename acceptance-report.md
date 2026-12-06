# PAZSPIN v0.2.3 受入確認レポート

対象: `attachments/2026-12-06/PAZSPIN-v0.2.3-source-054804f095fd4884ae0040ef2b746b6d.zip`
（gzip/tar。中身は `dist/` のみの静的 Web ゲーム）
確認日: 2026-12-06 / 確認者: 相方（自動点検）

## 1. 受け取ったもの

| 項目 | 実際 |
|---|---|
| 形式 | **SwiftUI/Capacitor 等の iOS プロジェクトは無し**。`index.html` + ES モジュール + アセットのみ（`dist/` 62 ファイル、15.5MB） |
| ゲーム | 6×6 マッチ3＋スロット（3リール）。`config.json` で盤面・配当・タイミングを定義 |
| 3D | `three.module.min.js`（r160, 670KB, ローカル同梱）＋ `world.js` の手続き生成キャラ 14 体。`assets/world/models/*.json` を fetch |
| 音 | BGM 3曲（m4a）＋効果音 26種（wav）。すべてローカル、外部参照 0 件 |
| 通信 | なし（`fetch` は `config.json` と 3D モデル JSON のみ、`XMLHttpRequest`/`WebSocket` 0 件） |
| 保存 | `localStorage` 5キー（設定・進行・ベスト・図鑑） |
| テスト | **同梱テストは無し**（`tests/`、`package.json` なし） |
| アイコン | **同梱なし**（トモアキさん支給のロゴ画像を 1024 に変換して採用） |
| CI | **`.github/workflows/` なし** |

### 気づいた不一致（動作に影響なし）

- `dist/config.json` の `version` は **`0.2.2`**、画面フッターと `<title>` は **v0.2.3**。`config.version` はコードから参照されていないため表示・動作に影響はない。版はアプリ側も 0.2.3 とした。

## 2. iOS 化で必要だったこと

WKWebView がバンドル内のファイルを `file://` で開くと、**`fetch()` が使えず、`import` による ES モジュール解決もできない**。そのため `tools/build-bundle.py` で、ゲームを書き換えずに次の形へ変換している（`web/` → `Pazspin/www/`）。

- 6 モジュール（three / world-data / world-collection / engine / world / intro / app）を 1 本のインライン `type="module"` に統合（import/export を解決）
- `fetch('./config.json')` と `fetch('./assets/world/models/*.json')` を、埋め込んだ JSON を返す小さな shim で処理
- `import('./world.js')`（3D ワールドの遅延読み込み）を統合済みモジュール参照へ置換
- `style.css` と `assets/` はそのままコピー

ゲーム本体（`engine.js` / `world*.js` / `config.json`）は ZIP のまま無改変。

## 3. 追加した演出（トモアキさん指示 #55393）

`web/intro.js`（新規）＋ `web/style.css` 末尾 ＋ `web/app.js` 末尾の呼び出し 1 行。

- 7 体のパズピーが左右・奥から走り込み → そろって「ぴょん」→ 順番に **P A Z S P I N** の文字（白フチのステッカー風、色はロゴ準拠：青/緑/ピンク/赤/紫/黄/水色）へ変化
- 文字の下に **★ PUZZLE SPIN ★**（星がまたたく）
- 実測 約 1.9 秒（初回フレームから終了まで 2.0〜2.6 秒）。**タップで即スキップ**、設定「演出を軽減」ON または `prefers-reduced-motion` では 0.3〜0.9 秒でタイトル表示のみ
- ホーム画面は演出の裏に描画済みで、フェードアウトで自然に繋がる

## 4. アイコン（指示 #55404）

支給画像（1254×1254 JPEG）→ 1024×1024。四隅の黒を**行ごとの白ラン検出**で白 `#FFFFFF` に置換し、アンチエイリアスの灰色帯も白へ溶かした（残存する角の最小輝度 252/255）。**透過なし RGB**。

`docs/screens/00-icon.png`（512px 縮小）と `Pazspin/Assets.xcassets/AppIcon.appiconset/AppIcon.png`（1024px）。

## 5. ブラウザ検証

実ブラウザ（Playwright Chromium 1255 / SwiftShader）で `Pazspin/www/index.html` を直接開いて確認。
**file://** は WKWebView と同じ「バンドル内ファイル」条件での確認。

- HTTP 配信: **35 項目 PASS / 0 FAIL**
- `file://`: **37 項目 PASS / 0 FAIL**、コンソールエラー 0・失敗リクエスト 0
- 画面サイズ: 390×844 / 844×390 / 320×568 / 375×667 で横スクロールなし

主な確認項目:

| 分類 | 内容 |
|---|---|
| 起動 | オープニング表示 → 自動終了（約2秒）/ タップスキップ / 演出軽減で短縮 / 終了後ホーム操作可 |
| ゲーム | 36 マス描画、実際に交換して連鎖（例「連鎖 4! · SPIN +1」）、スコア加算、残り時間カウントダウン |
| 設定 | 6 項目、英語切替（New game）、文字サイズ大 |
| ヘルプ | 配点表 8 行、特殊パズピー 6 枚 |
| 3D | ワールド表示（14 体 / 解放 8）、図鑑 14 枚、ワールドから戻る |
| 結果 | 残り 1 秒のセーブデータから再開 → GAME OVER、もう一度でリスタート |
| アセット | 画像（768×512 / 1312×1199）、音（sfx/bgm）読み込み OK、config とモデル JSON の埋め込み確認 |

スクリーンショット: `docs/screens/`（01 オープニング完成 / 02 ホーム / 03 プレイ / 04 3D ワールド / 05 設定）

## 6. ビルド（GitHub Actions）

Run **47590117330**（`signing=manual` / `upload=no` / `build_number=1`）: **success 56s**

| 項目 | 結果 |
|---|---|
| 配布証明書 | `53773c008698b5245914a7264d8ada293a6e9396ca63fba0de9908b275635183`（= Apple Distribution 9NQH4S4YRU の p12。**再利用のみ、新規作成・失効なし**） |
| プロファイル | `PAZSPIN App Store CI` / UUID `d80a9e46-01f4-4400-9f20-cd19411deedb` が `embedded.mobileprovision` に一致 |
| IPA | `Pazspin.ipa` 15MB（`app-store-connect` メソッドで書き出し） |
| Bundle | `jp.signlink.Pazspin` / 表示名 `パズスピ` / **0.2.3 (1)** / iOS 17.0〜 / iPhone のみ |
| 暗号化 | `ITSAppUsesNonExemptEncryption = false` |
| 中身 | IPA 内 `www/index.html` の SHA-256 `2902777…e85106` が `release-approved.sha256` と一致（＝検証したゲームそのもの） |
| アイコン | `AppIcon60x60@2x.png` ほかを actool が生成・同梱 |

### 既知の注意

- CI の `tools/build-bundle.py --check` は、macOS ランナー上で **byte 一致しない**（警告のみで続行）。原因は `web/assets/world/models/` に `A.json` と `a.json` のような**大文字小文字だけが違うファイル名**があり、case-insensitive な macOS のファイルシステムでは同時に存在できないため。**アプリに同梱される `Pazspin/www/index.html` は Linux で生成済みで 14 体ぶんすべて埋め込み済み**なので、アプリの動作には影響しない。macOS 上で再生成すると 7 体ぶんが欠けるので、再生成は Linux/CI で行うこと。

## 7. 残り（トモアキさんの操作1つ）

App Store Connect で新規アプリを登録 → その後 `upload=yes` で TestFlight へ。
登録項目は `README.md` と報告に記載の 6 項目。
