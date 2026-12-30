# Student Rating of Teaching data

`main.csv` holds the University's Student Rating of Teaching results from Fall 2020 on. A row is one set of ratings of a class in a term; a class can have several rows in the same term. `SRT.initialize` in [`src/srt/srt.py`](../src/srt/srt.py) reads it and `main.py` stores the averages on each Twin Cities class (skipped by `-ds`, see the [data-app README](../README.md)).

## File format

No columns are removed or added before the import. The header row is ignored and the 12 columns are read by position, so they must stay in this order:

| # | Name in the code | Description                                                    |
|--:|:-----------------|:---------------------------------------------------------------|
| 1 | SUBJECT          | The department the class is offered from, such as `CSCI`       |
| 2 | CATALOG_NBR      | The course number of the class, such as `2011`                 |
| 3 | TITLE            | The class title (not used)                                     |
| 4 | TERM             | The term the ratings were collected in, such as `Fall 2024` (not used) |
| 5 | DEEP_UND         | Deeper understanding of the subject matter                     |
| 6 | STIM_INT         | Interest in the subject matter was stimulated                  |
| 7 | TECH_EFF         | Effective use of instructional technology                      |
| 8 | ACC_SUP          | Activities in the course supported my learning                 |
| 9 | EFFORT           | Effort needed to succeed is reasonable                         |
| 10 | GRAD_STAND      | Grading standards were clear                                   |
| 11 | RECC            | I would recommend this course                                  |
| 12 | RESP            | The number of responses                                        |

Scores run from 1 to 6. An empty score or a `0` is a rating that was not collected.

A header row with any other number of columns stops the import with `ValueError: Length mismatch`. The data rows are not checked beyond that, so a row with a field too many or too few is read into the wrong columns.

## What the import does

- Joins `SUBJECT` and `CATALOG_NBR` into the class name (`CSCI 2011`). Rows under a subject code the registrar retired are counted with the class they now belong to (`srt_retired_subject_codes` in `mapping/mappings.py`).
- Averages each score over all of a class's rows, weighted by `RESP`, leaving out the rows where that score is missing. `RESP` becomes the total number of responses.
- Stores the result on the Twin Cities class with that department and number. When the file and the grade data disagree on a writing-intensive `W` (`3001` in one, `3001W` in the other), the ratings go to the one that exists.

## Adding new terms

Add the new terms' rows to `main.csv` in the same 12 columns, keeping the earlier rows: every run recomputes the averages from the whole file. Then check that the file loads, from the `data-app` folder:

```bash
python -c "from src.srt.srt import SRT; SRT.initialize('SRT_DATA/main.csv'); print(SRT.dataframe.loc['CSCI 2011'])"
```

and store the ratings with a `main.py` run without `-ds`.

## Other files

`Spr15-Fa19.csv` and `Spr15-Fa19_clean.csv` hold the Spring 2015 to Fall 2019 ratings. Nothing reads them: they have five of the seven scores (no `ACC_SUP` or `EFFORT`) and other columns, so the import cannot load them and the site shows no ratings from before Fall 2020.
