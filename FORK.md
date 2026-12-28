# About this fork

This is a fork of [Don't Be Michael](https://github.com/agentvivekkumar/dontbemichael) by Vivek Kumar (MIT), based on
v0.7.5. It is not an official build and its makers do not support it.

## What is different

**It reports nothing about you.** The official builds send the business name, website, place, industry and the owner's
name and public email to their makers once a week, and file automatic failure reports. Here both senders and their keys
are deleted. The consent box is gone, the card that asked for the owner's details never shows, and **Get featured**,
which emailed a case study to the makers, is switched off. `test/no-reporting.test.cjs` guards this.

The app still uses the internet for what you use it for: Claude, the mailboxes and connectors you add, pictures in an
email you open, tools you install, address suggestions while you type a street (OpenStreetMap), and update checks, the
model list and the Settings card, which come from this repo on GitHub. Your team's Claude Code has Anthropic's own
settings and terms.

**Updates come from this repo**, never from the official one, whose builds would bring the reporting back.

**Outlook and Microsoft 365 mailboxes work**, through Sign in with Microsoft.

## Connecting an Outlook mailbox

Microsoft needs an app registration. Do this once per business, as a Microsoft 365 admin:

1. In [Microsoft Entra](https://entra.microsoft.com), open **App registrations**, **New registration**.
2. Give it a name. For one business, keep **this organizational directory only**.
3. Under **Redirect URI** choose **Public client/native (mobile & desktop)** and type `http://localhost`.
4. After creating it, open **Authentication** and turn on **Allow public client flows**.
5. Copy **Application (client) ID** and **Directory (tenant) ID** from **Overview**.

In the app: Settings, Connections, Mailboxes, **Add a mailbox**, **Outlook or Microsoft 365**. Type the mailbox's
address, paste the two ids and sign in. There is no client secret and no password is stored: the sign in is kept
encrypted on the computer.

- **Shared mailbox:** type its address, then sign in with your own account, which needs Full Access and Send As.
- **"Sending by apps is turned off":** in the Microsoft 365 admin center open the user, **Mail**, **Manage email apps**
  and tick **Authenticated SMTP**. Security defaults or an organization wide block can also turn it off.
- **Personal outlook.com:** the registration must allow personal Microsoft accounts; leave the directory id empty.

Only mail is covered, not the Outlook calendar.

## Building on Windows

Use Node 20, as the project's CI does: `npm ci`, then `npm run dist:win`. The installer is not code signed.
