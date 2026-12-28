# Website changes to make

What dontbemichael.com needs because of changes in the app. This is only the list: the wording and the edits are done
in a separate website session. Add a row whenever an app change makes something on the site untrue or incomplete, and
mark it done with the date once it is live. Line numbers are from website commit dc7350f (2026-12-23); search for the text.

## To do

| # | Because of | Page | What has to change | When |
|---|---|---|---|---|
| 1 | Standard industry names ([plan](designs/standard-industry-names.md)) | `public/privacy.html:168` | Says the app sends "the industry you typed when no kind fitted". It will send an industry for every business that has one: picked from a list, or known from its kind of business. The owner's own words are still sent when typed. The "Last updated" date changes too | Live before the app release that has it |
| 2 | Same | `public/index.html:347` and `:781` (the same FAQ answer twice, they must match), `public/llms.txt:12`, `public/security.html:207` | The list of what is sent names neither the industry nor the website address. The website address has been missing since it was added to the count | With 1 |
| 3 | Same | `public/how-it-works.html:812` | Short version: "business name, place and kind of business". Decide whether it names the industry | With 1 |
| 4 | Same | `test/site.test.js:1948`, `:1953`, `:1982` | These tests check the exact words of 1 to 3 | With 1 |
| 5 | Same | `public/assets/office-demo.html`, `public/assets/studio-lab.html` | Copies of the app's screens. Setup will ask for an industry; check whether the demo shows that step, and make them again if so | After the app release |
| 6 | Same | `public/index.html:613` (the kind of business picker) and `:928`, `public/llms.txt:31` | They describe setup without the industry question or the offered team. Decide whether to mention either | With or after the app release |
| 7 | Owner's name and public email in the weekly count ([plan](designs/which-businesses-run-the-office.md)) | `public/privacy.html:168` and near it | The list of what is sent must add the owner's name and public email, what they are for (contact about the app: help, how it is going, important news; no newsletters or offers), that they are never sold or shown on the site, that setup requires the public email, that an office set up earlier is asked first, and how to have them removed. The app's card leaves these details to this page. The "Last updated" date changes too | Live before the app release that has it |
| 8 | Same | `public/index.html:347` and `:781`, `public/llms.txt:12`, `public/security.html:207` | These list what is sent; add the two | With 7 |
| 9 | Same | `public/how-it-works.html:812` | Short version. It names a person now, so it should say so | With 7 |
| 10 | Same | `test/site.test.js:1948`, `:1953`, `:1982` | These tests check the exact words | With 7 |

## Done

| # | Because of | Page | What had to change | Done |
|---|---|---|---|---|
| 11 | Who talks to whom is hidden (owner, 2026-12-23) | `public/how-it-works.html:555` and `:561`, `public/assets/site.css:749` | The drawn app window has a Who talks to whom tab, and its description reads it out. Take both out | 2026-12-27, site v3.40.0.0. Get featured drew the tab too, and lost it |
| 12 | Same | `public/assets/office-demo.html`, `public/assets/studio-lab.html` | Copies of the app's screens with the tab; make them again | 2026-12-27, site v3.40.0.0, built from 0.7.5 |
| 13 | Same | `test/site.test.js:567`, `test/browser.test.js:954`, `:984` | These tests list the tabs by name | 2026-12-27, site v3.40.0.0 |
| 14 | The business dictionary has its own screen ([plan](designs/dictionary-screen.md)) | `public/assets/office-demo.html`, `public/assets/studio-lab.html`, and any page that says it is edited in Settings | Check whether they show or describe the list in Settings; if so, show the new tab, with To approve, What happens when, House rules and the Handbook (0.7.4) | 2026-12-27, site v3.40.0.0. Neither copy opens the dictionary and no page said Settings; How it works and llms.txt now describe the new screen |
| 15 | Share box in the EU, the UK, Norway, Iceland and Liechtenstein ([plan](designs/eu-share-checkbox.md)) | `public/privacy.html:168` and near it | Say who is asked (a new office in those countries), what a tick covers (the business details, the owner's name and public email, to understand our user base and for feedback), that nothing of it is sent without a tick, how to stop (the same box in Settings, or email us, who also delete what we hold), that it is kept with PostHog in the US, and that we show such a business on the site only after its owner says yes by email. Also the anonymous count: one more office in Europe, the week, the month its count began and whether it is the first, with no lasting id. Error reports are separate. The "Last updated" date changes too. A privacy lawyer should read it | 2026-12-27, site v3.40.0.0. Still open: the privacy lawyer has not read it |
| 16 | Same | `public/index.html:347` and `:781`, `public/llms.txt:12`, `public/security.html:207`, `public/how-it-works.html:812` | These say every office is counted with its name. Add that offices in those countries are asked first | 2026-12-27, site v3.40.0.0. The two short lines, on How it works and home's trust card, stay as they were (owner, 2026-12-27) |
| 17 | Same | `test/site.test.js:1948`, `:1953`, `:1982` | These tests check the exact words | 2026-12-27, site v3.40.0.0 |
