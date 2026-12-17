# Contract: Project File

Changes against `specs/003-panel-properties/contracts/project-file.md`. `schemaVersion` stays 1.

## What changes

The new project property `useGroupRcds` (boolean or `null`) in `projectProperties` and in a panel's
own values; the new panel field `feedPhases` (`1`, `3` or `null`, research R15); and the values inside
`calculated`. Each key of `calculated` holds an entry of `data-model.md` — *The `calculated` entries of
a node* — as the project holds it: the calculation's value marked `fixed: false`, or a value the
electrician fixed marked `fixed: true`, and for the two lists the rows fixed by hand in `own`.

A panel whose cable glands were set by hand to 4, everything else as calculated:

```json
{
  "id": "n-kitchen",
  "kind": "panel",
  "feedPhases": null,
  "calculated": {
    "enclosure": { "value": { "rowModularity": 12, "rowCount": 1 }, "fixed": false },
    "deviceComposition": {
      "value": [
        { "kind": "incomingBreaker", "poles": "1P", "name": null, "groupRcd": null, "quantity": 1 },
        { "kind": "breaker", "poles": "1P", "name": null, "groupRcd": null, "quantity": 1 },
        { "kind": "groupRcd", "poles": "2P", "name": null,
          "groupRcd": { "rcdType": "A", "leakageMa": 30 }, "quantity": 1 }
      ],
      "fixed": false
    },
    "accessoryQuantities": {
      "value": {
        "enclosure": 1, "groupNeutralBars": [2], "commonNeutralBar": 2, "peBar": 2,
        "cableGlands": 2, "blankingPlates": 8
      },
      "fixed": false,
      "own": { "cableGlands": 4 }
    },
    "groupRcd": { "value": null, "fixed": false },
    "phase": { "value": null, "fixed": false }
  }
}
```

```json
{ "id": "n-c1", "kind": "consumer",
  "calculated": {
    "groupRcd": { "value": { "number": 1, "rcdType": "A", "leakageMa": 30 }, "fixed": false },
    "phase": { "value": null, "fixed": false } } }
```

## Reading

- `null` stays valid in every `calculated` key and in `feedPhases`, as a new node and every file
  written before this feature have it.
- Opening shows every value as saved, with nothing calculated again; only a `null` key is filled from
  the calculation. The next change moves the values not fixed (FR-020, research R2).

## Machine form

`npm run schema:emit` writes `contracts/project-file.schema.json` in this folder during
implementation. The drift test compares the committed file with it.
