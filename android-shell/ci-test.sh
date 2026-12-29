#!/bin/sh
# Runs the emulator test and always prints what happened.
gradle --project-dir android-shell connectedDebugAndroidTest
code=$?
find android-shell/app/build/outputs/androidTest-results -name '*.xml' -exec grep -hE -A12 '<testsuite|<testcase|<failure' {} + | head -60
exit $code
