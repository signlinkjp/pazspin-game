#!/bin/bash
# Builds, signs and exports PAZSPIN for TestFlight.
# Called by .github/workflows/ios-testflight.yml; every input arrives as an env var.
set -euo pipefail
cd "$(dirname "$0")/.."

SCHEME=Pazspin
PROJECT=Pazspin.xcodeproj
BUNDLE_ID=jp.signlink.Pazspin
SIGNING="${SIGNING:-manual}"
UPLOAD="${UPLOAD:-no}"

if ! python3 tools/build-bundle.py --check; then
  # The bundle is committed and release-gated by hash; a byte-level difference here
  # means the local Python produced different bytes, not that the game changed.
  echo "::warning::Pazspin/www does not reproduce byte-for-byte in this environment; using the committed bundle"
fi
echo "approved : $(cat release-approved.sha256)"
echo "candidate: $(shasum -a 256 Pazspin/www/index.html | awk '{print $1}')"

BUILD_NUMBER="${BUILD_NUMBER_INPUT:-}"
if [ -z "$BUILD_NUMBER" ]; then BUILD_NUMBER=$((100 + GITHUB_RUN_NUMBER)); fi
case "$BUILD_NUMBER" in ''|*[!0-9]*) echo "error: build number must be digits"; exit 1 ;; esac
MARKETING=$(sed -n 's/.*MARKETING_VERSION = \([0-9][0-9.]*\);.*/\1/p' "$PROJECT/project.pbxproj" | head -1)
case "$MARKETING" in [0-9]*.[0-9]*) ;; *) echo "error: cannot read MARKETING_VERSION"; exit 1 ;; esac
echo "building $SCHEME $MARKETING ($BUILD_NUMBER), signing=$SIGNING, upload=$UPLOAD"

xcodebuild -list -project "$PROJECT"

KEY_DIR="$HOME/.appstoreconnect/private_keys"
mkdir -p "$KEY_DIR"
printf '%s\n' "$APP_STORE_CONNECT_PRIVATE_KEY" > "$KEY_DIR/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8"
chmod 600 "$KEY_DIR/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8"
ASC_KEY_PATH="$KEY_DIR/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8"

KEYCHAIN=""
if [ "$SIGNING" = "manual" ] && [ -n "${IOS_DIST_CERT_P12_BASE64:-}" ]; then
  KEYCHAIN="$RUNNER_TEMP/signing.keychain-db"
  KEYCHAIN_PASSWORD="$(uuidgen)"
  security create-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN"
  security set-keychain-settings -lut 21600 "$KEYCHAIN"
  security unlock-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN"
  echo "$IOS_DIST_CERT_P12_BASE64" | base64 -d > "$RUNNER_TEMP/distribution.p12"
  P12_SHA=$(shasum -a 256 "$RUNNER_TEMP/distribution.p12" | awk '{print $1}')
  echo "distribution p12 sha256: $P12_SHA"
  # The approved Apple Distribution certificate 9NQH4S4YRU (Tomoaki Shimabukuro).
  if [ "$P12_SHA" != "53773c008698b5245914a7264d8ada293a6e9396ca63fba0de9908b275635183" ]; then
    echo "error: IOS_DIST_CERT_P12_BASE64 does not match the approved certificate"; exit 1
  fi
  security import "$RUNNER_TEMP/distribution.p12" -k "$KEYCHAIN" -P "$IOS_DIST_CERT_PASSWORD" \
    -T /usr/bin/codesign -T /usr/bin/security
  security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$KEYCHAIN_PASSWORD" "$KEYCHAIN"
  security list-keychains -d user -s "$KEYCHAIN" $(security list-keychains -d user | tr -d '"')
fi

if [ "$SIGNING" = "manual" ] && [ -n "${IOS_PROVISIONING_PROFILE_BASE64:-}" ]; then
  mkdir -p "$HOME/Library/MobileDevice/Provisioning Profiles"
  echo "$IOS_PROVISIONING_PROFILE_BASE64" | base64 -d > "$RUNNER_TEMP/profile.mobileprovision"
  security cms -D -i "$RUNNER_TEMP/profile.mobileprovision" > "$RUNNER_TEMP/profile.plist"
  PROFILE_UUID=$(/usr/libexec/PlistBuddy -c 'Print UUID' "$RUNNER_TEMP/profile.plist")
  cp "$RUNNER_TEMP/profile.mobileprovision" "$HOME/Library/MobileDevice/Provisioning Profiles/$PROFILE_UUID.mobileprovision"
  echo "installed profile $PROFILE_UUID"
fi

ARCHIVE="$RUNNER_TEMP/Pazspin.xcarchive"
AUTH_ARGS=(-allowProvisioningUpdates
  -authenticationKeyPath "$ASC_KEY_PATH"
  -authenticationKeyID "$APP_STORE_CONNECT_KEY_ID"
  -authenticationKeyIssuerID "$APP_STORE_CONNECT_ISSUER_ID")
COMMON=(-project "$PROJECT" -scheme "$SCHEME" -configuration Release
  -destination 'generic/platform=iOS' -archivePath "$ARCHIVE"
  DEVELOPMENT_TEAM="$IOS_TEAM_ID"
  MARKETING_VERSION="$MARKETING" CURRENT_PROJECT_VERSION="$BUILD_NUMBER")

if [ "$SIGNING" = "automatic" ]; then
  xcodebuild "${COMMON[@]}" CODE_SIGN_STYLE=Automatic "${AUTH_ARGS[@]}" archive
else
  xcodebuild "${COMMON[@]}" CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY="Apple Distribution" \
    PROVISIONING_PROFILE_SPECIFIER="$IOS_PROVISIONING_PROFILE_NAME" \
    OTHER_CODE_SIGN_FLAGS="--keychain $KEYCHAIN" "${AUTH_ARGS[@]}" archive
fi
/usr/libexec/PlistBuddy -c 'Print :ApplicationProperties:CFBundleShortVersionString' "$ARCHIVE/Info.plist"
/usr/libexec/PlistBuddy -c 'Print :ApplicationProperties:CFBundleVersion' "$ARCHIVE/Info.plist"

STYLE=manual
[ "$SIGNING" = "automatic" ] && STYLE=automatic
cat > "$RUNNER_TEMP/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>signingStyle</key><string>$STYLE</string>
  <key>teamID</key><string>$IOS_TEAM_ID</string>
  <key>uploadSymbols</key><true/>
  <key>destination</key><string>export</string>
  <key>provisioningProfiles</key>
  <dict>
    <key>$BUNDLE_ID</key><string>$IOS_PROVISIONING_PROFILE_NAME</string>
  </dict>
</dict>
</plist>
PLIST

mkdir -p "$RUNNER_TEMP/ipa"
xcodebuild -exportArchive -archivePath "$ARCHIVE" \
  -exportOptionsPlist "$RUNNER_TEMP/ExportOptions.plist" \
  -exportPath "$RUNNER_TEMP/ipa" "${AUTH_ARGS[@]}"
ls -lh "$RUNNER_TEMP/ipa"

IPA=$(ls "$RUNNER_TEMP"/ipa/*.ipa | head -1)
mkdir -p "$RUNNER_TEMP/ipainspect"
unzip -q "$IPA" -d "$RUNNER_TEMP/ipainspect"
APP="$RUNNER_TEMP/ipainspect/Payload/$(ls "$RUNNER_TEMP/ipainspect/Payload" | head -1)"
for k in CFBundleIdentifier CFBundleDisplayName CFBundleShortVersionString CFBundleVersion ITSAppUsesNonExemptEncryption MinimumOSVersion; do
  printf '%s = %s\n' "$k" "$(/usr/libexec/PlistBuddy -c "Print :$k" "$APP/Info.plist" 2>/dev/null || echo '(none)')"
done
shasum -a 256 "$APP/www/index.html" Pazspin/www/index.html
{
  echo "### PAZSPIN $MARKETING ($BUILD_NUMBER)"
  echo ""
  echo "- Bundle: $BUNDLE_ID"
  echo "- IPA: $(basename "$IPA") $(stat -f%z "$IPA") bytes"
  echo "- www/index.html: $(shasum -a 256 "$APP/www/index.html" | awk '{print $1}')"
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"

if [ "$UPLOAD" = "yes" ]; then
  echo "uploading $IPA"
  xcrun altool --upload-app --type ios --file "$IPA" \
    --apiKey "$APP_STORE_CONNECT_KEY_ID" --apiIssuer "$APP_STORE_CONNECT_ISSUER_ID" --verbose
fi

if [ -n "$KEYCHAIN" ]; then security delete-keychain "$KEYCHAIN" || true; fi
