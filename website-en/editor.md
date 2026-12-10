# Editor & actions

## Editor

In Home Assistant's card editor a form appears: on top the card options (name, area, icon, appearance, room climate, devices & diagnostics), below them **header values** and **elements** as lists – add an entity, sort with the arrows, remove, edit with the pencil. Per entry: entity, name, icon, visibility, importance, tap, state text, more history …; under “Advanced” the nested options (colour rule, `states`, `lanes`, `details`, `controls`) as small YAML fields. Climate channels are edited as YAML. The form shows the default values; only what differs is saved – default values set explicitly disappear from the YAML. A new card starts with the first area (Room Card) or a device entity (Device Card) as a suggestion.


## Actions

Header values and elements understand `tap_action` and `hold_action` with the same actions as the built-in cards (`navigate`, `perform-action`, `url`, `more-info`, `toggle`, `none`, also with `confirmation`). Home Assistant runs them itself. Without them the card keeps its own behaviour: a tap switches or opens the history, press and hold opens the detail window.

```yaml
elements:
  - entity: sensor.battery_level
    tap_action:
      action: navigate
      navigation_path: /dashboard-energy/0
    hold_action:
      action: perform-action
      perform_action: script.battery_manual_mode
      confirmation:
        text: Switch the battery to manual mode?
```
