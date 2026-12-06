# PAZSPIN!!（パズスピ‼️）— iOS

`PAZSPIN-v0.2.3-source` を TestFlight に載せるための iOS ラッパーと、トモアキさんの
追加指示（オープニング演出・アイコン差し替え）を反映したリポジトリ。

## 中身

| 場所 | 役割 |
|---|---|
| `web/` | ゲーム本体のソース。ZIP の `dist/` をそのまま置き、`intro.js`（オープニング）と `style.css` の追記だけを足している。 |
| `tools/build-bundle.py` | `web/` → `Pazspin/www/`。iOS の WKWebView は `file://` の `fetch` と ES モジュール解決ができないため、同じゲームを 1 本のインライン `type="module"` にまとめ、`config.json` と 3D モデル JSON を埋め込み、`fetch` を差し替える。ゲームのロジックは書き換えない。 |
| `Pazspin/www/` | 上記の生成物（コミット対象）。iOS に同梱されるのはこれ。 |
| `Pazspin/PazspinApp.swift` | SwiftUI + WKWebView。バンドル内の `www/index.html` だけを読み、外部へは通信しない。 |
| `Pazspin/Assets.xcassets` | アプリアイコン 1024×1024（`AppIcon.png`）。 |
| `tools/release-gate.sh` | Release ビルド時に `release-approved.sha256` と `Pazspin/www/index.html` のハッシュが一致しないと止める。 |
| `.github/workflows/ios-testflight.yml` | GitHub Actions で archive → 署名済み IPA → （任意で）TestFlight へ。 |

## 版

- MARKETING_VERSION `0.2.3` / 初回 Build 1
- Bundle ID `jp.signlink.Pazspin` / Team `TGBNH8WJV6`
- 表示名 `パズスピ`（アプリ内の表記は `パズスピ‼️`）
- iPhone 専用 / iOS 17.0〜 / 縦横対応
- `ITSAppUsesNonExemptEncryption = NO`（通信なし・独自暗号なし）

## v0.2.3 からの差分

1. **オープニング演出**（`web/intro.js` + `style.css` 末尾）: 7 体のパズピーが左右・奥から
   走り込み、ぴょんと並び、順に「P A Z S P I N」の文字へ変わる。下に「★ PUZZLE SPIN ★」。
   約 1.9 秒で終わり、タップで即スキップ、設定の「演出を軽減」ON なら 0.3 秒で表示。
   ホーム画面は演出の裏に用意済みなので、フェードでそのまま繋がる。
2. **アイコン**: トモアキさんのロゴ画像の四隅の黒を白 `#FFFFFF` に置き換え、
   アンチエイリアスの境界も白に溶かした 1024×1024 / RGB（透過なし）。
3. `web/app.js` の末尾に `playIntro()` の呼び出しを 1 行追加（`intro.js` を import）。

ゲーム本体のロジック（`engine.js` / `world*.js`）と `config.json` は ZIP のまま。

## ビルド

```
python3 tools/build-bundle.py          # web/ -> Pazspin/www（コミットする）
python3 tools/build-bundle.py --check  # 生成物が最新かだけ確認
```

CI は GitHub Actions → `iOS TestFlight` → Run workflow。
`signing=manual` / `build_number`（空なら run+100）/ `upload=no`（既定）で、
まず署名済み IPA ができることを確認する。ASC にアプリレコードを作ったあと
`upload=yes` で TestFlight に載せる。

## 検証

`Pazspin/www/index.html` を実ブラウザ（Chromium 390×844 / 844×390 / 320×568 / 375×667）で
`file://` から直接開いて確認済み（HTTP 35 項目・file:// 37 項目すべて PASS）。
CI Run 47590117330 で署名済み IPA まで確認済み。画面は `docs/screens/`、
詳細は `acceptance-report.md`。

> `web/assets/world/models/` には `A.json` と `a.json` のように大文字小文字だけが違う
> ファイル名があるため、case-insensitive な macOS 上で `tools/build-bundle.py` を
> 実行すると 7 体ぶんのモデルが欠ける。**再生成は Linux/CI で行うこと**（コミット済みの
> `Pazspin/www` は 14 体すべて入っている）。

## App Store Connect 登録（トモアキさんの操作）

| 項目 | 値 |
|---|---|
| プラットフォーム | iOS |
| 名前 | `PAZSPIN!!`（候補: パズスピ‼️） |
| プライマリ言語 | 日本語 |
| バンドルID | `jp.signlink.Pazspin` |
| SKU | `PAZSPIN001` |
| ユーザアクセス | フルアクセス |

登録後、Actions → `iOS TestFlight` → Run workflow（`signing=manual` / `upload=yes` / ビルド番号 1）。
