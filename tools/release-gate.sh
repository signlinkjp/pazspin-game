#!/bin/sh
# Stops a Release build that does not match the reviewed web bundle.
# Regenerating Pazspin/www (tools/build-bundle.py) changes its hash and the
# build fails until release-approved.sha256 is updated on purpose.
set -eu
cd "${SRCROOT:-$(dirname "$0")/..}"
[ "${CONFIGURATION:-Release}" = Debug ] && exit 0
fail(){ echo "error: HOLD: $*" >&2; exit 1; }
[ -s release-approved.sha256 ] || fail 'No reviewed candidate approval hash.'
[ "${PRODUCT_BUNDLE_IDENTIFIER:-com.example.pazspin}" != com.example.pazspin ] || fail 'Set the App Store Connect bundle identifier.'
[ -n "${DEVELOPMENT_TEAM:-}" ] || fail 'Set Apple Developer Team.'
actual=$(shasum -a 256 Pazspin/www/index.html | awk '{print $1}')
expected=$(cat release-approved.sha256)
[ "$actual" = "$expected" ] || fail "Candidate changed since approval ($actual)."
grep -q 'PAZSPIN v0.2.3' Pazspin/www/index.html || fail 'Expected the v0.2.3 bundle.'
echo "Approval hash matches the bundled game."
