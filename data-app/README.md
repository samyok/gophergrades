# Data Application

The Python pipeline that turns the grade files the University gives us into `ProcessedData.db`, the SQLite database the frontend reads. Every command below is run from this `data-app` folder: the database path (`../ProcessedData.db`) is relative to it.

## Setup

```bash
pipenv install        # installs the versions locked in Pipfile.lock
pipenv shell          # or prefix each command below with `pipenv run`
```

## Adding a term

A new term is a raw CSV from the registrar, saved in `CLASS_DATA/`. It goes through two steps.

### 1. Clean the raw file (`src/clean`)

```bash
python src/clean <raw_csv> <cleaned_csv> <term>
# e.g. python src/clean CLASS_DATA/SPR26_raw_data.csv CLASS_DATA/SPR26_cleaned_data.csv 1263
```

`<term>` is the University's term ID, shown beside each term on the [class schedule production calendar](https://classroom.umn.edu/scheduling/classes/production-calendar): the year minus 1900, then `3` for spring, `5` for summer or `9` for fall (`1263` is Spring 2026).

The step drops the columns we do not use and the `NR` grade rows, pads `CLASS_SECTION` to three digits, rewrites instructor names from `Last,First` to `First Last`, and looks up sections with no instructor on [Schedule Builder](https://schedulebuilder.umn.edu) (`Unknown Instructor` when it has none). The cleaned file has these columns:

| Column Name    | Description                                                                                    |
|:---------------|:-----------------------------------------------------------------------------------------------|
| TERM           | The term ID of the grade term                                                                  |
| INSTITUTION    | The institution the class belongs to, sent to Schedule Builder with `CAMPUS`                   |
| CAMPUS         | The campus the class is offered on, such as `UMNTC`                                            |
| SUBJECT        | The department the class is offered from                                                       |
| CATALOG_NBR    | The course number of the class                                                                 |
| CLASS_SECTION  | The section this data belongs to, used only to trace back instructors                          |
| DESCR          | The class name, often abbreviated; the CourseInfo step replaces it for classes in the current catalog |
| CRSE_GRADE_OFF | The grade given for that class                                                                 |
| GRADE_HDCNT    | The number of students that received the grade listed in `CRSE_GRADE_OFF`                      |
| NAME           | The instructor for that set of grades; this is not always the professor and may be a TA        |
| INTERNET_ID    | The instructor's x500                                                                          |
| FULL_NAME      | `SUBJECT` and `CATALOG_NBR` joined by a space, such as `CSCI 2011`                             |

### 2. Load it into the database (`main.py`)

```bash
python main.py <cleaned_csv> [-dr] [-ds] [-dc]
# e.g. python main.py CLASS_DATA/SPR26_cleaned_data.csv            # grades plus all three updates
#      python main.py CLASS_DATA/SPR26_cleaned_data.csv -dr -ds -dc  # grades only, no live services
```

`main.py` adds the instructors, departments and grade distributions in the file (`src/generation/process.py`), then runs three updates over the whole database. A new term needs a run without the flags to get its catalog details and ratings. Each update has a flag that skips it:

- `-dc` skips CourseInfo (`src/enhance`): full class titles, descriptions, credits, catalog links and liberal education requirements from [courses.umn.edu](https://courses.umn.edu), for Twin Cities and Rochester classes in the catalog of the term the command is run in. Other classes keep what they have.
- `-dr` skips RateMyProfessor (`src/rmp`): the rating, difficulty and profile link of each instructor who taught a Twin Cities class (the only ones the site shows).
- `-ds` skips Student Rating of Teaching (`src/srt`): response-weighted averages per class from `SRT_DATA/main.csv` (see [SRT_DATA/README.md](SRT_DATA/README.md)).

Things to know:

- Grades are loaded only for terms the database has no grades for yet, so running a file twice does not count its grades twice. The three updates still run over the whole database on every run unless their flags skip them.
- A term's grades are stored all at once when its last class is processed. If a run stops partway through a term, nothing of that term is stored and the next run of the file loads it in full. A database left with part of a term by a run stopped before this was so still skips the rest of that term: put `ProcessedData.db` back as it was before that run, then run the file again.
- The run ends by compacting `ProcessedData.db` (SQLite `VACUUM`), so pages emptied by rewritten rows do not stay in the committed file.
- A department missing from `dept_mapping` in `mapping/mappings.py` stops the run; add its full name there first.
- CourseInfo and RateMyProfessor call live services and are slow on the full database. RateMyProfessor often has no match, as many instructors are not listed or are listed under another spelling; those are for RateMyProfessor to correct.

## Sections with fewer than 10 students

The registrar withholds the grades of a section with fewer than ten students and lists those sections apart (an `Excluded` sheet or file), with the instructor and the head count. They are saved in `CLASS_DATA/` as `<term>_raw_data_excluded.csv` and loaded with their own two steps, after the term's grades:

```bash
python src/clean/small_sections.py <raw_csv> <cleaned_csv> <term>
# e.g. python src/clean/small_sections.py CLASS_DATA/FALL2025_raw_data_excluded.csv CLASS_DATA/FALL2025_cleaned_data_excluded.csv 1259
python small_sections.py <cleaned_csv> [<cleaned_csv> ...] --grades <cleaned_grades_csv> [<cleaned_grades_csv> ...] [-dc]
# e.g. python small_sections.py CLASS_DATA/*_cleaned_data_excluded.csv --grades $(grep -l INTERNET_ID CLASS_DATA/*_clean*_data.csv)
```

- The clean step keeps one row per section with `TERM`, `CAMPUS`, `SUBJECT`, `CATALOG_NBR` (without the padding a few three-digit numbers come with), `DESCR`, `CLASS_HDCNT`, `NAME` and `INTERNET_ID`. A section listed without an instructor becomes `Unknown Instructor`; Schedule Builder is not asked.
- The load step stores one row per class, instructor and term (`smallsectionterm`: the number of sections and their students), which the class page lists under its grades. A row that is already stored is left as it is, so a file can be loaded again.
- Each row keeps the instructor's name and x500 as the registrar lists them, and two spellings under one x500 are one person on the class page. The run ends by deciding again, for the stored rows of every term, which professor each points at (`professor_id`, the link to their page, whose name the class page then shows): one only when the `--grades` files show that professor under the row's x500 and no other. Two people who share a name, or an instructor without an x500, stay listed without a link; a row is linked once its instructor has been graded, and unlinked once its professor has been graded under a second x500. So always pass every grade file that has an `INTERNET_ID` column (Spring 2023 onwards, `SUM2025_clean_data.csv` among them), as in the example, not only the term being loaded; a run given fewer unlinks the instructors the missing files prove.
- The run ends with the CourseInfo update of `main.py`, for the classes without grades only: each one in the catalog of the term the command is run in takes its full title, description, credits, catalog link and liberal education requirements from it, and the others keep the registrar's title. `-dc` skips it, as it calls a live service; classes with grades are left to `main.py`.
- A class that has never had grades is stored with no students and the title of its latest term in the files, so that it has a page that lists these sections and is found by search; pass every file to one run so that title is the latest. No department page or data API lists it. When it gets grades in a later term they are added to that same class. A department that is not stored yet is stored with its class, under its name in `dept_mapping` or, when it has none there, under its code alone.

## Changing data that is already in the database

`ProcessedData.db` is committed, so a fix to stored data (a renamed department, merged instructors) is an [Alembic](https://alembic.sqlalchemy.org) migration in `alembic/versions`, with the tables defined in `db/Models.py`:

```bash
alembic current        # the revision the database is at
alembic upgrade head   # apply the migrations it does not have yet
```

A migration that rebuilds or empties a table leaves the old pages in the file as empty space; end it with `VACUUM` as `a7d3c9e1f528` does (a test fails once a twentieth of the file is empty pages).

With no `ProcessedData.db` in place, `alembic upgrade head` builds an empty one with the same tables and indexes.

## Tests

```bash
pipenv install --dev   # also installs pytest
python -m pytest
```
