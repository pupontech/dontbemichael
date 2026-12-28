# Don't Be Michael v0.7.5

**An AI office for your small business.** Pick your kind of business, pick your team, and Michael, your office manager, runs the floor while you run the business.

## What's new in 0.7.5

- **Find words in an open file or email.** A search box at the top marks every match, counts them and steps through them. Cmd+F goes to it (Ctrl+F on Windows and Linux), and to the search on Tasks and in the Dictionary.
- **Long files open fast.** A long log or table opens in about a second, where it could take fifteen or freeze the window.
- **The office works again after a wide card.** Opening a file from a Needs you card that was open wide could leave everything taking no clicks until you reopened the app.
- **This is a fork.** It reports nothing to the original makers and adds Outlook and Microsoft 365 mailboxes. See [FORK.md](https://github.com/pupontech/dontbemichael/blob/main/FORK.md).

Every feature, release by release: [docs/FEATURES.md](https://github.com/pupontech/dontbemichael/blob/main/docs/FEATURES.md)

## Download

| Platform | Download |
|---|---|
| Mac (Apple Silicon and Intel) | [`Dont-Be-Michael-0.7.5-mac-universal.dmg`](https://github.com/pupontech/dontbemichael/releases/latest/download/Dont-Be-Michael-0.7.5-mac-universal.dmg) |

<!-- windows -->
**Windows 11 (x64):** [`Dont-Be-Michael-0.7.5-win-x64-setup.exe`](https://github.com/pupontech/dontbemichael/releases/download/v0.7.5/Dont-Be-Michael-0.7.5-win-x64-setup.exe). ARM PCs aren't supported. It is not signed, so Windows may say **Windows protected your PC**: click **More info**, then **Run anyway**.
<!-- /windows -->

<!-- linux -->
**Linux (x64):** for Ubuntu and Debian, [`Dont-Be-Michael-0.7.5-linux-x86_64.deb`](https://github.com/pupontech/dontbemichael/releases/download/v0.7.5/Dont-Be-Michael-0.7.5-linux-x86_64.deb). For other distributions, [`Dont-Be-Michael-0.7.5-linux-x86_64.AppImage`](https://github.com/pupontech/dontbemichael/releases/download/v0.7.5/Dont-Be-Michael-0.7.5-linux-x86_64.AppImage). It needs Ubuntu 24.04, Debian 13 or a system as new.
<!-- /linux -->

[Source code (zip)](https://github.com/pupontech/dontbemichael/archive/refs/tags/v0.7.5.zip) · [Source code (tar.gz)](https://github.com/pupontech/dontbemichael/archive/refs/tags/v0.7.5.tar.gz)

## Installing on your Mac

1. Open the downloaded `.dmg` and drag **Don't Be Michael** into your Applications folder.
2. Open it from Applications. The first time, macOS asks if you're sure you want to open an app downloaded from the internet. Click **Open**.

You only do this once. This fork's app is not signed or notarized.

You also need [Claude Code](https://docs.claude.com/en/docs/claude-code) installed and signed in.

When a new version comes out, the app tells you and links to the download. Install it the same way.

**On 0.2.5 or older?** Those versions can't install signed updates on their own: Restart to update keeps coming back. Download the `.dmg` above and install it the same way, once. Updates work as usual after that.

<!-- linux -->
## Installing on Linux

- **Ubuntu or Debian:** open the `.deb` with your software installer, or run `sudo apt install ./Dont-Be-Michael-0.7.5-linux-x86_64.deb` in the folder you downloaded it to.
- **Other distributions:** make the AppImage executable with `chmod +x Dont-Be-Michael-0.7.5-linux-x86_64.AppImage`, then run it. Some systems need FUSE (`libfuse2`) first. On Ubuntu 23.10 and later the AppImage does not start; use the `.deb` there.

When a new version comes out, the app offers it. Installing a `.deb` update asks for your password.
<!-- /linux -->
