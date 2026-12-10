# Appearance

| Option | Meaning |
|---|---|
| `shape` | `radial` only: `card` (default, rectangular card) · `halo` – a round background that fades softly into the dashboard at the edge (theme background or glass stay); circles and text sit on top and may reach into the fade. Instead of the dog-ear a flip symbol ⇄ sits above the room icon and glows amber or red on problems. The back (devices) stays a normal card. Looks best on themes with a gradient or glass background (e.g. Frosted Glass); on plain dark themes `card` often looks calmer |
| `arc` | `radial` only: how far the elements circle the room icon – `180` (default, half circle) · `270` (three quarters like a speedometer; header values below the circles; up to 9 elements) · `360` (full circle; header values small with icons below the icon; up to 10 elements, the dew-point line then only shows in the detail window). The card is only as tall as the circles need |
| `size` | `auto` (default, by card width) · fixed `s` · `m` · `l` · `xl`. radial: **xl** values left + circle right, **all** elements without “+n” (from 8 as a full ring, the card grows) · **l** circle on top, values below · **m** like l, without target value and dew-point line · **s** 2 circles + “+n”, main value only |
| `scale` | Size of the content, `0.6` … `1.4` (default `1`) – font, circles, icon and spacing together; the card still fills its place in the grid. Combine with `grid_options.columns` (card width) and `size` (how much is shown) |
| `image` | `radial` only: picture instead of the icon in the centre, e.g. `/local/rooms/living_room.jpg`; fades softly outwards |
| `image_fit` | only with `image`: `contain` (default) – the whole picture, smaller in the centre, soft edge (product pictures, cut-out PNGs) · `cover` – fills the circle and fades outwards (room photos) |
| `image_style` | Pictures (centre and circles): `photo` (default) · `mono` (greyscale, calm) · `icon` (outline in the icon colour, looks like an icon – needs a PNG with a transparent background) |
| `show_name` | `true` (default) · `false` – hide the title line with name and icon |
| `header_icons` | `true` (default) · `false` – small icons in front of the header values (thermometer, drop …); override per header value with `icon: mdi:…` or hide with `icon: false` |
| `arrange` | Order on the arc: `priority` (default – problems and important things on top) or `sequence` (left to right in the order of `elements`, e.g. PV1 … PV4) |
| `view` | Start view: `values` (default) · `devices` |

## Overview ⇄ details

<figure markdown="span">
  ![Overview: values only, problems stay visible](../assets/uebersicht-ruhig.webp)
  <figcaption>Overview: values and traffic light, circles only on problems. The kitchen reports in with a red flip symbol.</figcaption>
</figure>

<figure markdown="span">
  ![Details: all circles](../assets/uebersicht-details.webp)
  <figcaption>Details: all circles with their state. A tap on a room icon switches all cards of the page.</figcaption>
</figure>

A tap on the room icon (or picture) switches all cards of the page between details (all circles) and overview. The overview only shows circles with a problem (offline, alarm, report) – so a calm card really means “all is well”; values, traffic light, hint line (depending on size), dog-ear and safety alarm stay. “+n” at the icon shows how many circles are hidden; card and room icon keep their size and position. The state is remembered per device and dashboard view (wall panel in overview, phone in details). Start state without a remembered value: `display: overview` or `details` (default). Applies to the radial layout.

## Density and width

The card adapts to its width automatically – below about 280 px target values and segment texts disappear, below about 200 px only the main value and icons remain (colour carries the information).

Edit card → tab **Layout** → set the width with the slider/grid. Or in YAML:

```yaml
grid_options:
  columns: 6   # 12 = full section width (default), 6 = half
```
