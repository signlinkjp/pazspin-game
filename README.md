# PAZSPIN!!（パズスピ‼️）— iOS

`PAZSPIN-v0.2.4-source` を TestFlight に載せるための iOS ラッパーと、トモアキさんの
追加指示（オープニング演出・アイコン差し替え）を反映したリポジトリ。

## 中身

| 場所 | 役割 |
|---|---|
| `web/` | ゲーム本体のソース。ZIP の `dist/` をそのまま置き、`intro.js`（オープニング）と `style.css` の追記だけを足している。 |
| `tools/build-bundle.py` | `web/` → `Pazspin/www/`。iOS の WKWebView は `file://` の `fetch` と ES モジュール解決ができないため、同じゲームを 1 本のインライン `type="module"` にまとめ、`config.json` と 3D モデル JSON を埋め込み、`fetch` を差し替える。ゲームのロジックは書き換えない。 |
| `Pazspin/www/` | 上記の生成物（コミット対象）。iOS に同梱されるのはこれ。 |
| `Pazspin/PazspinApp.swift` | SwiftUI + WKWebView。バンドル内の `www/index.html` だけを読み、外部へは通信しない。 |
| `Pazspin/Assets.xcassets` | アプリアイコン 1024×1024（`AppIcon.png`）。 |
| `tools/release-gate.sh` | Release ビルド時に `release-approved.sha256` と `Pazspin/www/index.html` のハッシュ、版表記（`PAZSPIN v0.2.4`）が一致しないと止める。 |
| `tests/browser-ui-check.py` | v0.2.4 同梱テストの移植（`dist/` → `web/`、`intro.js` は無効化して読み込み、Chromium は `/usr/bin/chromium` が無ければ Playwright 同梱を使う）。 |
| `.github/workflows/ios-testflight.yml` | GitHub Actions で archive → 署名済み IPA →（任意で）TestFlight へ。 |

## 版

- MARKETING_VERSION `0.2.9` / Build 3（Build 2 は `0.2.4`、Build 1 は `0.2.3`）
- Bundle ID `jp.signlink.Pazspin` / Team `TGBNH8WJV6`
- 表示名 `パズスピ`（アプリ内の表記は `パズスピ‼️`）
- iPhone 専用 / iOS 17.0〜 / 縦横対応
- `ITSAppUsesNonExemptEncryption = NO`（通信なし・独自暗号なし）

## v0.2.9 の取り込み（Build 3 / 初回審査提出）

`gh-pages` `1832b39`（v0.2.9 rev4）を `web/` へそのまま反映した（`diff -rq` 差分0）。
詳細は `docs/v0.2.9-acceptance.md`。

1. **盤面5種**を ACE / JACK / QUEEN / KING / PURPIN（紫・記号 `P`）に統一し、JOKER はリール専用へ。
2. **PURPIN**（旧 CROWN）: 王冠を外した紫のキャラ、得点は 3,000（得点のみ）。リールは 31 コマ中 5 つ。
3. **当選演出**: `slot-presentation.js` を追加し、当選カード・ビーム・紙吹雪を表示（確認モーダルなし）。
4. **設定に「バイブレーション」**を追加。iOS では `pazspinHaptic` ブリッジで `UIImpactFeedbackGenerator` を鳴らす。
5. **ホーム設定ボタン**を追加、YOKOPY/TATEPY は白、STICKPY は黄、SEVEN は赤。
6. スティッピーは「タップしたブロックの種類に変身」、ジョーピーは 2 タップのまま（同じ特殊を再タップで解除）。

`tools/build-bundle.py` は `slot-presentation` の追加と、`?v=6` 付き import の解決に対応した。

## 連鎖アニメーション改修（`feat/smooth-chain-and-glow-line`）

2026-12-21・トモアキさん依頼「連鎖のカクカクを無くして、揃ったブロックの色のラインが光って走る設計に」への対応。
ゲームロジックは変えず、`web/app.js` の連鎖演出と `web/style.css` だけを改修。

- 波ごとの DOM 全再構築をやめ、36 タイルをその場更新。光の走査（`clip-path`＋ヘッド）→通過したブロックが色に光って弾ける→WAAPI の落下（既存タイルは下へ、新規は盤面上から）→間を置かず次の波。
- マッチした直線ランごとに、シンボルカラー（A 青・J 緑・Q ピンク・K 茶・P 紫）の光のラインが端から端へ走る（光の玉＋残光グロー）。
- 「演出を軽減」時は走査・落下なしの短い静的な色付き輪郭のみ。
- 検証: `tests/cascade-animation-check.py`（24 checks / 0 failed）、`verify-ios-bundle.py` 60 checks（file:/HTTP）、連鎖中 60fps（p95 16.8ms）。詳細は `docs/cascade-animation.md`。
- `release-approved.sha256` は未更新（承認後に `b02eb68ceb6ea4118526bc3cf17dc2f9066018ab05eeb8ceeb7104be9b063134` へ更新する）。

## v0.2.4 の取り込み（v0.2.3 からの差分）

ZIP（`PAZSPIN-v0.2.4-source-7ff00718f2714f99b91321d47be878b2.zip`、実体は ZIP）の
`dist/` を `web/` に反映した。ゲーム側の変更は次のとおり。

1. **AUTO を単一ボタンに集約**: 新規開始・続きからは AUTO ON。手動スピンボタンは廃止。
2. **数字と盤面の大型化**: 残り時間・保留を大きくし、盤面とスロットを左右 5px 程度まで拡幅。
3. **設定「直近の連鎖を表示」を追加**（保存対応）。OFF でも高さを確保し、盤面・スロットの座標は不変。
4. **表示領域の分離**: スロット当たりはスロット内、連鎖・操作案内は盤面下の固定ストリップ。連鎖中の得点も表示。
5. **ドラッグ操作**: ドラッグ制限の設定を削除。離した指に最も近いマスを採用（盤面外はキャンセル）、閾値 12px→7px、盤面単位の pointer capture。
6. **ジョーピー**: 本体 → 通常ブロックの 2 タップで同種類を全消去（選択画面なし、キャンセルで未消費）。
7. **消去系特殊の範囲発光を 500ms 延長**（演出を軽減では延長なし）。

`engine.js` / `world*.js` / `world-data.js` / `three.module.min.js` / アセット類は
v0.2.3 と同一（バイト一致）。`config.json` の `version` だけが `0.2.2` → `0.2.4` に変わった。

### iOS 側で維持したもの（Build 1 の追加分）

1. **オープニング演出**（`web/intro.js` + `style.css` 末尾）: v0.2.4 には含まれないため、そのまま維持。
   7 体のパズピーが走り込み、順に「P A Z S P I N」へ変わる（約 1.9 秒、タップでスキップ、「演出を軽減」で短縮）。
2. **アイコン**: 四隅の黒を白 `#FFFFFF` に置き換えた 1024×1024 / RGB（透過なし）。変更なし。
3. `web/app.js` の先頭 `import` と末尾の `playIntro()` 呼び出し（各 1 行）。

ゲーム本体のロジックには手を入れていない。

## ビルド

```
python3 tools/build-bundle.py          # web/ -> Pazspin/www（コミットする）
python3 tools/build-bundle.py --check  # 生成物が最新かだけ確認
sh tools/release-gate.sh               # 承認ハッシュと版表記の確認（Release ビルドでも走る）
```

CI は GitHub Actions → `iOS TestFlight` → Run workflow。
`signing=manual` / `build_number`（空なら run+100）/ `upload=no`（既定）で、
まず署名済み IPA ができることを確認する。`upload=yes` で TestFlight に載る。

## 検証

`Pazspin/www/index.html` を実ブラウザ（Playwright Chromium 1255 / SwiftShader）で
HTTP 配信と `file://`（= WKWebView と同じバンドル条件）の両方から開いて確認。

- HTTP 配信: **64 項目 PASS / 0 FAIL**、コンソールエラー 0
- `file://`: **66 項目 PASS / 0 FAIL**、コンソールエラー 0
- v0.2.4 同梱テスト（`tests/browser-ui-check.py`）: 全項目 PASS
- 画面: 320×568 / 375×667 / 393×852 / 430×932 と横向き 844×390 で横スクロールなし、
  盤面・スロットが幅を使用、連鎖ドックが画面内

画面は `docs/screens/`（v0.2.4 で撮り直し）、詳細は `docs/v0.2.4-acceptance.md`。

> `web/assets/world/models/` には `A.json` と `a.json` のように大文字小文字だけが違う
> ファイル名があるため、case-insensitive な macOS 上で `tools/build-bundle.py` を
> 実行すると 7 体ぶんのモデルが欠ける。**再生成は Linux/CI で行うこと**（コミット済みの
> `Pazspin/www` は 14 体すべて入っている）。

## App Store Connect 登録

| 項目 | 値 |
|---|---|
| プラットフォーム | iOS |
| 名前 | `PAZSPIN!!`（候補: パズスピ‼️） |
| プライマリ言語 | 日本語 |
| バンドルID | `jp.signlink.Pazspin` |
| SKU | `PAZSPIN001` |
| ユーザアクセス | フルアクセス |
| App ID | `6843568342` |
| 内部グループ | `PAZSPIN!! 内部`（`hasAccessToAllBuilds`） |

Actions → `iOS TestFlight` → Run workflow（`signing=manual` / `upload=yes` / ビルド番号 2）。
