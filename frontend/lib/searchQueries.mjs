import { TWIN_CITIES } from "./campus.mjs";
import { CLASS_HAS_GRADES_SQL } from "./classQueries.mjs";
import { DEPARTMENT_HAS_CLASSES_SQL } from "./departmentQueries.mjs";

const COMBINING_MARKS = /\p{M}/gu;

// Text pasted from a web page or a document can carry characters that cannot be
// seen: zero-width spaces, soft hyphens, direction marks, control characters.
// No stored name has one. Tabs, line breaks and the byte order mark are among
// them too, but count as spaces (see withoutSpaces).
export const withoutInvisibleCharacters = (text) =>
  text.replace(/(?!\s)[\p{Cc}\p{Cf}]/gu, "");

// No instructor is stored with a typographic apostrophe.
export const withStraightApostrophes = (text) => text.replace(/[‘’ʼ]/g, "'");

/**
 * Text as it is searched: letters without their accents and typographic
 * quotes as straight ones, so that "O’Loughlin" finds O'Loughlin and
 * "sepulveda" finds Sepúlveda. Characters that only look different are the
 * plain ones too, so the full-width "ＣＳＣＩ ２０２１" of a Japanese or Chinese
 * keyboard finds CSCI 2021.
 */
export const toPlainText = (text) =>
  withStraightApostrophes(
    withoutInvisibleCharacters(text)
      .normalize("NFKD")
      .replace(COMBINING_MARKS, "")
      .normalize("NFC")
  ).replace(/[“”]/g, '"');

// The search as it was typed, for the names that hold it with its accents and
// come first: its full-width characters are the plain ones here too.
export const toTypedText = (text) =>
  withoutInvisibleCharacters(text).normalize("NFKC");

// SQLite cannot ignore accents and only ignores case for ASCII, so the few
// stored names that are not plain ASCII are read once with these, and their
// plain text is given to each search as $plain_names (see toPlainNames).
const HAS_NON_ASCII = "GLOB '*[^ -~]*'";

export const ACCENTED_CLASS_NAMES_SQL = `
      SELECT id, class_desc AS name
      FROM classdistribution
      WHERE class_desc ${HAS_NON_ASCII}`;

export const ACCENTED_INSTRUCTOR_NAMES_SQL = `
      SELECT id, name
      FROM professor
      WHERE name ${HAS_NON_ASCII}`;

export const toPlainNames = (rows) =>
  JSON.stringify(rows.map(({ id, name }) => [id, toPlainText(name)]));

// An abbreviation is stored with its periods, as in "U.S. History" and "LL.M.
// Contract Drafting", and often typed without them. It is one or two letters
// and a period, once or more, then one or two letters: "Web 2.0" and the
// initial of "Katherine E. Nash" are not one. "U. S. Foreign Relations Law"
// has a space in it, and is one because its last letter has a period too.
const DOTTED_ABBREVIATION =
  /(?<![\p{L}\p{N}.])(?:(?:\p{L}{1,2}\.)+\p{L}{1,2}(?![\p{L}\p{N}])\.?|(?:\p{L}{1,2}\. ?)+\p{L}{1,2}\.(?![\p{L}\p{N}]))/gu;

export const withoutAbbreviationPeriods = (text) =>
  text.replace(DOTTED_ABBREVIATION, (abbreviation) =>
    abbreviation.replace(/[. ]/g, "")
  );

// The few symbols a title is written with are not typed either. Square
// brackets are inside a word: "[R]evolutions" is typed "revolutions". A number
// sign and an at sign have a word on each side: "Classroom #1" is typed
// "classroom 1" and "Design@Minnesota" is typed "design minnesota".
export const withoutSymbols = (text) =>
  text.replace(/[[\]]/g, "").replace(/[#@]/g, " ");

const toRespelledName = (name) =>
  withoutSymbols(withoutAbbreviationPeriods(name));

// SQLite cannot tell an abbreviation from any other period, so the stored
// titles with a period or a symbol are read once with this, and those that
// hold an abbreviation or a symbol are given to each search without its
// periods and symbols as $respelled_names (see toRespelledNames).
// A "]" is one of the characters of a GLOB list when it comes first in it.
export const RESPELLED_CLASS_NAMES_SQL = `
      SELECT id, class_desc AS name
      FROM classdistribution
      WHERE class_desc LIKE '%.%' OR class_desc GLOB '*[][#@]*'`;

export const toRespelledNames = (rows) =>
  JSON.stringify(
    rows
      .map(({ id, name }) => [id, toPlainText(name)])
      .filter(([, name]) => toRespelledName(name) !== name)
      .map(([id, name]) => [id, toRespelledName(name)])
  );

// A hyphenated name or word is often typed as one word: "aldawood" for Adel
// Al-Dawood, "prethesis" for Doctoral Pre-Thesis Credits. The few names with a
// hyphen are read once with these, and a search that finds fewer names than
// are shown looks at them again as $hyphen_free_names (see toHyphenFreeNames).
export const SEARCH_LIMIT = 10;

export const HYPHENATED_CLASS_NAMES_SQL = `
      SELECT id, class_desc AS name
      FROM classdistribution
      WHERE INSTR(class_desc, '-') > 0`;

export const HYPHENATED_INSTRUCTOR_NAMES_SQL = `
      SELECT id, name
      FROM professor
      WHERE INSTR(name, '-') > 0`;

const toLettersAndDigits = (text) =>
  toPlainText(text)
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

const MARK_BEFORE_HYPHEN = /[^\p{L}\p{N}\s]\s*$/u;
const MARK_AFTER_HYPHEN = /^\s*[^\p{L}\p{N}\s]/u;

// A name without its hyphens as letters and digits, and where in it each
// hyphen was. A hyphen with a mark next to it, as in "U.S.-China", is typed
// over with that mark, which is not among the letters.
const toJoinedName = (name) => {
  const parts = name.split("-");
  const letters = parts.map(toLettersAndDigits);
  const text = letters.join("");
  const hyphens = parts
    .slice(0, -1)
    .map((part, index) => ({
      at: letters.slice(0, index + 1).join("").length,
      hasMarkBefore: MARK_BEFORE_HYPHEN.test(part),
      hasMarkAfter: MARK_AFTER_HYPHEN.test(parts[index + 1]),
    }))
    .filter(({ at }) => at > 0 && at < text.length);
  return { text, hyphens };
};

// Each name on two lines, without its hyphens and then as it is written, so
// its words are found either way and nothing is found across the two.
// "params" stand for the names of a search, which then looks at the lines the
// way it looks at a name, and "joined" tells which searches need to (see
// isTypedWithoutHyphen).
const toHyphenFreeLines = (rows) =>
  rows.map(({ id, name }) => ({
    id,
    name: `${name.replaceAll("-", "")} \n ${name}`,
  }));

export const toHyphenFreeNames = (rows) => {
  const names = toHyphenFreeLines(rows);
  return {
    joined: rows.map(({ name }) => toJoinedName(name)),
    params: {
      $hyphen_free_names: JSON.stringify(
        names.map(({ id, name }) => [id, name])
      ),
      $plain_names: toPlainNames(
        names.filter(({ name }) => toPlainText(name) !== name)
      ),
    },
  };
};

export const toHyphenFreeClassNames = (rows) => {
  const { joined, params } = toHyphenFreeNames(rows);
  return {
    joined,
    params: {
      ...params,
      $respelled_names: toRespelledNames(toHyphenFreeLines(rows)),
    },
  };
};

// The typed letters are the ones of the name from where they start, as far as
// both go: "start" is where in the name their first letter is, and is before
// the name when a class code is typed before a title.
const lettersAgree = (typed, text, start) => {
  const from = Math.max(0, -start);
  const to = Math.min(typed.length, text.length - start);
  return (
    from < to && typed.slice(from, to) === text.slice(start + from, start + to)
  );
};

// The typed letters lie over a hyphen of the name: they hold the letter before
// it and the one after it side by side, and the letters around those are the
// ones of the name. Next to a mark, they start or end at the hyphen.
const liesOverHyphen = (typed, { text, hyphens }) =>
  hyphens.some(({ at: hyphen, hasMarkBefore, hasMarkAfter }) => {
    if (hasMarkBefore && lettersAgree(typed, text, hyphen)) return true;
    if (hasMarkAfter && lettersAgree(typed, text, hyphen - typed.length)) {
      return true;
    }
    const pair = text.slice(hyphen - 1, hyphen + 1);
    for (
      let at = typed.indexOf(pair);
      at !== -1;
      at = typed.indexOf(pair, at + 1)
    ) {
      if (lettersAgree(typed, text, hyphen - 1 - at)) return true;
    }
    return false;
  });

// Only a search with a word, or the whole of it, typed over a hyphen of one of
// the names can find a name without its hyphens that it does not find as
// written, so the others are not run again. A typed hyphen stands for any
// character (see typedWordsSql), so a search with one always is.
export const isTypedWithoutHyphen = (search, joinedNames) => {
  if (search.includes("-")) return true;
  const plain = toPlainText(search).toUpperCase();
  const typed = [
    ...new Set(
      [plain, ...plain.split(/\s+/), ...plain.split(/[^\p{L}\p{N}]+/u)].map(
        toLettersAndDigits
      )
    ),
  ].filter((letters) => letters !== "");
  return joinedNames.some((name) =>
    typed.some((letters) => liesOverHyphen(letters, name))
  );
};

// The names of a table with a hyphen, as the rows of that table: "name" is the
// column with the name, and holds the two lines.
const hyphenFreeRows = (table, name, columns) => `(
        SELECT ${[...columns, name]
          .map((column) => `${table}.${column}`)
          .join(", ")} AS written,
          hyphen_free_names.name AS ${name}
        FROM (
          SELECT
            json_extract(value, '$[0]') AS id,
            json_extract(value, '$[1]') AS name
          FROM json_each($hyphen_free_names)
        ) AS hyphen_free_names
        JOIN ${table} ON ${table}.id = hyphen_free_names.id
      ) AS ${table}`;

// found is what a search of the names as they are written returned, in the
// order it stays in, and findWithoutHyphens runs the search of the names with a
// hyphen, which finds the names in "found" again. toKey is what tells two
// results apart.
export const withHyphenFreeMatches = async (
  found,
  findWithoutHyphens,
  toKey
) => {
  if (found.length >= SEARCH_LIMIT) return found;
  const keys = new Set(found.map(toKey));
  return [
    ...found,
    ...(await findWithoutHyphens()).filter((row) => !keys.has(toKey(row))),
  ].slice(0, SEARCH_LIMIT);
};

// searches are the ones run for a search, in the order they were run, each
// with what it found in the names as written and its findWithoutHyphens. The
// last one is the one whose results are shown. When none found a name as
// written, the first to find one without its hyphens is shown instead: a title
// typed in full without its hyphen is found before one of its words is taken
// for a department.
export const withHyphenFreeMatchesOf = (searches, toKey) => {
  const shown = searches.at(-1);
  return shown.asWritten.length > 0
    ? withHyphenFreeMatches(shown.asWritten, shown.findWithoutHyphens, toKey)
    : searches.reduce(
        async (found, { findWithoutHyphens }) =>
          (await found).length > 0
            ? found
            : withHyphenFreeMatches([], findWithoutHyphens, toKey),
        Promise.resolve([])
      );
};

const PLAIN_NAMES_SQL = `
      WITH plain_names(id, name) AS MATERIALIZED (
        SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]')
        FROM json_each($plain_names)
      )`;

// The search is looked for as it was typed, so a title in respelled_names is
// looked at as it is written and as it is respelled: "U.S. history" and "us
// history" both find "Topics in U.S. History".
const RESPELLED_NAMES_SQL = `,
      respelled_names(id, name) AS MATERIALIZED (
        SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]')
        FROM json_each($respelled_names)
      )`;

// A plain search that matches a stored name also matches its plain form, so
// only the names in plain_names need a second look.
// searchedText is the name as SQL, in the form the search is looked for in.
const nameMatchesSearch = (name, searchedText = (text) => text) => `(
          REPLACE(${searchedText(name)}, ' ', '') LIKE $search ESCAPE $escape
          OR id IN (
            SELECT id
            FROM plain_names
            WHERE REPLACE(${searchedText("name")}, ' ', '')
              LIKE $search ESCAPE $escape
          )
        )`;

// What the search found before accents and curly quotes were ignored comes
// first, so that "Lê" still shows Adam Lê ahead of every name with "le" in it.
const matchesAsTyped = (name) => `(
          $typed_search <> $search
          AND REPLACE(${name}, ' ', '') LIKE $typed_search ESCAPE $escape
        )`;

// The words of a search, for the names looked for word by word.
// $word_searches holds a "contains" pattern for each word, and the pattern
// for a word at the start of one is made by putting a space before the word.
// A hyphen counts as a space in the typed words and in the names, so a typed
// one stands for any character where a word is looked for anywhere.
// otherSpelling is the pattern, as SQL, for another way a name writes the word
// held by the pattern "value", or NULL when it is only written as typed.
const typedWordsSql = (otherSpelling = "NULL") => `
      typed_words(anywhere, at_start, other_spelling) AS MATERIALIZED (
        SELECT
          REPLACE(value, '-', '_'),
          '% ' || REPLACE(SUBSTR(value, 2), '-', ' '),
          ${otherSpelling}
        FROM json_each($word_searches)
      )`;

// nameWords is the name as SQL, with a space wherever a word starts, and
// otherSpellingWords the part of it where a word is also found in its other
// spelling.
const hasEveryTypedWord = (
  nameWords,
  otherSpellingWords = nameWords
) => `NOT EXISTS (
            SELECT 1
            FROM typed_words
            WHERE ' ' || ${nameWords} NOT LIKE at_start ESCAPE $escape
              AND (
                other_spelling IS NULL
                OR ' ' || ${otherSpellingWords} || ' '
                  NOT LIKE other_spelling ESCAPE $escape
              )
          )`;

// A title writes "and" as a word or as "&", always with spaces around it, and
// a search finds both with either: "surveying and mapping" finds Surveying &
// Mapping. A typed "&" is the word "and" (see toClassWords), and only the whole
// word is also looked for as "&": "an" is not.
//
// The number of a title is typed as a digit where the title has a Roman
// numeral, and the other way round: "calculus 2" is Calculus II. A typed word
// that is such a number also finds the other one, as a whole word of a title:
// "1" is "I" but not the "I" that starts "III". $numeral_searches holds the
// pattern for it, or null, for each word of $word_searches.
const AND_AS_AMPERSAND = "WHEN '%and%' THEN '% & %'";

const CLASS_TYPED_WORDS_SQL = typedWordsSql(
  `CASE value
            ${AND_AS_AMPERSAND}
            ELSE json_extract($numeral_searches, '$[' || key || ']')
          END`
);

// A hyphen, a period or a colon typed inside the class code a search starts
// with is ignored, so that "csci-1133" and "csci.1133" find CSCI 1133. One
// later on, as in "COVID-19", is part of a title.
export const toClassSearchText = (text) =>
  text.replace(/^([a-z]+)[-.:](?=\d)/i, "$1");

const CLASS_CODE = "dept_abbr || course_num";

const CLASS_PLAIN_NAME =
  "COALESCE((SELECT name FROM plain_names WHERE id = classdistribution.id), class_desc)";

const CLASS_RESPELLED_NAME =
  "COALESCE((SELECT name FROM respelled_names WHERE id = classdistribution.id), '')";

const CLASS_MATCHES_CODE_OR_TITLE = `(
          ${CLASS_CODE} LIKE $search ESCAPE $escape
          OR ${nameMatchesSearch("class_desc")}
          OR id IN (
            SELECT id
            FROM respelled_names
            WHERE REPLACE(name, ' ', '') LIKE $search ESCAPE $escape
          )
        )`;

// A possessive is often typed without its apostrophe, so the words of a title
// are looked at with its apostrophes and without them: "women's history" and
// "womens history" both find "Women's History".
const withoutApostrophes = (title) => `REPLACE(${title}, '''', '')`;

// A class is printed as "CSCI 1133: Title" on its page and as
// "CSCI 1133 - Title" in the results. Text copied from either holds the whole
// code, followed by some of the title. A search longer than the two together
// (a plain title is never longer than the stored one) cannot be either, and is
// not scanned for the code. The title is also the one without its apostrophes:
// "law6034womens" is LAW 6034, "Women's Legal History".
const CLASS_MATCHES_CODE_WITH_TITLE = `(
          LENGTH($class_typed) <= LENGTH(${CLASS_CODE} || ':' || class_desc)
          AND INSTR(UPPER($class_typed), ${CLASS_CODE}) > 0
          AND (${["", ":", "-"]
            .flatMap((separator) =>
              [
                CLASS_PLAIN_NAME,
                CLASS_RESPELLED_NAME,
                withoutApostrophes(CLASS_PLAIN_NAME),
                withoutApostrophes(CLASS_RESPELLED_NAME),
              ].map(
                (name) => `
            ${CLASS_CODE} || '${separator}' || REPLACE(${name}, ' ', '')
              LIKE $class_search ESCAPE $escape`
              )
            )
            .join(" OR ")}
          )
        )`;

const CLASS_MATCHES_SEARCH = `(
          ${CLASS_MATCHES_CODE_OR_TITLE}
          OR ${CLASS_CODE} LIKE $class_search ESCAPE $escape
          OR ${CLASS_MATCHES_CODE_WITH_TITLE}
        )`;

// A class is often typed with the words of its title shortened, apart or in
// another order, so a search of several words also finds the classes in which
// every one of them starts a word of the title: "intro to psych" finds
// Introduction to Psychology. Punctuation typed between the words counts as a
// space (see toClassWords), and a word of a title also starts after a hyphen, a slash, a bracket,
// a quote, an apostrophe, a colon or a comma.
const TITLE_WORD_MARKS = ["-", "/", "(", ")", '"', "'", ":", ","];

// The words of a title with an apostrophe are given twice, on two lines: first
// with the two the apostrophe makes of "Women's", "Women" and "s", then with
// the one it is typed as without it, "Womens". No typed word holds a line
// break, so none is found across the two lines, and a space ends the first
// line as it ends its other words.
const withApostropheFreeLine = (title) => `${title} || CASE
            WHEN INSTR(${title}, '''') > 0
              THEN ' ' || char(10) || ' ' || ${withoutApostrophes(title)}
            ELSE ''
          END`;

const classTitleWords = (title) =>
  TITLE_WORD_MARKS.reduce(
    (words, mark) => `REPLACE(${words}, '${mark.replace("'", "''")}', ' ')`,
    title
  );

// A department's name is matched with the spaces as typed, so that
// "computer science" finds Computer Science. Its code is matched with them
// removed, like the class and instructor searches.
const DEPARTMENT_MATCHES_SEARCH = `(
          dept_name LIKE $name_search ESCAPE $escape
          OR dept_abbr LIKE $search ESCAPE $escape
        )`;

// A hyphen of a name is typed, left out or typed as a space, each one on its
// own: "speech languagehearing" is Speech-Language-Hearing. hyphen_starts
// holds, for a name with hyphens, the name and what follows each hyphen.
const HYPHEN_STARTS_SQL = `
      hyphen_starts(name, rest) AS (
        SELECT DISTINCT dept_name, dept_name
        FROM departmentdistribution
        WHERE dept_name LIKE '%-%'
        UNION
        SELECT name, SUBSTR(rest, INSTR(rest, '-') + 1)
        FROM hyphen_starts
        WHERE INSTR(rest, '-') > 0
      )`;

// The words of a name are given on several lines: first with the two a hyphen
// makes of "Inter-College", then, from the start and from each hyphen on, with
// the one they are typed as without it, "InterCollege" (see
// withApostropheFreeLine).
const departmentNameWords = (name) => `${classTitleWords(name)} || COALESCE(
            (
              SELECT GROUP_CONCAT(
                ' ' || char(10) || ' ' || ${classTitleWords(
                  "REPLACE(rest, '-', '')"
                )},
                ''
              )
              FROM hyphen_starts
              WHERE hyphen_starts.name = ${name}
            ),
            ''
          )`;

// A name is often typed without its punctuation or with the other spelling of
// its "and", so a search also finds the departments in which every one of its
// words starts a word of the name, like a class by its title (see
// toDepartmentWords): "ecology evolution and behavior" finds Ecology,
// Evolution, and Behavior.
const DEPARTMENT_HAS_EVERY_WORD = `(
          json_array_length($word_searches) > 0
          AND ${hasEveryTypedWord(departmentNameWords("dept_name"))}
        )`;

// Only 10 are shown, so the departments found by the search as typed come
// first, in the order they had before its words were looked for one by one:
// exact matches, then those that start with the search.
export const DEPARTMENT_SEARCH_SQL = `WITH RECURSIVE ${typedWordsSql(
  `CASE value ${AND_AS_AMPERSAND} END`
)},${HYPHEN_STARTS_SQL}
      SELECT dept_abbr, dept_name
      FROM departmentdistribution
      WHERE 
        ${DEPARTMENT_HAS_CLASSES_SQL} AND
        (
          ${DEPARTMENT_MATCHES_SEARCH}
          OR ${DEPARTMENT_HAS_EVERY_WORD}
        ) AND
        campus == "${TWIN_CITIES}"
      ORDER BY
        ${DEPARTMENT_MATCHES_SEARCH} DESC,
        (
          dept_abbr = $typed COLLATE NOCASE
          OR dept_name = $typed_name COLLATE NOCASE
        ) DESC,
        (
          INSTR(UPPER(dept_abbr), UPPER($typed)) = 1
          OR INSTR(UPPER(dept_name), UPPER($typed_name)) = 1
        ) DESC,
        dept_abbr
      LIMIT 10`;

// The words a class is found by. The classes are still sorted by the words of
// the title as it is written (see CLASS_STARTS_WITH_SEARCH), so a search that
// found a class before finds it at the same place.
const classTitleWordsEitherWay = (title) =>
  classTitleWords(withApostropheFreeLine(title));

// The search as it is looked for at the start of a word of a title: its spaces
// stay, and its marks are spaces like those of the title. A mark typed first
// starts no word, so "/" alone is every title rather than those with two spaces.
export const toClassTitleStart = (text) =>
  TITLE_WORD_MARKS.reduce(
    (words, mark) => words.replaceAll(mark, " "),
    text.trim().replace(/\s+/g, " ")
  ).trimStart();

// A word is also typed with a space inside it, and the search finds it without
// its spaces: "w ar" is "war". This is the search as one word, or null when it
// was typed as one, which the query does not look for again.
export const toJoinedClassTitleStart = (text) => {
  const joined = toClassTitleStart(text.replace(/\s+/g, ""));
  return joined === toClassTitleStart(text) ? null : joined;
};

const startsTitleWord = (title, search) =>
  `' ' || ${classTitleWords(title)} LIKE ${search} ESCAPE $escape`;

const otherNameStartsTitleWord = (search) => `id IN (
            SELECT id
            FROM plain_names
            WHERE ${startsTitleWord("name", search)}
            UNION ALL
            SELECT id
            FROM respelled_names
            WHERE ${startsTitleWord("name", search)}
          )`;

// One word alone is not looked up by its words (see toClassWords), so a title
// with an apostrophe is also found where it holds the search without its
// apostrophes, at the start of a word: "womens" finds "Women's Health", and so
// does "wom ens", typed with a space inside it (see toJoinedClassTitleStart). Letters
// on both sides of an apostrophe that start no word find nothing, and neither
// does a search of marks alone, which starts every word.
const startsWordWithoutApostrophes = (title) => `(
            INSTR(${title}, '''') > 0
            AND REPLACE(${withoutApostrophes(title)}, ' ', '')
              LIKE $search ESCAPE $escape
            AND (
              ${startsTitleWord(
                withoutApostrophes(title),
                "$title_start_search"
              )}
              OR ${startsTitleWord(
                withoutApostrophes(title),
                "$joined_title_start_search"
              )}
            )
          )`;

const CLASS_STARTS_WORD_WITHOUT_APOSTROPHES = `(
          ${startsWordWithoutApostrophes("class_desc")}
          OR id IN (
            SELECT id
            FROM plain_names
            WHERE ${startsWordWithoutApostrophes("name")}
            UNION ALL
            SELECT id
            FROM respelled_names
            WHERE ${startsWordWithoutApostrophes("name")}
          )
        )`;

// A search that starts the code of a class or a word of its title is what was
// most likely meant: "war" is a title about war before "Software", and "ee" the
// EE and EEB classes before "Meets". $title_start_search is the pattern for
// toClassTitleStart after a space, and $class_search without its first
// wildcard is the pattern for the start of a code. Like nameMatchesSearch, the
// classes in plain_names and respelled_names get a second look.
// The words as they were typed come before the search as one word
// ($joined_title_start_search, for toJoinedClassTitleStart): "in tr" is
// "Economies in Transition" before "Introduction".
// It is a CASE because, unlike OR, it stops at the first that holds when the
// classes are sorted.
const CLASS_STARTS_WITH_SEARCH = `CASE
          WHEN ${CLASS_CODE} LIKE SUBSTR($class_search, 2) ESCAPE $escape THEN 2
          WHEN ${startsTitleWord("class_desc", "$title_start_search")} THEN 2
          WHEN ${otherNameStartsTitleWord("$title_start_search")} THEN 2
          WHEN $joined_title_start_search IS NULL THEN 0
          WHEN ${startsTitleWord(
            "class_desc",
            "$joined_title_start_search"
          )} THEN 1
          ELSE ${otherNameStartsTitleWord("$joined_title_start_search")}
        END`;

// The title that is the whole search is the class that was typed, however
// few students took it: "physiology" is INMD 6814, "Physiology", before the
// ten larger classes with the word in their title. $search without its
// wildcards is the pattern for it.
const CLASS_TITLE_IS_SEARCH = `(
          REPLACE(class_desc, ' ', '')
            LIKE SUBSTR($search, 2, LENGTH($search) - 2) ESCAPE $escape
        )`;

// Every typed word, to look for the parts of a code among them.
const TYPED_CODE_WORDS_SQL = `,
      typed_code_words(word) AS MATERIALIZED (
        SELECT value FROM json_each($code_words)
      )`;

const isTypedWord = (word) =>
  `LOWER(${word}) IN (SELECT word FROM typed_code_words)`;

// The number of JOUR 3101W and the letter after it.
const COURSE_DIGITS = "RTRIM(course_num, 'HVW')";
const COURSE_LETTER = "LTRIM(course_num, '0123456789')";

// The whole code of a class is typed in one word ("csci4041"), in two
// ("csci 4041") or, with a letter, in three ("jour 3101 w"). The "w" of
// "writing" is not a typed word, so it does not make a code that of JOUR 3101W.
// The words of a code are looked for one by one, so that "law business law
// 3050" finds LAW 3050, and among all the typed words: in "psy 1001 psychology"
// the title is not looked up by "psy" (see toClassWords).
const CLASS_CODE_IS_TYPED = `(
              ${isTypedWord(CLASS_CODE)}
              OR (
                ${isTypedWord("dept_abbr")}
                AND (
                  ${isTypedWord("course_num")}
                  OR (
                    ${isTypedWord(COURSE_DIGITS)}
                    AND ${isTypedWord(COURSE_LETTER)}
                  )
                )
              )
            )`;

const hasEveryTypedClassWord = (title) =>
  hasEveryTypedWord(classTitleWordsEitherWay(title));

const CLASS_TITLE = `${CLASS_PLAIN_NAME} || ' ' || ${CLASS_RESPELLED_NAME}`;

// Every typed number is in the title the way it was typed, or the whole code
// of the class is typed. Only 10 classes are shown, so those come before the
// classes that write a number the other way, and a search shows the classes it
// showed before the two were the same number.
const CLASS_HAS_NUMBERS_AS_TYPED = `(
          ${CLASS_CODE_IS_TYPED}
          OR NOT EXISTS (
            SELECT 1
            FROM json_each($numeral_searches) AS numeral
            WHERE
              numeral.value IS NOT NULL
              AND ' ' || ${classTitleWords(
                CLASS_PLAIN_NAME
              )} NOT LIKE '% ' || SUBSTR(
                json_extract($word_searches, '$[' || numeral.key || ']'),
                2
              ) ESCAPE $escape
          )
        )`;

// Like INSTRUCTOR_HAS_EVERY_WORD, one word is looked for before the rest, and
// the classes in plain_names and respelled_names get a second look. A class
// whose whole code is typed is also found with the parts of the code among the
// words of its title: "csci 4041 data algorithms" and "csci4041 data" find
// CSCI 4041, Algorithms and Data Structures. No words are given when there is
// nothing for them to find (see toClassWords).
const CLASS_HAS_EVERY_WORD = `(
          json_array_length($word_searches) > 0
          AND (
            (
              ${withApostropheFreeLine("class_desc")} LIKE COALESCE(
                (
                  SELECT anywhere
                  FROM typed_words
                  WHERE other_spelling IS NULL
                  LIMIT 1
                ),
                '%'
              ) ESCAPE $escape
              AND ${hasEveryTypedClassWord("class_desc")}
            )
            OR id IN (
              SELECT id
              FROM plain_names
              WHERE ${hasEveryTypedClassWord("name")}
              UNION ALL
              SELECT id
              FROM respelled_names
              WHERE ${hasEveryTypedClassWord("name")}
            )
            OR (
              ${CLASS_CODE_IS_TYPED}
              AND ${hasEveryTypedWord(
                `dept_abbr || ' ' || course_num || ' ' || ${COURSE_LETTER} || ' ' || ${CLASS_CODE} || ' ' || ${classTitleWordsEitherWay(
                  CLASS_TITLE
                )}`,
                classTitleWordsEitherWay(CLASS_TITLE)
              )}
            )
          )
        )`;

// Classes found by their code or their title as typed come first, as they did
// before a hyphen in a code was ignored and a search could hold both. Those
// found only by the words of their title come last, so the classes a search
// already showed keep their order. Within each of those, the classes whose
// title is the whole search come first (see CLASS_TITLE_IS_SEARCH), then the
// classes of the department whose code is the search, as only 10 are shown: "me" is
// ME before the many titles with "Medical" or "Methods". Then come the classes
// whose code or one of whose title words starts with the search, before those
// that hold it in the middle of a word. No class is left out. The class whose
// code is the search comes before the ones whose code goes on with a letter:
// "phys 1301" is PHYS 1301 before PHYS 1301W, which more students took.
// A search without words to look up finds every class as typed, and the CASE
// keeps the sort from looking again. Among the classes found only by their
// words, those with every number as typed come first (see
// CLASS_HAS_NUMBERS_AS_TYPED). Classes tied on everything keep the order they
// were added in, whichever index the query reads them through.
// $department keeps the search to the classes of one department; null is all
// of them.
// The classes with grades come before those without (see
// CLASS_HAS_GRADES_SQL), in the order they have among themselves, so a class
// without grades only takes a place the others leave empty. $has_grades keeps
// the search to the classes with grades (1) or to those without (0); null is
// both, read in one pass.
export const CLASS_SEARCH_LIMIT = SEARCH_LIMIT;

const classSearchSql = (
  classes = "classdistribution",
  title = "class_desc",
  limit = CLASS_SEARCH_LIMIT
) => `${PLAIN_NAMES_SQL}${RESPELLED_NAMES_SQL},${CLASS_TYPED_WORDS_SQL}${TYPED_CODE_WORDS_SQL}
      SELECT
        dept_abbr || ' ' || course_num AS class_name,
        ${title} AS class_desc,
        NOT (${CLASS_HAS_GRADES_SQL}) AS no_grades
      FROM ${classes}
      WHERE campus == "${TWIN_CITIES}" AND
        ($department IS NULL OR dept_abbr = $department) AND
        ($has_grades IS NULL OR (${CLASS_HAS_GRADES_SQL}) = $has_grades) AND
        (
          ${CLASS_MATCHES_SEARCH}
          OR ${CLASS_STARTS_WORD_WITHOUT_APOSTROPHES}
          OR ${CLASS_HAS_EVERY_WORD}
        )
      ORDER BY
        no_grades,
        ${matchesAsTyped("class_desc")} DESC,
        ${CLASS_MATCHES_CODE_OR_TITLE} DESC,
        CASE
          WHEN json_array_length($word_searches) = 0 THEN 2
          WHEN ${CLASS_MATCHES_SEARCH} THEN 2
          ELSE ${CLASS_HAS_NUMBERS_AS_TYPED}
        END DESC,
        ${CLASS_TITLE_IS_SEARCH} DESC,
        dept_abbr = $class_typed COLLATE NOCASE DESC,
        ${CLASS_STARTS_WITH_SEARCH} DESC,
        ${CLASS_CODE} = $class_typed COLLATE NOCASE DESC,
        total_students DESC,
        id
      LIMIT ${limit}`;

export const CLASS_SEARCH_SQL = classSearchSql();

// The classes of a department by its code alone, only when none has grades: one
// with a page is found as a department instead.
export const CLASSES_OF_DEPARTMENT_WITHOUT_PAGE_SQL = `
      SELECT
        dept_abbr || ' ' || course_num AS class_name,
        class_desc,
        1 AS no_grades
      FROM classdistribution
      WHERE campus == "${TWIN_CITIES}"
        AND dept_abbr = $dept_code
        AND NOT EXISTS (
          SELECT 1
          FROM classdistribution
          WHERE campus == "${TWIN_CITIES}"
            AND dept_abbr = $dept_code
            AND ${CLASS_HAS_GRADES_SQL}
        )
      ORDER BY id
      LIMIT ${CLASS_SEARCH_LIMIT}`;

// The classes without grades whose whole code or whole title is the search
// ($class_typed, and $search without its wildcards): the class that was typed,
// which the classes with grades would otherwise push down or out. "ci 1903" is
// CI 1903 before ESCI 1903, and "islam" is LANG 1651, "Islam".
export const EXACT_CLASSES_WITHOUT_GRADES_SQL = `
      SELECT
        dept_abbr || ' ' || course_num AS class_name,
        class_desc,
        1 AS no_grades
      FROM classdistribution
      WHERE campus == "${TWIN_CITIES}"
        AND (
          ${CLASS_CODE} = $class_typed COLLATE NOCASE
          OR ${CLASS_TITLE_IS_SEARCH}
        )
        AND NOT (${CLASS_HAS_GRADES_SQL})
      ORDER BY total_students DESC, id
      LIMIT ${CLASS_SEARCH_LIMIT}`;

const toJoinedLowerCase = (text) => text.replace(/ /g, "").toLowerCase();

// Puts the classes without grades that are the search (see
// EXACT_CLASSES_WITHOUT_GRADES_SQL) before the other classes found, which
// keep their order. Only the classes with grades that lead the results with
// one of the typed titles as their whole title stay ahead of them.
export const withExactClassesFirst = (classes, exactClasses, typedTitles) => {
  if (exactClasses.length === 0) return classes;
  const titles = new Set(typedTitles.map(toJoinedLowerCase));
  const firstOther = classes.findIndex(
    (row) => row.no_grades || !titles.has(toJoinedLowerCase(row.class_desc))
  );
  const leading = firstOther === -1 ? classes.length : firstOther;
  const exactNames = new Set(exactClasses.map((row) => row.class_name));
  return [
    ...classes.slice(0, leading),
    ...exactClasses,
    ...classes.slice(leading).filter((row) => !exactNames.has(row.class_name)),
  ].slice(0, CLASS_SEARCH_LIMIT);
};

// The same search among the titles with a hyphen. The classes found as written
// are found again, so there are enough of the others to fill the results.
export const CLASS_HYPHEN_FREE_SEARCH_SQL = classSearchSql(
  hyphenFreeRows("classdistribution", "class_desc", [
    "id",
    "campus",
    "dept_abbr",
    "course_num",
    "total_students",
  ]),
  "written",
  2 * CLASS_SEARCH_LIMIT
);

// Exact matches come first here too, then names with any word that starts with
// the search, so that "kim" finds Minjung Kim as well as Kimberly Kosto. Each
// half of a hyphenated name is a word. Within each of those, instructors who
// taught the most students come first, like classes.
//
// A name is often typed without its apostrophe or periods, so neither counts
// in the typed text or in the names: "obrien" finds John O'Brien and "jb mayo"
// finds J.B. Mayo. A comma counts as a space: "Smith, John" is John Smith.
// So does any other mark that no name is stored with: "smith?" and "(smith)"
// find what "smith" does.
export const withoutInstructorMarks = (text) =>
  text.replace(/[,:;()"“”/?!]/g, " ");

export const toInstructorSearchText = (text) =>
  withoutInstructorMarks(text.replace(/['.]/g, ""));

const withoutNamePunctuation = (name) =>
  `REPLACE(REPLACE(${name}, '''', ''), '.', '')`;

const INSTRUCTOR_PLAIN_NAME = withoutNamePunctuation(
  "COALESCE((SELECT name FROM plain_names WHERE id = professor.id), name)"
);

const INSTRUCTOR_MATCHES_SEARCH = nameMatchesSearch(
  "name",
  withoutNamePunctuation
);

// Sections without a named instructor are stored under this name. Its page is
// one of the disabledPages, so a search has nothing to link it to.
const IS_UNKNOWN_INSTRUCTOR = `name = 'Unknown Instructor'`;

const INSTRUCTOR_STUDENTS_SQL = `(
          SELECT SUM(t.students)
          FROM distribution d, classdistribution c, termdistribution t
          WHERE
            d.professor_id = professor.id AND
            d.class_id = c.id AND
            c.campus == "${TWIN_CITIES}" AND
            t.dist_id = d.id
        )`;

// A name is often typed without the middle name it is stored with, or last
// name first, so a search of several words also finds the names in which every
// one of them starts a word: "Sarah Smith" finds Sarah Wojnicki Smith. A single
// word that starts a word of a name is found in it as typed.
const instructorNameWords = (name) =>
  `REPLACE(${withoutNamePunctuation(name)}, '-', ' ')`;

// Few names hold any one typed word, so one is looked for before the rest: a
// subquery for every name would double the time a search takes. Like
// nameMatchesSearch, the names in plain_names get a second look.
const INSTRUCTOR_HAS_EVERY_WORD = `(
          json_array_length($word_searches) > 1
          AND (
            (
              ${withoutNamePunctuation("name")}
                LIKE (SELECT anywhere FROM typed_words LIMIT 1) ESCAPE $escape
              AND ${hasEveryTypedWord(instructorNameWords("name"))}
            )
            OR id IN (
              SELECT id
              FROM plain_names
              WHERE ${hasEveryTypedWord(instructorNameWords("name"))}
            )
          )
        )`;

// Names that hold the search as it was typed come first, in the order they had
// before its words were looked for one by one.
const instructorSearchSql = (
  instructors = "professor",
  name = "name",
  limit = SEARCH_LIMIT
) => `${PLAIN_NAMES_SQL},${typedWordsSql()}
      SELECT id, ${name} AS name
      FROM ${instructors}
      WHERE
        NOT ${IS_UNKNOWN_INSTRUCTOR} AND
        (
          ${INSTRUCTOR_MATCHES_SEARCH}
          OR ${INSTRUCTOR_HAS_EVERY_WORD}
        ) AND
        EXISTS (
          SELECT 1
          FROM distribution d, classdistribution c
          WHERE d.professor_id = professor.id AND d.class_id = c.id AND c.campus == "${TWIN_CITIES}"
        )
      ORDER BY
        ${INSTRUCTOR_MATCHES_SEARCH} DESC,
        ${matchesAsTyped("name")} DESC,
        REPLACE(${INSTRUCTOR_PLAIN_NAME}, ' ', '') = $typed COLLATE NOCASE DESC,
        INSTR(
          ' ' || REPLACE(UPPER(${INSTRUCTOR_PLAIN_NAME}), '-', ' '),
          ' ' || REPLACE(UPPER($typed_name), '-', ' ')
        ) > 0 DESC,
        ${INSTRUCTOR_STUDENTS_SQL} DESC
      LIMIT ${limit}`;

export const INSTRUCTOR_SEARCH_SQL = instructorSearchSql();

// The same search among the names with a hyphen (see
// CLASS_HYPHEN_FREE_SEARCH_SQL).
export const INSTRUCTOR_HYPHEN_FREE_SEARCH_SQL = instructorSearchSql(
  hyphenFreeRows("professor", "name", ["id"]),
  "written",
  2 * SEARCH_LIMIT
);

// A pasted search can carry non-breaking spaces, tabs or line breaks, so every
// kind of whitespace counts as a space here, like it does in isBlankSearch.
export const withoutSpaces = (text) => text.replace(/\s/g, "");

export const withSingleSpaces = (text) => text.trim().replace(/\s+/g, " ");

// The words of a search that withSingleSpaces has been through, each one once
// whatever its case: a word typed again finds nothing more.
export const toDistinctWords = (text) => [
  ...new Set(text.toLowerCase().split(" ")),
];

// A title holds 255 characters at most, and a code adds four words of 19
// characters in all (see CLASS_HAS_EVERY_WORD).
const MAX_CLASS_WORDS_LENGTH = 274;

// A period that ends a word is left out, as in "intro. psych.", and so is one
// between the letters and the number of a code, as in "csci.4041"; any other
// inside a word stays, as in "U.S". An "&" is the word "and", with or without
// spaces around it. Typographic quotes are marks like the straight ones, for the
// text of a search as it was typed (see withoutMarksAroundOneWord).
const CLASS_WORD_MARKS = /[-,:;()"'“”‘’ʼ/?!]|\.(?=\s|$)|(?<=[a-z])\.(?=\d)/gi;

const toTypedClassWords = (text) =>
  withSingleSpaces(
    text.replaceAll("&", " and ").replace(CLASS_WORD_MARKS, " ")
  ).split(" ");

// One word alone is found as typed (see toClassWords), so one that finds no
// class with the marks typed around it is looked up without them: "calculus."
// and "(calculus)" find what "calculus" does. Marks alone, and a search they
// leave several words of, stay as typed.
// Taking a mark out can leave periods at the end of a word, as in
// "(calculus.)" and "calculus...", so those are taken out after it, with the
// periods a word starts with, as in "...calculus".
const PERIODS_AROUND_A_WORD = /(?<=^|\s)\.+|(?<!\.)\.+(?=\s|$)/g;

export const withoutMarksAroundOneWord = (text) => {
  const word = withSingleSpaces(
    text.replace(CLASS_WORD_MARKS, " ").replace(PERIODS_AROUND_A_WORD, " ")
  );
  return word === "" || word.includes(" ") ? text : word;
};

// Several words that find no class are looked up without the periods that end
// them, before a space, a mark or an "&": "glaciers, global warming..." and
// "(global warming...)" find what "glaciers, global warming" does. One word is
// looked up without the marks around it (see withoutMarksAroundOneWord).
// Periods alone stay as typed.
const PERIODS_ENDING_A_WORD = /(?<!\.)\.+(?=[-\s&,:;()"'“”‘’ʼ/?!]|$)/g;

export const toLooserClassSearch = (text) => {
  const word = withoutMarksAroundOneWord(text);
  if (word !== text) return word;
  const words = text.replace(PERIODS_ENDING_A_WORD, "");
  return withoutSpaces(words) === "" ? text : words;
};

// A class is also typed with the name of its department where its code has the
// letters: "physics 1301" is PHYS 1301. These are the names as the words they
// are typed in, each with the code of its department, the longest first, so
// that "history of medicine 3001" is HMED rather than HIST. A name that is the
// code already is left out. A name with hyphens is also typed without any of
// them, as the department search takes it: "Inter-College Program" is
// "intercollege program" too.
const toTypedDepartmentNames = (departmentName) => {
  const [start, ...parts] = toPlainText(departmentName)
    .toLowerCase()
    .split("-");
  return parts
    .reduce(
      (names, part) =>
        names.flatMap((name) => [`${name} ${part}`, `${name}${part}`]),
      [start]
    )
    .map((name) => toTypedClassWords(name).join(" "));
};

export const toDepartmentNames = (rows) => {
  const codeOfName = new Map();
  rows.forEach(({ dept_abbr: code, dept_name: departmentName }) => {
    toTypedDepartmentNames(departmentName).forEach((name) => {
      if (name !== code.toLowerCase() && !codeOfName.has(name))
        codeOfName.set(name, code);
    });
  });
  return [...codeOfName].sort(([a], [b]) => b.length - a.length);
};

// The search with the department name it holds as the code, and that code, for
// a search that finds no class as typed; null when it holds no name. The name
// is whole words of the search and not all of it: a name alone already finds
// its department, unless its code is in codesWithoutPage: a department with
// no page is not found, so its name alone is a search for its classes.
export const toDepartmentCodeSearch = (
  text,
  departmentNames,
  codesWithoutPage = new Set()
) => {
  const typed = ` ${toTypedClassWords(text.toLowerCase()).join(" ")} `;
  const [name, code] =
    departmentNames.find(
      ([words, codeOfWords]) =>
        typed.includes(` ${words} `) &&
        (typed !== ` ${words} ` || codesWithoutPage.has(codeOfWords))
    ) ?? [];
  return name === undefined
    ? null
    : { code, search: typed.replace(` ${name} `, ` ${code} `).trim() };
};

// The words of a search that classes are looked up by.
// A word that starts another typed word is left out: "in" finds nothing that
// "intro" does not. One that starts "and" stays, as "and" also finds the "&"
// of a title, which "an" does not. Each word left then needs a word of its own
// in a class, so words longer in all than a class can be find none, and none
// are looked up.
// One word alone is already found as typed, unless it was typed twice.
export const toClassWords = (text) => {
  const typedWords = toTypedClassWords(text);
  const distinctWords = toDistinctWords(typedWords.join(" "));
  const sorted = [...distinctWords].sort();
  const words = new Set(
    sorted.filter((word, index) => {
      const next = sorted[index + 1];
      return !next?.startsWith(word) || next === "and";
    })
  );
  const isFoundAsTyped = typedWords.length === 1;
  const fitInAClass = [...words].join("").length <= MAX_CLASS_WORDS_LENGTH;
  return isFoundAsTyped || !fitInAClass
    ? []
    : distinctWords.filter((word) => words.has(word));
};

// The words of a search that departments are looked up by. One word alone is
// looked up too: a lone "&" is the "and" of a name.
export const toDepartmentWords = (text) => {
  const typedWords = toTypedClassWords(text);
  return typedWords.length === 1
    ? toDistinctWords(typedWords[0]).filter(Boolean)
    : toClassWords(text);
};

// Titles count in Roman numerals up to VII. A longer one is not a number in
// any of them: the "X" of "Geospatial + X" is not a 10.
const ROMAN_NUMERALS = ["i", "ii", "iii", "iv", "v", "vi", "vii"];

const NUMERAL_PAIRS = new Map(
  ROMAN_NUMERALS.flatMap((roman, index) => [
    [`${index + 1}`, roman],
    [roman, `${index + 1}`],
  ])
);

// For each word of toClassWords, the pattern for the whole word a title can
// have in its place, or null: "ii" for "2" and "2" for "ii". A word that stands
// for a shorter typed one too, as "ii" does for the "i" of "i ii", has none:
// a "2" is not that "i".
export const toNumeralSearches = (text) => {
  const typedWords = toDistinctWords(toTypedClassWords(text).join(" "));
  return toClassWords(text).map((word) => {
    const startsWithAnother = typedWords.some(
      (typed) => typed !== word && word.startsWith(typed)
    );
    return NUMERAL_PAIRS.has(word) && !startsWithAnother
      ? `% ${NUMERAL_PAIRS.get(word)} %`
      : null;
  });
};

// Every typed word that can be part of a class code, when classes are looked
// up by words: each one starts one of the words of toClassWords.
export const toClassCodeWords = (text) =>
  toClassWords(text).length > 0
    ? toDistinctWords(toTypedClassWords(text).join(" "))
    : [];

// One word typed again and again with spaces between is searched for as that
// word: "calculus calculus" finds what "calculus" does. No title repeats a word
// that way, so no search loses the title it was typed for.
export const withoutRepeatedWord = (text) => {
  const [word, ...others] = withSingleSpaces(text).split(" ");
  const isRepeated = others.every(
    (other) => other.toLowerCase() === word.toLowerCase()
  );
  return isRepeated ? word : text;
};
