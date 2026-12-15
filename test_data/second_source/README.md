# Second source: how this data was produced

This folder holds a second, separate model of the test well, used by `tests/test_second_source.py` to cross-check the library.

## Where it came from

The scripts in `well_control_scripts/` were written in a separate **AI-assisted session** (Claude), not derived from this library's code. They produced the data here:
- `gen_data.py`: a seeded random pipe tally and a minimum-curvature directional survey, 12,500 ft MD build-and-hold land well;
- `circulating.py` and `append_circulating.py`: a circulating profile through the kill (`circulating_profile.csv`);
- `build_xlsx.py`: the workbook with an expected-answer sheet (`well_control_test_data_1.xlsx`).

The scripts read and write files in this folder (`test_data/second_source/`).

## What that is worth

The evidence here comes in three grades, and they aren't equal:

1. **Published.** `validate_external.py` reproduces a worked drill pipe pressure schedule from drillingformulas.com, including its inputs and its printed table. `TestPublishedSchedule` checks the library against it. That is the only comparison in the project against something outside it.
2. **A second implementation.** The circulating profile is another model of the same well. Agreement is a strong cross-check, and it found a real bug: the expanding gas didn't get lighter. But it isn't proof. Two implementations written with the same assistant can share a misunderstanding.
3. **Internal consistency.** Everything else.

Nothing in this folder has been checked by hand against a field kill sheet. Say so if it's quoted as validation.
