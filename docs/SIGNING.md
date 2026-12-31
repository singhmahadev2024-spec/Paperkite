# Signing a release

A release has to be signed with a key that only you hold. Every later update must use the same key, so keep the
file and its passwords somewhere safe: if they are lost, installed copies cannot be updated.

1. Make the key once, on your own computer (`keytool` comes with Java):

       keytool -genkeypair -v -keystore paperkite.jks -alias paperkite -keyalg RSA -keysize 4096 -validity 10000

2. Turn the file into text: `base64 -w0 paperkite.jks` (on a Mac, `base64 -i paperkite.jks`).
3. In the GitHub repository, open Settings, then Secrets and variables, then Actions, and add:
   - `PAPERKITE_KEYSTORE_BASE64`: the text from step 2
   - `PAPERKITE_STORE_PASSWORD` and `PAPERKITE_KEY_PASSWORD`: the passwords you chose
   - `PAPERKITE_KEY_ALIAS`: `paperkite`
4. Run either Android workflow on `main`. The signed APK is uploaded as `paperkite-release-apk` or
   `paperkite-native-release-apk`.

Never commit the key or the passwords. A release cannot be installed over a test (debug) copy: export what you
want to keep and uninstall the test copy first.
