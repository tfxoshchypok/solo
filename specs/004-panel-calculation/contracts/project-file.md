# Contract: Project File

Changes against `specs/003-panel-properties/contracts/project-file.md`. `schemaVersion` stays 1.

## What changes

The new project property `useGroupRcds` (boolean or `null`) in `projectProperties` and in a panel's
own values; the new panel field `feedPhases` (`1`, `3` or `null`, research R15); and the values inside
`calculated`. A file written by this feature holds the results of
`data-model.md` — *The `calculated` objects in the project file* — for every panel, consumer and
sub-panel. The values were current when the file was written.

```json
{
  "id": "n-kitchen",
  "kind": "panel",
  "calculated": {
    "enclosure": { "rowModularity": 12, "rowCount": 1 },
    "deviceComposition": [
      { "kind": "incomingBreaker", "poles": "1P", "modules": 1, "lineIds": [], "name": null, "groupRcd": null },
      { "kind": "breaker", "poles": "1P", "modules": 1, "lineIds": ["n-c1"], "name": null, "groupRcd": null },
      { "kind": "groupRcd", "poles": "2P", "modules": 2, "lineIds": ["n-c1"], "name": null,
        "groupRcd": { "number": 1, "rcdType": "A", "leakageMa": 30 } }
    ],
    "accessoryQuantities": {
      "enclosure": 1, "groupNeutralBars": [2], "commonNeutralBar": 2, "peBar": 2,
      "cableGlands": 2, "blankingPlates": 8
    },
    "groupRcd": null,
    "phase": null
  }
}
```

```json
{ "id": "n-c1", "kind": "consumer",
  "calculated": { "groupRcd": { "number": 1, "rcdType": "A", "leakageMa": 30 }, "phase": ["L2"] } }
```

## Reading

- `null` stays valid in every `calculated` key and in `feedPhases`.
- The values read are validated and kept, but not shown. The store calculates again from the opened
  tree and the local tables (research R2).

## Machine form

`npm run schema:emit` writes `contracts/project-file.schema.json` in this folder during
implementation. The drift test compares the committed file with it.
