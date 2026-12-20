# Installing Prompt Engine

Prompt Engine is not signed with an Apple Developer ID or a Windows code-signing certificate yet, so both systems warn the first time you open it. These steps get past the warning.

| Your computer                        | Download                                        |
| ------------------------------------ | ----------------------------------------------- |
| Mac with Apple silicon (M1 or newer) | `Prompt-Engine-<version>-mac-arm64.dmg`         |
| Mac with an Intel processor          | `Prompt-Engine-<version>-mac-x64.dmg`           |
| Windows 10 or 11 (64-bit)            | `Prompt-Engine-<version>-windows-x64-setup.exe` |

## Check the download (optional)

`SHA256SUMS.txt` on the release page lists a SHA-256 checksum for each installer. Compare it with your file's checksum:

- Mac (Terminal): `shasum -a 256 ~/Downloads/Prompt-Engine-*.dmg`
- Windows (PowerShell): `Get-FileHash $HOME\Downloads\Prompt-Engine-*-setup.exe -Algorithm SHA256`

The two values must match exactly. If they don't, delete the file and download it again.

## Mac

1. Open the `.dmg` and drag **Prompt Engine** into **Applications**.
2. Open Prompt Engine from Applications. macOS says it can't check the app for malicious software. Click **Done** (not Move to Trash).
3. Open **System Settings > Privacy & Security**, scroll to **Security**, and click **Open Anyway** next to the line about Prompt Engine. Confirm with your password.
4. Open Prompt Engine again and click **Open**.

If there is no Open Anyway button, run this once in Terminal and then open the app:

```
xattr -dr com.apple.quarantine "/Applications/Prompt Engine.app"
```

Prompt Engine then asks for **Microphone**, **Camera** and **Accessibility** (to paste). Grant all three.

**After every update, grant them again.** An unsigned app looks like a new app to macOS each time it changes, so macOS forgets these permissions. If pasting stops working after an update, open **System Settings > Privacy & Security > Accessibility**, remove Prompt Engine with the minus button, then add it again (and check Microphone and Camera the same way).

## Windows

1. Run `Prompt-Engine-<version>-windows-x64-setup.exe`.
2. Microsoft Defender SmartScreen says "Windows protected your PC". Click **More info**, then **Run anyway**.
3. Follow the installer.

## Updates

Prompt Engine never downloads or installs updates itself. On first launch it asks once whether it may check this project's GitHub releases page for new versions. If you say yes, it shows a notice when a newer version exists; click it to open the release page, then download and install it the same way. If you say no, it never makes that request.
