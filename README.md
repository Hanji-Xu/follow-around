# Follow Around

Swap contacts with a whole table: n(n−1)/2 exchanges become n joins.

Ten people who all want to stay in touch are 45 pairs. Here they are ten joins: everyone types the same four digits, someone presses Start, and the whole group holds each other's cards. For workshop tables, lunch groups, outings, or a circle that formed by the coffee.

Built for the [CHI 2027 Digital Experience Competition](https://chidigitalexperience.org/). A static web app: no account, no app store, no server that stores anything.

## The flow

1. **Make your card once**, by hand: name (required), pronouns, affiliation, work or project, then LinkedIn, Instagram, X, GitHub, email, phone, and under More: Bluesky, Mastodon, Threads, website.
2. **Open the page and you already have a table.** A random four-digit code is shown big. Read it to your table. Everyone else types it into the four boxes under it.
3. **Names pop in.** As each phone arrives you see their name and what they work on, announced to screen readers too. Links are not shared yet.
4. **Anyone presses Start** once everyone expected is listed. The room then locks: nobody new can join, and a late or wrong arrival is told to press Return.
5. **Swipe the deck.** Each person's card, one at a time, with Connect on LinkedIn (and Follow on the rest) one tap away. Write a private "why I connected" note on each card. Name the group together (default "CHI Group #1234"; anyone can rename it, newest edit wins) and keep private notes on the group.
6. **Keep it.** The room is kept in your browser for good. One Export menu: contacts (.vcf, opens straight into a phone's address book, with your note inside), share or copy as plain text, Excel (.xlsx) or Sheets (.csv).

**Return** is red and always does the same thing: leave, and get a fresh code. In the lobby it is the red ↻ beside the code; everywhere else it is the red ← at the top left. Wrong room, someone pressed Start too early, anything odd: Return.

## Look

The interface borrows from the first decade of the web, when linking to someone was the whole point. Cream paper, one monospace for every word, a typewriter face for numbers only, and plenty of empty space. The blue is typewriter-ribbon blue (#0a84c8) at display size, with a darker cut (#0a6aa3) where small text needs AA contrast. A link turns visited-link purple once you have tapped it. Labels are short and symbols are standard (←, ↻, ↗, ‹ ›); every control still has a full spoken name for screen readers.

## Why not just LinkedIn?

A LinkedIn request carries no context, a personal note is paywalled, and the other person may never accept. Connections made by passing phones around are lossy too: searches go unsaved, requests are forgotten, and whoever is shy or at the far end of the table gets left out. Here everyone joins the same way at the same moment. Follow Around keeps the context (where you met, what they work on, why you connected) on your phone whether or not anyone accepts. Each Connect press stays the person's own: the networks have no public API for it and forbid bots, so the app never touches anyone's account.

## Pros and cons of putting an app in the middle

**What this mediation gives**

- Speed. Four digits, Start, phone away. People have obligations to rush to.
- No initiative needed. Nobody does the awkward asking, and nobody is left out by the passing and scanning.
- No lost connections. The cards stay in your own browser even if nobody ever approves a request.
- Context. The group name and your note stay with each card, so there is no confusion about why you added someone.
- Later is fine. The connecting can be done at the end of the day, not when something else is on your mind.
- Someone with no social media can still share an email or phone number.

**What it costs**

- It is one more thing on a phone.
- It does not press Connect for you. The networks don't allow that.
- It shares with the whole table. You cannot skip one person.
- A four-digit code is not a lock. Before Start, anyone who types it sees names.
- It cannot make you follow up. It only removes the excuses.
- Joining needs some internet. Without it, it falls back to QR codes, one by one.
- Clearing your browser erases everything you didn't export.

## Two constraints and their workarounds

- **No API access.** LinkedIn and the other networks have no public API for sending connection requests, and their terms forbid automating it. Workaround: links. Each card carries a direct profile link built from the person's handle, so Connect is one tap on the right profile. The app marks which links you opened; it cannot see whether a request was sent or accepted.
- **No account, so no server memory.** Workaround: on-device save. The card, tables and notes live in the browser's local storage, and a service worker keeps the app usable offline. Nothing syncs between devices, and clearing browsing data or a private tab erases it, hence the export menu.

## How the connection works

- Phones form a WebRTC mesh (PeerJS): each phone connects directly to every other phone over encrypted data channels (DTLS). Nobody hosts.
- The code is only a meeting point. Whichever phone holds the name `followround-v5-<code>` hands newcomers the list of phones already there. If it leaves, another phone takes the name over within seconds.
- Codes are drawn with `crypto.getRandomValues`. If a live room already holds the number, a new one is drawn (up to 8 tries).
- **Resilience:** dropped connections rejoin by themselves (server reconnect with back-off, re-dialling anyone missing every 15 s, on returning to the tab, on the `online` event, and after a reload or the browser being killed, using the room's saved roster). A service worker keeps the app and your saved rooms usable offline.
- **No signal at all:** "No signal? QR" shows your card as a QR code (qrcodejs, loaded only on tap, cached for offline). Another phone's camera scans it and the card lands in a "QR swaps" table. One phone at a time, but it needs no internet if the app was opened once before.
- The signalling server only introduces phones; it never sees cards. The default is the free public PeerJS cloud. For the conference, self-host (`npx peer --port 9000`), set `window.FR_PEER_OPTS`, and run `python3 build.py your.host` so the security policy allows it.

## Security

- **Strict Content Security Policy** (`index.html`): scripts only from this site (PeerJS is vendored, pinned 1.5.4); no third-party requests except signalling; no inline script, no inline style, no `eval`; connections only to the signalling server; `object-src`, `base-uri` and `form-action` off. No referrer is sent.
- **Proven identity:** each browser makes an ECDSA P-256 key pair once. Your id is a hash of your public key, and every link starts with a challenge: sign a fresh nonce bound to both connection ids. Nothing is sent or accepted on a link until that passes, so nobody can pose as someone on the table, replay a proof, or relay one.
- **Locked tables:** before Start, phones exchange only name, pronouns, affiliation and work. After Start, links and contact details go only to ids on the table's roster, each proven by signature. Only someone visible at the table can start it.
- **Unnamed devices:** if a device is connected at your code without showing a card, the lobby says so ("⚠ 1 unnamed device").
- **Untrusted peers:** everything another phone sends is size-capped (8 KB per message), rate-limited, type-checked, stripped of control and bidi characters, and rebuilt field by field. Links are rebuilt from fixed https templates per network; nothing is ever rendered as HTML.
- **Attack tests run** (scripted raw PeerJS attacker against the live code): outsider after Start, impersonating roster ids with own key and with garbage signatures, forged Start from an invisible lurker, unauthenticated rename and card messages, and a hostile card (HTML, `javascript:` link, formula, bidi override). No link or contact detail reached the attacker and nothing was injected.
- **Known limits:** a four-digit code is not a secret: before Start, anyone who types it can see names (and is shown as an unnamed device unless they post a card). Someone visible at the table is trusted: they receive the cards and could start the table early. The public signalling server could refuse service. The site shares its origin with other pages under the same github.io account; a custom domain would isolate its storage.
- **Exports:** CSV cells that could run as formulas are prefixed with `'`; the .xlsx writes every cell as plain text, so nothing can execute.
- **No accounts, no analytics, no cookies.** Card, notes and rooms live in `localStorage` on your device only. Private browsing forgets them when the tab closes, so export there.

## Accessibility

- No axe-core violations (WCAG 2.0/2.1/2.2 A and AA, plus best practices) on the card, lobby, deck, export and rooms screens, in light and dark themes.
- Text contrast is AA or better in both themes; the lighter display blue is used only for the large room code. Targets are at least 44 px. No sideways scrolling at 320 px wide.
- Screen readers: every join, Start, and card change is spoken once through a polite live region; symbol buttons (←, ↻, ‹ ›) have full spoken names; links say "Connect with NAME on LinkedIn"; cards underneath the top of the deck are hidden from assistive tech.
- The deck works with buttons and arrow keys as well as swiping. Reduced motion is respected. Messages stay on screen for 5 seconds.

## Lightweight

About 13 KB of app code gzipped, plus PeerJS (~30 KB gzipped). No fonts, images or frameworks downloaded. Nothing runs in a loop except one check every 15 s while a room is open.

## Files

- `app.html`: the single-file source (also used for the preview).
- `build.py`: builds `index.html`, `app.css` and `app.js` from it with the security policy.
- `vendor/peerjs-1.5.4.min.js`, `sw.js`, `manifest.webmanifest`, `icon.png`, `icon.svg`.

Deploy with GitHub Pages (Settings, Pages, Deploy from branch, `main`, root), then set `APP_URL` in `app.html` and rebuild.

## Tested

Simulated phones in headless Chromium on a local PeerJS server, under the full security policy, with no console errors: auto code; join by typing; names before Start, links not shared before Start; Start; late joiner locked out; two people pressing Start at once; shared group name; swipe; private notes; reload rejoins; going offline and back rejoins; holder of the code leaves and the rest stay connected; Excel, CSV and contacts exports (opened with openpyxl; formula text stays text). Not yet tested on real phones and networks.

## Credits

- [PeerJS](https://peerjs.com/) 1.5.4 (MIT) and its public signalling server. [qrcodejs](https://github.com/davidshimjs/qrcodejs) 1.0.0 (MIT).
- Code written with help from Claude (Anthropic). Not affiliated with LinkedIn or any network it links to.

## Licence

MIT, see [LICENSE](LICENSE).
