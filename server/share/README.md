# Share cards (T16)

A card anyone can share for a program, with the Sanad logo at the top (UI 2.9). Built on T14's program records in `server/programs`. It reads them and doesn't copy them.

**Done when:** a card shared to WhatsApp shows the same amount as the app at that moment, and its link opens the program.

## How it stays true

- Every card is made when it's asked for, from `programs/store.shareCard`. Nothing is stored, and every response is `cache-control: no-store`.
- A figure only appears if it's in the record: the money raised and the goal only when the program has a cash goal, item counts only for its items, and volunteers needed and joined only for volunteer calls. A goods-only drive shows no RM amount.
- The progress bar is T14's own `progress` (raised ÷ goal, or items pledged ÷ needed). Charity events have no bar.
- Verified organisations get a green "✓ Verified organisation" tag. Anything else gets a grey "Community group · not verified" tag. The card can still be made, because T14 already blocks unverified groups from taking cash.
- Demo programs carry "(demo)" in their names, and every card says "Demo data. Simulated payments, no real money."
- Photos go on the card only if they're served by us (`/…`) or over `https://`.

## Endpoints

| Method | Path | What |
|---|---|---|
| GET | `/api/share/:id?lang=en\|bm` | Card data for the app: the lines to print, `link`, `image_url`, `program_url`, `verified` |
| GET | `/p/:id?lang=` | The public link. Open Graph tags give WhatsApp, Telegram, Facebook and Threads a preview. Buttons: Share (share sheet), Copy link, Save image, and app links. "Open in Sanad" goes to `/programs#c-<id>` |
| GET | `/p/:id/card.svg?lang=&download=1` | The image, 1080 × 1350 (Instagram portrait). `download=1` saves it |

## Mount

```js
app.use(require('../share/router')({ db, now }));
```

The router calls T14's `ensureSchema`, so it works even before the programs router is mounted. "Open in Sanad" needs T14's `/programs` page to be mounted too.

The link's web address comes from `SANAD_PUBLIC_URL` (for example `https://sanad.example`). If it isn't set, the host that was asked is used. The real address is still TODO (see T16 note).

## Tests

`node --test share/test/*.test.js` (part of `npm test`): the amount matches the app and moves with new gifts; the link and preview tags; no money on goods-only cards; unverified label; volunteer and charity cards; escaping.

## Not here yet

- **A PNG image.** WhatsApp, Facebook and Threads don't show SVG previews, so the link preview has a title and description but maybe no picture until there's a PNG. That needs an image library (for example `@resvg/resvg-js`), or the mobile app can draw the card from `/api/share/:id`.
- The organiser's OK for the photo, and the "no faces of people in need" check. These belong at the moment the program is posted (T14).
- The real public web address.
