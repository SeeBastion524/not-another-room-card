---
description: "The whole house in one sentence: what needs you right now and what happened today, yesterday and this week – as a card or a badge."
translation: "incident-card/"
---

# Incident Card

The whole house in one sentence: “All quiet” or “2 things need you”. And what happened today, yesterday and during the week – even if it has long been sorted out.

<figure markdown="span">
  ![Incident Card: as a badge, with what needs you now and with everything that happened today](assets/incident-en.webp)
</figure>

```yaml
type: custom:not-another-incident-card
```

That is all it takes. The card finds all room and device cards of the dashboard it is on, also in stacks, sections and on other pages, and asks them what they have to report. There is no second list to maintain: change a room card, and the Incident Card knows.

## Now, day and week

| View | shows |
|---|---|
| **Now** | what is yellow or red right now, the most severe first |
| **Day** | every incident with its start, duration and a timeline of its own from 0 to 24 h. The arrows go through the last seven days |
| **Week** | one line per day with all its incidents, below them **Most frequent**: what occurred at least three times. A tap on a day opens its list |

<figure markdown="span">
  ![Incident Card: a day with timelines, a week with one line per day](assets/tag-woche-en.webp)
</figure>

A tap on an incident opens the detail window of the device or room, the same one as on its card. While you are in *Day* or *Week*, a dot on the *Now* tab tells you that something needs you at the moment. After two minutes without a touch the card returns to its start view.

## What is on the list

- **Yellow and red only.** Hints and updates stay on the cards.
- **The most severe first:** smoke, CO, gas and water, then red, then yellow.
- **Trifles do not count.** *Day* and *Week* list yellow incidents and device outages only if they lasted five minutes. Any other red one is always there, and *Now* shows everything at once. What repeats during a day is one entry with “3×”.
- **One cause, one entry.** When a gateway is gone or at least three devices disappear at the same time, it is listed once, with the number of devices affected. A restart of Home Assistant is no incident.
- **Lasting** names in one line at the end what has been the case since the day before, such as a mould risk in the cellar. It does not count. If there is nothing else, the card says “Nothing new” instead of “All quiet”.
- **Paused devices** are left out while they are paused.

The card shows at most five entries (`max`), the rest is behind “+n more incidents”.

## As a badge in the header

The same as a small house at the top of the page. A tap opens the whole card in a window. Pick it under *Add badge* in the dashboard, or write it into the view in YAML:

```yaml
badges:
  - type: custom:not-another-incident-badge
    text: true      # optional: two lines of text like Home Assistant's own badges
```

| House | means |
|---|---|
| green | all quiet |
| grey | lasting conditions only, nothing new |
| yellow or red, with a number | that many things need you, in the colour of the most severe one |

In Home Assistant a badge belongs to one page. For several pages, add it to each of them. The calculation is still done only once.

## Options

All are optional and apply to both the card and the badge.

| Option | Meaning |
|---|---|
| `name` | shown in small below the headline. Left out if not given |
| `view` | start view: `now` (default) · `day` · `week` |
| `max` | at most this many entries on the card, default `5` |
| `exclude` | cards that are not asked, by their name or area: `[Garage, Cellar]` |
| `include` | ask only these cards. New cards then do not join by themselves |
| `dashboard` | cards from another dashboard or from several, as written in the address bar: `wall-panel` or `[wall-panel, dashboard-energy]` |
| `text` | badge only: `true` shows the sentence next to the house |

In the [visual editor](editor.md) all cards are listed with a tick, sorted by page. Unticking one adds it to `exclude`.

## Good to know

- **The first time takes a while.** The card reads the history of the last seven days and works out what your cards would have said back then. On a slow wall panel that is about 45 seconds, in the background. After that the browser remembers the finished days and only fetches what is new.
- **It works with today's cards.** When you change a card or install an update, the calculation starts over, and past days can look slightly different.
- **The history comes from Home Assistant.** The default there is ten days. If yours keeps less, the card says from when on there is data. It also names entities that are not recorded.
- **Warnings from the weather forecast** (gusts, heavy rain, ice, UV) appear under *Now* only, because Home Assistant does not store old forecasts. Official warnings are in the history, too.
- **Generated dashboards** (strategies) contain no cards that could be read. Name another one with `dashboard`.
