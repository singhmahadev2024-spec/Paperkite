#!/bin/sh
# Run the emulator tests, then print the results and screenshots into the build log.
cd "$(dirname "$0")"
gradle connectedDebugAndroidTest
status=$?
find app/build/outputs/androidTest-results -name '*.xml' -exec grep -hE -A8 '<testsuite|<testcase|<failure|Exception|Error:' {} + | head -80
mkdir -p screens
for f in $(adb shell ls /sdcard/Download/ | tr -d '\r' | grep '^shot-'); do
  adb pull "/sdcard/Download/$f" "screens/$f" >/dev/null
  echo "SCREEN $f $(base64 -w0 "screens/$f")"
done
exit $status
