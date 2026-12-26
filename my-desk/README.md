# Your desk

Describe your desk in a text file and let the engine lay it out from the command line.

1. Copy `template.json` as `desk.json` and enter your own dimensions, in millimetres.
2. Run `npm run my-desk`.

The script lists any missing data, or lays out the cables and saves a project that you can load in the app.
You can keep photos in this folder; the app does not read them. Git ignores everything here except this file and the template.

## Optional fields

| Where | Field | Meaning |
|---|---|---|
| device | `rotation` | degrees; 0 faces you, 45 is a monitor on the left turned towards you, 315 one on the right |
| device | `above_desktop` | height in mm, for a shelf or stand |
| device | `clamp_x` | position in mm of the clamp of a monitor arm |
| device | `zone` | `on the desktop`, `under the desktop`, `on the floor` or `on the wall` |
| device under the desktop | `x`, `y` | an exact place; without them the app chooses one |
| device under the desktop | `area` | limits the app's choice, as seen from the chair: `back left`, `back`, `back right`, `left`, `center`, `right`, `front left`, `front`, `front right` |
| cable | `owned_mm` | the length of the cable, if you know it |
