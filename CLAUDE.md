# CLAUDE.md: Novahill College

The rules in `~/CLAUDE.md` (Design Year 2036) apply to this project, with the
visual-style decision below. Where the two disagree, this file wins for this
project only.

## Visual style: Campus Bright (decided by the school's owner, 2026-11-30)

Chosen from three mocked-up directions. It replaces the holographic glass
aesthetic of `~/CLAUDE.md` §1.1 (glass layers, holo sheen, ambient blobs) and
the look described in §11. Everything else there still holds: tokens only,
OKLCH, AA contrast, reduced motion, budgets, security, testing.

- **Colour:** white and mint backgrounds, school green (`accent`, hue about 150) for primary actions and labels, sun yellow (`sun`) for highlights,
  big blocks and the scroll-story line. `sun` is a fill, never text on a light
  background; `gold` is its text-safe partner. `forest` for deep bands, `ink`
  for the footer and photo overlays, `paper` for pills on photos.
- **Themes:** light is the default; a dark version follows the device setting
  or the theme switch. Regions on photos, forest or ink use `.scheme-dark`;
  regions on sun use `.scheme-sun`, so their text keeps contrast in both themes.
- **Surfaces:** solid, with a soft shadow. No backdrop blur. The `.glass` class
  names remain for compatibility and now mean "solid surface".
- **Shape:** buttons are pills; cards `rounded-lg` (1.5rem), blocks
  `rounded-xl`/`rounded-2xl`.
- **Type:** Plus Jakarta Sans for headings (`font-display`), Inter for text.
  Both were checked for the naira sign and Yoruba ṣ ẹ ọ. Check any new font
  the same way before using it (Outfit, the first choice, has none of them).
- **Accent hue:** the time-of-day drift is limited to 146-156 so the green
  stays the school's colour.

## Site themes (staff can change the look)

Staff with `theme.manage` choose colours, logo, heading font, corners, default
light or dark, and motion under Website -> Site theme. Campus Bright above is
the default. So, in every component:

- Use the tokens for colour, radius and font, always. A hard-coded colour,
  `rounded-full` on a button, or a font family breaks the other themes. Buttons
  and button-like things use `rounded-(--radius-control)`.
- Never assume green or yellow: `accent` and `sun` can be any hue. Pair tokens
  only as `tests/unit/site-theme.test.ts` does (for example `on-sun` on `sun`,
  inside `.scheme-sun` for muted and accent text). A new pairing goes into that
  test first.
- A new colour token is added to `globals.css` **and** `buildTokens` in
  `src/lib/site-theme/theme.ts`, for light and dark.
- Pictures that staff can choose are content fields (`kind: 'image'`), so they
  appear on the Site pictures board; draw them with the resolved `focus` as
  `object-position`.
- The home page's sections can be hidden and reordered (Content settings): no
  section may depend on the one before it.

## WhatsApp chatbot

`src/server/whatsapp` (bot, chats, family, knowledge, AI, Meta) and
`src/lib/whatsapp` (pure parts). Rules that must survive any change:

- Anything about a child goes through `family.ts`, which re-checks the parent
  on every answer, and its reply carries a `privateLabel`, so the stored chat
  holds a label and staff never see it there.
- `knowledge.ts` reads public facts only. The AI gets those facts, the question
  and its own earlier answers: never a record, and never anything said to staff.
- Health notes, addresses and dates of birth are never sent on WhatsApp.
- A phone number counts only when Meta's webhook gives it as the sender's, or it
  was shared with the request button (`origin: contact_request`).
- Only `cloud.ts` talks to Meta, and only `ai.ts` talks to Anthropic
  (`@anthropic-ai/sdk`, added to the stack for this, server only).
- New wording in the menu stays within Meta's limits (`LIMITS` in
  `lib/whatsapp/messages.ts`); `tests/unit/whatsapp.test.ts` checks them.

## Score sheets and the app

- A score is saved with `saveScoreChanges`, one box at a time with what the
  screen showed before (`was`). Never save a whole sheet from a page: an old
  tab would put back old scores. A blank in an uploaded file changes nothing.
- Anything that writes scores, or publishes them, takes the sheet's lock first
  (`holdSheet`) and checks publication inside it.
- Drafts on the device hold ids and scores only, under the signed-in person.
- Only a parent's session may be a long one (`idleSeconds`), and only when the
  parent ticked the box.
- Every page has exactly one manifest. An area's pages get it from
  `appMetadata(area)`.
- `/admin/site-theme` and `/admin/content-settings` have almost no JavaScript
  left in the budget: add nothing to the staff shell.
- `proxy.ts` only sends people *without* a cookie to sign in. Never send
  someone away from a sign-in page because a cookie exists: an ended session
  keeps its cookie, and the two redirects loop. The sign-in pages call
  `redirectIfSignedIn`, which checks the database.

## Home page motion

The home page is one scroll story per `~/CLAUDE.md` §12
(`components/site/story.tsx`, CSS in `globals.css` "Home: one scroll story"):
pinned sections that the next one slides over, a colour hand-off between
sections, and one sun-yellow line down the left edge as the shared element.
It is CSS scroll timelines plus a few lines of JavaScript (`StoryPins`), so the
home page stays inside the 170 KB budget. Keep it that way: no GSAP.
