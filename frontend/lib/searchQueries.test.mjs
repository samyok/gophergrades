import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import { isBlankSearch } from "./blankSearch.mjs";
import { CLASS_HAS_GRADES_SQL } from "./classQueries.mjs";
import {
  EVERY_DEPARTMENT_OF_A_CLASS_SQL,
  EVERY_DEPARTMENT_SQL,
} from "./departmentQueries.mjs";
import {
  ACCENTED_CLASS_NAMES_SQL,
  ACCENTED_INSTRUCTOR_NAMES_SQL,
  CLASS_HYPHEN_FREE_SEARCH_SQL,
  CLASS_SEARCH_LIMIT,
  CLASS_SEARCH_SQL,
  HYPHENATED_CLASS_NAMES_SQL,
  HYPHENATED_INSTRUCTOR_NAMES_SQL,
  RESPELLED_CLASS_NAMES_SQL,
  DEPARTMENT_SEARCH_SQL,
  INSTRUCTOR_HYPHEN_FREE_SEARCH_SQL,
  INSTRUCTOR_SEARCH_SQL,
  isTypedWithoutHyphen,
  toHyphenFreeClassNames,
  toHyphenFreeNames,
  withHyphenFreeMatches,
  withHyphenFreeMatchesOf,
  toClassSearchText,
  toClassTitleStart,
  toJoinedClassTitleStart,
  toLooserClassSearch,
  toClassCodeWords,
  toClassWords,
  toDepartmentCodeSearch,
  toDepartmentNames,
  toDepartmentWords,
  toDistinctWords,
  toNumeralSearches,
  toInstructorSearchText,
  toPlainNames,
  toPlainText,
  toTypedText,
  toRespelledNames,
  withSingleSpaces,
  withoutMarksAroundOneWord,
  withoutRepeatedWord,
  withStraightApostrophes,
  withoutAbbreviationPeriods,
  withoutInstructorMarks,
  withoutSpaces,
  withoutSymbols,
} from "./searchQueries.mjs";

const db = new sqlite3.Database(
  fileURLToPath(new URL("../../ProcessedData.db", import.meta.url)),
  sqlite3.OPEN_READONLY
);
after(() => db.close());

const query = (sql, params = {}) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

const plainNames = async (sql) => toPlainNames(await query(sql));

// The parameters getSearch builds, for text without LIKE wildcards.
const departmentRows = async (text) => {
  const typed = withoutSpaces(toPlainText(text));
  const typedName = withSingleSpaces(toPlainText(text));
  return query(DEPARTMENT_SEARCH_SQL, {
    $search: `%${typed}%`,
    $name_search: `%${typedName}%`,
    $escape: "\\",
    $typed: typed,
    $typed_name: typedName,
    $word_searches: JSON.stringify(
      toDepartmentWords(toPlainText(text)).map((word) => `%${word}%`)
    ),
  });
};

const departmentCodes = async (text) =>
  (await departmentRows(text)).map((row) => row.dept_abbr);

const instructorRows = async (text) => {
  const instructorText = toInstructorSearchText(toPlainText(text));
  if (isBlankSearch(instructorText)) return [];
  const typed = withoutSpaces(instructorText);
  const params = {
    $search: `%${typed}%`,
    $typed_search: `%${withoutSpaces(
      withoutInstructorMarks(withStraightApostrophes(toTypedText(text)))
    )}%`,
    $escape: "\\",
    $typed: typed,
    $typed_name: withSingleSpaces(instructorText),
    $word_searches: JSON.stringify(
      toDistinctWords(withSingleSpaces(instructorText)).map(
        (word) => `%${word}%`
      )
    ),
    $plain_names: await plainNames(ACCENTED_INSTRUCTOR_NAMES_SQL),
  };
  return withHyphenFreeMatches(
    await query(INSTRUCTOR_SEARCH_SQL, params),
    async () => {
      const names = toHyphenFreeNames(
        await query(HYPHENATED_INSTRUCTOR_NAMES_SQL)
      );
      return isTypedWithoutHyphen(instructorText, names.joined)
        ? query(INSTRUCTOR_HYPHEN_FREE_SEARCH_SQL, {
            ...params,
            ...names.params,
          })
        : [];
    },
    (row) => row.id
  );
};

const instructorNames = async (text) =>
  (await instructorRows(text)).map((row) => row.name);

// The classes with grades, as every search showed before the classes without
// were stored; `hasGrades` false is the classes without, and null is both.
const classRowsOf = async (
  plainText,
  typedText,
  department = null,
  hasGrades = true
) => {
  const typed = withoutSpaces(plainText);
  const joined = toJoinedClassTitleStart(plainText);
  const params = {
    $search: `%${typed}%`,
    $class_typed: toClassSearchText(typed),
    $class_search: `%${toClassSearchText(typed)}%`,
    $title_start_search: `% ${toClassTitleStart(plainText)}%`,
    $joined_title_start_search: joined === null ? null : `% ${joined}%`,
    $typed_search: `%${withoutSpaces(typedText)}%`,
    $escape: "\\",
    $word_searches: JSON.stringify(
      toClassWords(plainText).map((word) => `%${word}%`)
    ),
    $numeral_searches: JSON.stringify(toNumeralSearches(plainText)),
    $code_words: JSON.stringify(toClassCodeWords(plainText)),
    $plain_names: await plainNames(ACCENTED_CLASS_NAMES_SQL),
    $respelled_names: toRespelledNames(await query(RESPELLED_CLASS_NAMES_SQL)),
    $department: department,
    $has_grades: hasGrades === null ? null : Number(hasGrades),
  };
  return {
    asWritten: await query(CLASS_SEARCH_SQL, params),
    findWithoutHyphens: async () => {
      const names = toHyphenFreeClassNames(
        await query(HYPHENATED_CLASS_NAMES_SQL)
      );
      return isTypedWithoutHyphen(plainText, names.joined)
        ? query(CLASS_HYPHEN_FREE_SEARCH_SQL, { ...params, ...names.params })
        : [];
    },
  };
};

// Like getSearch, a search that finds nothing as typed is looked up again
// without the marks around its one word or the periods that end its words.
// These are the searches run, in order.
const classSearchesOfWord = async (search) => {
  const text = withoutRepeatedWord(search);
  const plainText = toPlainText(text);
  const word = toLooserClassSearch(plainText);
  const typedText = toTypedText(text);
  const found = await classRowsOf(plainText, typedText);
  return found.asWritten.length === 0 && word !== plainText
    ? [found, await classRowsOf(word, toLooserClassSearch(typedText))]
    : [found];
};

const toClassKey = (row) => row.class_name;

const classRowsAsTyped = async (search) =>
  withHyphenFreeMatchesOf(await classSearchesOfWord(search), toClassKey);

const toClassNames = (rows) => rows.map(toClassKey);

const classNamesAsTyped = async (search) =>
  toClassNames(await classRowsAsTyped(search));

// Like getSearch, a search that still finds nothing is looked up with the
// department name it holds as the code, among the classes of that department.
const classNames = async (search) => {
  const searches = await classSearchesOfWord(search);
  const codeSearch =
    searches.at(-1).asWritten.length === 0
      ? toDepartmentCodeSearch(
          toLooserClassSearch(toPlainText(withoutRepeatedWord(search))),
          toDepartmentNames(await query(EVERY_DEPARTMENT_SQL))
        )
      : null;
  return toClassNames(
    await withHyphenFreeMatchesOf(
      codeSearch === null
        ? searches
        : [
            ...searches,
            await classRowsOf(
              codeSearch.search,
              codeSearch.search,
              codeSearch.code
            ),
          ],
      toClassKey
    )
  );
};

test("a search returns only the columns its results show", async () => {
  const columns = (rows) => [...new Set(rows.flatMap(Object.keys))].sort();
  assert.deepEqual(columns(await departmentRows("csci")), [
    "dept_abbr",
    "dept_name",
  ]);
  assert.deepEqual(columns(await classRowsAsTyped("csci")), [
    "class_desc",
    "class_name",
    "no_grades",
  ]);
  assert.deepEqual(columns(await instructorRows("smith")), ["id", "name"]);
});

test("a department is found by a name of several words", async () => {
  assert.deepEqual(await departmentCodes("computer science"), ["CSCI"]);
});

test("a department is found by its full name with punctuation", async () => {
  assert.deepEqual(
    await departmentCodes("Agricultural Education, Communication & Marketing"),
    ["AECM"]
  );
});

[
  ["cultural studies", "CSCL"],
  ["information and decision sciences", "IDSC"],
  ["community engagement", "CESP"],
  ["history of science and technology", "HSCI"],
  ["civil, environmental, and geo-engineering", "CEGE"],
].forEach(([name, code]) => {
  test(`"${name}" finds ${code}`, async () => {
    assert.deepEqual(await departmentCodes(name), [code]);
  });
});

[
  ["ecology evolution and behavior", "EEB"],
  ["ecology, evolution and behavior", "EEB"],
  ["Curriculum & Instruction", "CI"],
  ["english literature", "ENGL"],
  ["speech language hearing", "SLHS"],
  ["behavior ecology", "EEB"],
  ["intercollege program", "ICP"],
  ["speech languagehearing sciences", "SLHS"],
].forEach(([name, code]) => {
  test(`"${name}" finds ${code} without the punctuation of its name`, async () => {
    assert.deepEqual(await departmentCodes(name), [code]);
  });
});

test("departments holding the search as typed stay ahead of those with its words", async () => {
  // Only East Asian Studies holds "asian studies" as typed.
  assert.deepEqual(await departmentCodes("asian studies"), [
    "EAS",
    "AAS",
    "AMES",
  ]);
});

test("a lone & finds the names with it, then those that spell out and", async () => {
  const codes = await departmentCodes("&");
  assert.deepEqual(codes.slice(0, 4), ["AECM", "AMES", "CHLS", "VBS"]);
  assert.ok(codes.includes("ACL"));
});

test("a department is still found by one word of its name", async () => {
  assert.deepEqual(await departmentCodes("computer"), ["CSCI", "EE"]);
});

test("a department is still found by its code", async () => {
  assert.deepEqual(await departmentCodes("csci"), ["CSCI"]);
});

test("a department without classes is not found", async () => {
  assert.deepEqual(await departmentCodes("anesthesiology"), []);
  assert.deepEqual(await departmentCodes("anes"), ["JPN"]);
});

test("spaces around and between the words do not matter", async () => {
  assert.deepEqual(await departmentCodes(" computer  science "), ["CSCI"]);
});

test("a code typed with spaces still finds its department", async () => {
  assert.deepEqual(await departmentCodes("cs ci"), ["CSCI"]);
});

const OTHER_SPACES = {
  "a non-breaking space": "\u00a0",
  "a tab": "\t",
  "a line break": "\n",
  "a narrow non-breaking space": "\u202f",
  "an ideographic space": "\u3000",
  "a byte order mark": "\ufeff",
};

Object.entries(OTHER_SPACES).forEach(([name, space]) => {
  test(`${name} in a search works like a plain space`, async () => {
    const withSpace = (text) => text.replaceAll(" ", space);

    assert.deepEqual(await classNames(withSpace("csci 1133")), [
      "CSCI 1133",
      "CSCI 1133H",
    ]);
    assert.deepEqual(
      await classNames(withSpace("intro to psychology")),
      await classNames("intro to psychology")
    );
    assert.deepEqual(await departmentCodes(withSpace(" computer  science ")), [
      "CSCI",
    ]);
    assert.deepEqual(await departmentCodes(withSpace("cs ci")), ["CSCI"]);
    assert.deepEqual(
      await instructorNames(withSpace("Minjung Kim")),
      await instructorNames("Minjung Kim")
    );
    assert.deepEqual(
      await instructorNames(withSpace("Adam Lê")),
      await instructorNames("Adam Lê")
    );
  });
});

const INVISIBLE_CHARACTERS = {
  "a zero-width space": "\u200b",
  "a zero-width joiner": "\u200d",
  "a left-to-right mark": "\u200e",
  "a soft hyphen": "\u00ad",
  "a word joiner": "\u2060",
  "a null character": "\0",
  "a control character": "\u001f",
};

Object.entries(INVISIBLE_CHARACTERS).forEach(([name, invisible]) => {
  test(`${name} in a search is ignored`, async () => {
    const pasted = (text) =>
      `${invisible}${text.replace(/\B/, invisible)}${invisible}`;

    assert.deepEqual(await classNames(pasted("csci 2041")), ["CSCI 2041"]);
    assert.deepEqual(await classNames(`csci${invisible}2041`), ["CSCI 2041"]);
    assert.deepEqual(
      await classNames(pasted("intro to psychology")),
      await classNames("intro to psychology")
    );
    assert.deepEqual(await departmentCodes(pasted("computer science")), [
      "CSCI",
    ]);
    assert.deepEqual(await departmentCodes(pasted("csci")), ["CSCI"]);
    assert.deepEqual(
      await instructorNames(pasted("Minjung Kim")),
      await instructorNames("Minjung Kim")
    );
    assert.deepEqual(
      await instructorNames(pasted("Lê")),
      await instructorNames("Lê")
    );
  });

  test(`a search of only ${name} is blank`, () => {
    assert.ok(isBlankSearch(toPlainText(invisible)));
  });
});

test("a name typed with a doubled space is found", async () => {
  assert.deepEqual(await departmentCodes("English: Literature"), ["ENGL"]);
  assert.deepEqual(await departmentCodes("English:  Literature"), ["ENGL"]);
});

["me", "pa", "th", "st", "uc", "ie"].forEach((code) => {
  test(`the department with the exact code "${code}" comes first`, async () => {
    const codes = await departmentCodes(code);
    assert.equal(codes[0], code.toUpperCase());
    assert.equal(codes.length, 10);
  });
});

test("departments go exact name first, then names starting with it", async () => {
  assert.deepEqual(await departmentCodes("history"), [
    "HIST",
    "HMED",
    "HSCI",
    "ARTH",
    "HSPH",
  ]);
});

// These tests name instructors by first and last name: a name stored as a
// surname alone ("Lee") is renamed or merged once its first name is known.
test("the instructor named exactly as typed comes first", async () => {
  const names = await instructorNames("k ho");
  assert.equal(names[0], "K Ho");
  assert.equal(names.length, 10);
});

test("an exact name typed without its space comes first", async () => {
  const names = await instructorNames("kho");
  assert.equal(names[0], "K Ho");
  assert.equal(names.length, 10);
});

test("last names starting with the text rank with first names", async () => {
  const names = await instructorNames("kim");
  assert.ok(names.includes("Kimberly Kosto"));
  assert.ok(names.includes("Minjung Kim"));
});

test("text in the middle of a name comes after names starting with it", async () => {
  // Eileen Weber taught more students than Hyunsuk Lee
  const names = await instructorNames("lee");
  assert.ok(names.includes("Hyunsuk Lee"));
  assert.ok(!names.includes("Eileen Weber"));
});

test("instructors who taught the most students come first", async () => {
  assert.deepEqual(await instructorNames("smith"), [
    "David Smith",
    "Beverly Smith-Keiling",
    "Stephen Smith",
    "Jeff Henning-Smith",
    "Sarah Wojnicki Smith",
    "Carrie Henning-Smith",
    "Patrick Smith",
    "Dawn Smith",
    "Sheila Smith",
    "Tim Smith",
  ]);
});

test("an instructor without a Rate My Professor score is found", async () => {
  // Each of these names matches more than 10 rated instructors.
  assert.ok((await instructorNames("smith")).includes("Dawn Smith"));
  assert.ok((await instructorNames("johnson")).includes("Jessica Johnson"));
  assert.ok((await instructorNames("lee")).includes("Ignatius Lee"));
});

test("sections without a named instructor are not an instructor to find", async () => {
  // Unknown Instructor has more students than any instructor, and no page.
  const names = await instructorNames("in");
  assert.ok(!names.includes("Unknown Instructor"));
  assert.equal(names.length, 10);
  assert.deepEqual(await instructorNames("unknown"), []);
  assert.deepEqual(await instructorNames("Unknown Instructor"), []);
  assert.deepEqual(await instructorNames("instructor unknown"), []);
});

test("an exact name stays ahead of instructors who taught more", async () => {
  // William Lindeke taught 913 students, William Li 181.
  assert.deepEqual((await instructorNames("william li")).slice(0, 2), [
    "William Li",
    "William Lindeke",
  ]);
});

test("either half of a hyphenated last name counts as its start", async () => {
  assert.ok((await instructorNames("yang")).includes("May Lee-Yang"));
  assert.equal((await instructorNames("lee-yang"))[0], "May Lee-Yang");
});

test("an instructor is found by a name typed without the middle name", async () => {
  assert.deepEqual(await instructorNames("Sarah Smith"), [
    "Sarah Wojnicki Smith",
  ]);
  assert.deepEqual(await instructorNames("Curtis Chamblee"), [
    "Curtis Ladrillo Chamblee",
  ]);
});

// These were two instructors each until the one without the middle name was
// merged into the other, so the short name has to keep finding them.
test("a merged instructor is found by the name that was merged away", async () => {
  const keptNames = {
    "Ariel Pino": "Ariel Ibarra Pino",
    "Eunha Wood": "Eunha Jeong Wood",
    "Laura de Oliveira": "Laura Batista de Oliveira",
    "Vanessa Gonzalez": "Vanessa R. Gonzalez",
  };
  await Promise.all(
    Object.entries(keptNames).map(async ([mergedName, keptName]) => {
      assert.ok(
        (await instructorNames(mergedName)).includes(keptName),
        `${mergedName} finds ${keptName}`
      );
    })
  );
  assert.deepEqual(await instructorNames("Eunha Wood"), ["Eunha Jeong Wood"]);
});

test("an instructor is found by the words of a name in any order", async () => {
  assert.deepEqual(await instructorNames("smith sarah"), [
    "Sarah Wojnicki Smith",
  ]);
  assert.deepEqual(await instructorNames("Soto Daniela"), [
    "Daniela Sepúlveda Soto",
  ]);
  assert.deepEqual(await instructorNames("daniela sepulveda"), [
    "Daniela Sepúlveda Soto",
  ]);
});

test("every typed word has to start a word of an instructor's name", async () => {
  assert.deepEqual(await instructorNames("Curt Cham"), [
    "Curtis Ladrillo Chamblee",
  ]);
  assert.deepEqual(await instructorNames("may yang"), ["May Lee-Yang"]);
  assert.deepEqual(await instructorNames("Sarah Wojnicki Smithson"), []);
  assert.deepEqual(await instructorNames("Sarah Mith"), []);
  // Adam Bledsoe and Charles Adams hold both words, inside other words.
  assert.deepEqual(await instructorNames("adam le"), ["Adam Lê", "Adam Lewis"]);
});

test("a hyphen in a typed word matches a space in an instructor's name", async () => {
  assert.deepEqual(await instructorNames("Sarah-Wojnicki Smith"), [
    "Sarah Wojnicki Smith",
  ]);
  assert.deepEqual(await instructorNames("lee yang may"), ["May Lee-Yang"]);
});

test("a word typed again in an instructor search is looked for once", () => {
  assert.deepEqual(toDistinctWords("a A sarah a"), ["a", "sarah"]);
});

test("names holding the search as typed stay ahead of those with its words", async () => {
  const names = await instructorNames("li y");
  assert.deepEqual(names, [
    "Liliya Williams",
    "Liyan Xie",
    "Lili Yan",
    "Ali Yildirim",
    "Kaliya Jones",
    "Xiaoli Yang",
    "Liya Ouyang",
    "Daliya Jokondo",
    "Yuchen Liu",
    "Yan Liu",
  ]);
});

test("a curly apostrophe finds the same instructors as a straight one", async () => {
  const names = await instructorNames("O'Loughlin");
  assert.ok(names.includes("Aila O'Loughlin"));
  assert.deepEqual(await instructorNames("O’Loughlin"), names);
  assert.deepEqual(await instructorNames("O‘Loughlin"), names);
});

test("a curly apostrophe finds the same classes as a straight one", async () => {
  // ENGL 3023 is "Children's Literature", the whole search.
  const classes = ["ENGL 3023", "CI 3401W", "SCAN 3613"];
  assert.deepEqual(await classNames("Children's Literature"), classes);
  assert.deepEqual(await classNames("Children’s Literature"), classes);
});

test("a class stored with curly quotes is found with either kind", async () => {
  const [money] = await classNames("What’s Money");
  assert.ok(money);
  assert.deepEqual(await classNames("What's Money"), [money]);
  const seeing = await classNames("“Seeing is Believing.”");
  assert.equal(seeing.length, 1);
  assert.deepEqual(await classNames('"Seeing is Believing."'), seeing);
});

test("an accented name is found with or without its accents, in any case", async () => {
  const found = ["Daniela Sepúlveda Soto"];
  assert.deepEqual(await instructorNames("Sepúlveda"), found);
  assert.deepEqual(await instructorNames("sepulveda"), found);
  assert.deepEqual(await instructorNames("SEPÚLVEDA"), found);
  assert.deepEqual(await instructorNames("Sepu\u0301lveda"), found);
});

test("an accented name ranks like a plain one", async () => {
  assert.equal((await instructorNames("adam le"))[0], "Adam Lê");
  assert.equal((await instructorNames("adam lê"))[0], "Adam Lê");
});

test("a search typed with accents still shows the names it showed before", async () => {
  // Without its accent each of these is part of more than 10 other names.
  assert.equal((await instructorNames("Lê"))[0], "Adam Lê");
  assert.equal((await instructorNames("Díaz"))[0], "Vivian Franco Díaz");
  const marias = await instructorNames("María");
  assert.ok(marias.slice(0, 2).every((name) => name.includes("María")));
  assert.equal(marias.length, 10);
});

test("an accented class name is found without its accents", async () => {
  const classes = await classNames("Picasso, Dalí");
  assert.equal(classes.length, 2);
  assert.deepEqual(await classNames("picasso, dali"), classes);
});

test("a search typed in full-width characters finds what the plain one does", async () => {
  assert.deepEqual(await classNames("ＣＳＣＩ　２０２１"), ["CSCI 2021"]);
  assert.deepEqual(
    await classNames("ｃａｌｃｕｌｕｓ"),
    await classNames("calculus")
  );
  assert.deepEqual(await departmentCodes("ＣＳＣＩ"), ["CSCI"]);
  assert.deepEqual(await instructorNames("Ｓｅｐｕｌｖｅｄａ"), [
    "Daniela Sepúlveda Soto",
  ]);
  assert.deepEqual(
    await instructorNames("Ｏ＇Ｂ"),
    await instructorNames("O'B")
  );
});

test("a class is found by its code followed by its title", async () => {
  const title = "Introduction to Computing and Programming Concepts";
  assert.deepEqual(await classNames(`CSCI 1133: ${title}`), ["CSCI 1133"]);
  assert.deepEqual(await classNames(`CSCI 1133 - ${title}`), ["CSCI 1133"]);
  assert.deepEqual(await classNames(`csci 1133 ${title}`), ["CSCI 1133"]);
  assert.deepEqual(await classNames("CSCI 1133 Introduction"), ["CSCI 1133"]);
  assert.deepEqual(await classNames("csci1133 intro"), ["CSCI 1133"]);
  assert.deepEqual(await classNames("CSCI 1133:"), ["CSCI 1133"]);
});

test("a class is found by a code typed with a hyphen", async () => {
  const classes = await classNames("csci 1133");
  assert.deepEqual(classes, ["CSCI 1133", "CSCI 1133H"]);
  assert.deepEqual(await classNames("csci-1133"), classes);
  assert.deepEqual(await classNames("CSCI-1133: Introduction"), ["CSCI 1133"]);
});

test("a class is found by a code typed with a period or a colon", async () => {
  const classes = await classNames("csci 1133");
  assert.deepEqual(await classNames("csci.1133"), classes);
  assert.deepEqual(await classNames("CSCI:1133"), classes);
  assert.deepEqual(await classNames("csci.1133h"), ["CSCI 1133H"]);
  assert.deepEqual(await classNames("csci.1133 intro"), ["CSCI 1133"]);
  assert.deepEqual(await classNames("csci.4041 data algorithms"), [
    "CSCI 4041",
  ]);
  assert.deepEqual(await classNames("algorithms csci:4041"), ["CSCI 4041"]);
  assert.deepEqual(await classNames("CSCI 1133: Introduction"), ["CSCI 1133"]);
});

test("a class is found by a code typed with a question or exclamation mark", async () => {
  assert.deepEqual(await classNames("csci 1133?"), ["CSCI 1133"]);
  assert.deepEqual(await classNames("csci 1133!"), ["CSCI 1133"]);
  assert.deepEqual(await classNames("CSCI 1133."), ["CSCI 1133"]);
});

test("a title typed with its question mark is still found first", async () => {
  const [first] = await classNames("what is public health?");
  assert.equal(first, "PUBH 3202");
});

test("a class with an accented title is found by its code and plain title", async () => {
  const [{ code, title }] = await query(
    `SELECT dept_abbr || ' ' || course_num AS code, class_desc AS title
     FROM classdistribution
     WHERE campus == "UMNTC" AND class_desc LIKE '%Picasso, Dalí%'
     ORDER BY total_students DESC`
  );
  assert.deepEqual(await classNames(`${code}: ${toPlainText(title)}`), [code]);
});

test("a hyphen in a title still finds the classes it found before", async () => {
  const classes = ["ECON 2020", "CSCL 1915"];
  assert.deepEqual(await classNames("covid-19"), classes);
  // "d-1" is in both titles, and without its hyphen in codes like PMED 1003.
  const found = await classNames("d-1");
  assert.deepEqual(found.slice(0, 2), classes);
  assert.equal(found.length, 10);
});

test("a class with a hyphenated title is found by its code and title", async () => {
  const title = "The Economics of COVID-19";
  assert.deepEqual(await classNames(`ECON 2020: ${title}`), ["ECON 2020"]);
  assert.deepEqual(await classNames(`ECON-2020 - ${title}`), ["ECON 2020"]);
});

test("a title is not joined to a code that was not typed in full", async () => {
  assert.deepEqual(await classNames("1133 Introduction"), []);
  assert.deepEqual(await classNames("::"), []);
});

test("every stored name with accents or curly quotes has a plain form", async () => {
  const accented = [
    ...(await query(ACCENTED_CLASS_NAMES_SQL)),
    ...(await query(ACCENTED_INSTRUCTOR_NAMES_SQL)),
  ];
  assert.notEqual(accented.length, 0);
  const others = await query(
    `SELECT name FROM professor UNION ALL SELECT class_desc FROM classdistribution`
  );
  const missed = others.filter(
    ({ name }) =>
      name !== null &&
      toPlainText(name) !== name &&
      !accented.some((row) => row.name === name)
  );
  assert.deepEqual(missed, []);
});

test("an instructor is found by a name typed without its apostrophe", async () => {
  const names = await instructorNames("o'brien");
  assert.equal(names.length, 9);
  assert.deepEqual((await instructorNames("obrien")).sort(), [...names].sort());
  assert.deepEqual(await instructorNames("oconnor"), [
    "Amy O'Connor",
    "Michael O'Connor",
    "Sean O'Connor",
  ]);
  assert.deepEqual(await instructorNames("dangelo"), ["D'Angelo Christian"]);
  assert.deepEqual(await instructorNames("obrien john"), ["John O'Brien"]);
});

test("an instructor is found by a name typed without its periods", async () => {
  assert.deepEqual(await instructorNames("jb mayo"), ["J.B. Mayo"]);
  assert.deepEqual(await instructorNames("mayo jb"), ["J.B. Mayo"]);
  assert.deepEqual(await instructorNames("J.B. Mayo"), ["J.B. Mayo"]);
  assert.deepEqual(await instructorNames("st arnauld"), ["Chad St. Arnauld"]);
});

test("an instructor is found by a name typed last name first with a comma", async () => {
  assert.deepEqual(await instructorNames("smith, john"), ["John Smith"]);
  assert.deepEqual(await instructorNames("Smith,John"), ["John Smith"]);
  assert.deepEqual(await instructorNames("O'Brien, John"), ["John O'Brien"]);
});

test("an instructor is found by a name typed with marks around it", async () => {
  const smiths = await instructorNames("smith");
  assert.equal(smiths.length, 10);
  const marked = [
    "smith?",
    "smith!",
    "smith;",
    "smith:",
    "(smith)",
    '"smith"',
    "“smith”",
    "smith/",
  ];
  assert.deepEqual(
    await Promise.all(marked.map(instructorNames)),
    marked.map(() => smiths)
  );
  assert.deepEqual(await instructorNames("john smith?"), ["John Smith"]);
  assert.deepEqual(await instructorNames("smith; john"), ["John Smith"]);
  assert.deepEqual(await instructorNames("(J.B. Mayo)"), ["J.B. Mayo"]);
  assert.deepEqual(await instructorNames("lee-yang!"), ["May Lee-Yang"]);
  assert.deepEqual(await instructorNames("Lê?"), await instructorNames("Lê"));
  assert.deepEqual(
    await instructorNames("(o'b)"),
    await instructorNames("o'b")
  );
  assert.deepEqual(
    await instructorNames("“o’brien”"),
    await instructorNames("o'brien")
  );
  assert.deepEqual(await instructorNames("?"), []);
  assert.deepEqual(await instructorNames('("!")'), []);
});

test("a name typed with its apostrophe still shows those names first", async () => {
  const names = await instructorNames("o'brien");
  assert.ok(names.includes("Amy OBrien"));
  assert.equal(names.at(-1), "Amy OBrien");
  assert.deepEqual(await instructorNames("o’brien"), names);
  assert.deepEqual(await instructorNames("D’"), await instructorNames("D'"));
  assert.deepEqual((await instructorNames("D’")).slice(0, 2), [
    "Sara D'Ippolito Reichert",
    "D'Angelo Christian",
  ]);
});

test("a search of only punctuation finds no instructor", async () => {
  assert.deepEqual(await instructorNames("."), []);
  assert.deepEqual(await instructorNames("', ."), []);
});

test("a class is found by the words of its title, shortened or apart", async () => {
  // PSY 1001 is "Introduction to Psychology".
  assert.equal((await classNames("intro to psych"))[0], "PSY 1001");
  // CSCI 4041 is "Algorithms and Data Structures".
  assert.equal(
    (await classNames("data structures algorithms"))[0],
    "CSCI 4041"
  );
  // CSCI 1913 is "Introduction to Algorithms, Data Structures, and Program
  // Development".
  assert.deepEqual(await classNames("intro algorithms, program development"), [
    "CSCI 1913",
  ]);
});

test('a title is found with either spelling of its "and"', async () => {
  // CEGE 3202 and CMGT 3202 are "Surveying & Mapping".
  const surveying = ["CEGE 3202", "CMGT 3202"];
  assert.deepEqual(await classNames("surveying and mapping"), surveying);
  assert.deepEqual(await classNames("Surveying AND Mapping"), surveying);
  assert.deepEqual(await classNames("mapping and surveying"), surveying);
  assert.deepEqual(await classNames("and surveying mapping"), surveying);
  assert.deepEqual(await classNames("surveying & mapping"), surveying);
  // CSCI 4041 is "Algorithms and Data Structures".
  // Its seven classes hold the search as typed with "and", and come in the
  // order of their students when found by its words.
  const algorithms = await classNames("algorithms and data structures");
  assert.equal(algorithms.length, 7);
  assert.equal(algorithms[0], "CSCI 4041");
  const sameClasses = async (search) =>
    assert.deepEqual((await classNames(search)).sort(), [...algorithms].sort());
  await sameClasses("algorithms & data structures");
  await sameClasses("algorithms&data structures");
});

test('only the whole word "and" is the "&" of a title', async () => {
  assert.deepEqual(await classNames("surveying an mapping"), []);
  assert.deepEqual(await classNames("surveying a mapping"), []);
  assert.deepEqual(await classNames("surveying andes mapping"), []);
  assert.deepEqual(toClassWords("an and surveying"), [
    "an",
    "and",
    "surveying",
  ]);
  assert.deepEqual(await classNames("an and surveying mapping"), []);
});

test('a title typed with its own "and" or "&" still comes first', async () => {
  // IDSC 3001 is "Information Systems & Digital Transformation".
  assert.equal(
    (await classNames("information systems & digital transformation"))[0],
    "IDSC 3001"
  );
  assert.equal(
    (await classNames("information systems and digital transformation"))[0],
    "IDSC 3001"
  );
  // LAW 6825 is "Labor & Antitrust in the Gig Economy and Beyond".
  assert.deepEqual(await classNames("labor and antitrust economy & beyond"), [
    "LAW 6825",
  ]);
  // The period that ends a word before an "&" is left out as before a space.
  assert.deepEqual(toClassWords("lit.&music"), toClassWords("lit. & music"));
  assert.deepEqual(
    await classNames("lit.&music"),
    await classNames("lit. & music")
  );
  assert.notEqual((await classNames("lit.&music")).length, 0);
  assert.deepEqual(toClassWords("law & crime and punishment"), [
    "law",
    "and",
    "crime",
    "punishment",
  ]);
});

test("every typed word has to start a word of a class title", async () => {
  // "Calculus" holds "us", and no title has a word that starts with "zzz".
  assert.deepEqual(await classNames("calculus us zzz"), []);
  assert.ok(!(await classNames("structures ata")).includes("CSCI 4041"));
});

test("a word after punctuation starts a word of a title", async () => {
  // "Regulatory Management in Long-Term Care"
  assert.ok((await classNames("term care regulatory")).includes("PUBH 7587"));
  // "Business Associations/Corporations"
  assert.ok((await classNames("corporations business")).includes("LAW 6051"));
  // "Geographical Information Systems (GIS) for Natural Resources"
  assert.ok((await classNames("gis natural resources")).includes("FNRM 3131"));
  // HIST 3436 ends in "History:Historical Fiction" and POL 4492 holds
  // "(In)Justice", without a space before the word.
  assert.ok((await classNames("fighting historical")).includes("HIST 3436"));
  assert.ok((await classNames("justice latin")).includes("POL 4492"));
  // AFRO 3120 is stored as "'Race' in Brazil & Latin America".
  assert.ok((await classNames("race brazil")).length > 0);
  assert.deepEqual(
    await classNames("'race' brazil"),
    await classNames("race brazil")
  );
  // A period typed at the end of a shortened word is not part of it.
  assert.equal((await classNames("Intro. Psych."))[0], "PSY 1001");
  // 'Immigration Law: Asylum, Removal, and "Crimmigration"'
  assert.deepEqual(await classNames("crimmigration asylum"), ["LAW 6872"]);
});

test("classes holding the search as typed stay ahead of those with its words", async () => {
  const names = await classNames("world history");
  // The three titles that hold "World History", in the order they had.
  assert.deepEqual(names.slice(0, 3), ["HIST 1011W", "HIST 3413", "AFRO 3103"]);
  // "Global History of World War II" holds the words apart.
  assert.ok(names.indexOf("HIST 1362") > 2);
});

test("a class whose title is the whole search comes first", async () => {
  // INMD 6814 is "Physiology"; ten larger classes hold the word in a title.
  assert.equal((await classNames("physiology"))[0], "INMD 6814");
  // SCO 6190 and SCO 6185 are both "Statistics", the larger one first.
  assert.deepEqual((await classNames("Statistics")).slice(0, 3), [
    "SCO 6190",
    "SCO 6185",
    "STAT 3021",
  ]);
});

test("a department code shows the classes of that department first", async () => {
  // "ee" is also in "Engineering", and EEB is another department.
  assert.ok(
    (await classNames("ee")).every((name) => name.startsWith("EE ")),
    "ee"
  );
  // FIN 1001 to 1004 are Finnish; FINA and "Finance" start with "fin" too.
  assert.deepEqual((await classNames("fin")).slice(0, 5), [
    "FIN 1001",
    "FIN 1003",
    "FIN 1002",
    "FIN 1004",
    "FINA 3001",
  ]);
  const departments = await query(
    `SELECT DISTINCT dept_abbr FROM classdistribution
     WHERE campus == "UMNTC" AND ${CLASS_HAS_GRADES_SQL}`
  );
  const shown = await Promise.all(
    departments.map(async ({ dept_abbr: code }) => [
      code,
      (await classNames(code))[0],
    ])
  );
  assert.deepEqual(
    shown.filter(([code, first]) => !first.startsWith(`${code} `)),
    []
  );
});

test("a word of a title that starts with the search comes before one that holds it", async () => {
  // HIST 1362 is "Global History of World War II". The classes with more
  // students that came first hold "war" in "Software".
  const war = await classNames("war");
  assert.ok(war.includes("HIST 1362"));
  assert.ok(!war.includes("CSCI 5801"));
  // ESCI 1001 is "Earth and Its Environments", with the most students of
  // any class that holds "art".
  const art = await classNames("art");
  assert.equal(art[0], "CSCI 4511W");
  assert.ok(!art.includes("ESCI 1001"));
  // A word starts after a hyphen: "Long-Term Care" holds "term".
  assert.ok((await classNames("term care")).includes("PUBH 7587"));
});

test("a search of words apart starts a word of a title like one typed together", async () => {
  // "Introduction to Psychology" starts with both.
  assert.equal((await classNames("introduction to psy"))[0], "PSY 1001");
  assert.equal(toClassTitleStart("  long-term   care "), "long term care");
});

test("a word typed with a space inside it starts a word of a title too", async () => {
  assert.equal(toJoinedClassTitleStart("w ar"), "war");
  assert.equal(toJoinedClassTitleStart("war"), null);
  assert.deepEqual(await classNames("w ar"), await classNames("war"));
  // "Economies in Transition" has the words as typed; "Introduction" has
  // them only as one word.
  const typedApart = await classNames("in tr");
  assert.ok(typedApart.includes("VMBA 5707"), typedApart.join());
});

test("a search of marks alone keeps the classes with the most students", async () => {
  // "Introduction to C/C++ Programming for Scientists and Engineers".
  assert.equal(toClassTitleStart("/"), "");
  assert.equal(toClassTitleStart("(c"), "c");
  assert.ok((await classNames("/")).includes("CSCI 1113"));
});

test("a search found only in the middle of words still shows those classes", async () => {
  // No code or title word starts with "oftwar".
  assert.equal((await classNames("oftwar"))[0], "CSCI 5801");
});

test("a search of one word still finds it anywhere in a title", async () => {
  assert.ok((await classNames("ructures")).includes("CSCI 4041"));
});

test("a hyphen typed between two words finds them apart in a title", async () => {
  // CEGE 1101 is stored with "Geo- Engineering".
  assert.ok(
    (await classNames("geo-engineering society")).includes("CEGE 1101")
  );
});

test("a class is found by its code with words of its title", async () => {
  assert.deepEqual(await classNames("CSCI 4041 algorithms data"), [
    "CSCI 4041",
  ]);
  assert.equal((await classNames("psy intro"))[0], "PSY 1001");
  assert.deepEqual(await classNames("csci4041 data"), ["CSCI 4041"]);
  // The "w" of "writing" does not make the code that of JOUR 3101W.
  assert.deepEqual(await classNames("JOUR 3101 writing reporting"), [
    "JOUR 3101",
  ]);
  // A code typed alone still shows the classes it showed, in their order.
  assert.deepEqual((await classNames("csci 4041")).slice(0, 1), ["CSCI 4041"]);
});

test("the class whose code is typed comes before the ones with a letter after it", async () => {
  // PHYS 1301W has more students than PHYS 1301.
  assert.deepEqual((await classNames("phys 1301")).slice(0, 2), [
    "PHYS 1301",
    "PHYS 1301W",
  ]);
  assert.equal((await classNames("csci-3901"))[0], "CSCI 3901");
  // A code typed in part still shows the class with the most students first.
  assert.equal((await classNames("phys 130"))[0], "PHYS 1301W");
});

test("a code is found among the words of a search wherever it is typed", async () => {
  // LAW 3050 is "Law of Business Organizations".
  assert.deepEqual(await classNames("law business LAW 3050"), ["LAW 3050"]);
  // JOUR 3101W is "Introductory News Writing and Reporting".
  assert.equal((await classNames("JOUR 3101 W reporting"))[0], "JOUR 3101W");
});

test("a code is found next to a word of the title that it starts", async () => {
  // "psy" starts "psychology" and "w" starts "writing".
  assert.deepEqual(await classNames("psy 1001 psychology"), ["PSY 1001"]);
  assert.equal((await classNames("jour 3101 w writing"))[0], "JOUR 3101W");
});

test("a word typed twice finds what it finds typed once", async () => {
  assert.deepEqual(toClassWords("intro, Intro"), ["intro"]);
  assert.ok((await classNames("intro, intro")).includes("PSY 1001"));
  // "Precalculus" holds "calculus" without starting with it.
  assert.deepEqual(
    await classNames("Calculus  calculus"),
    await classNames("Calculus")
  );
  assert.deepEqual(await classNames("csci CSCI"), await classNames("csci"));
  assert.deepEqual(
    await classNames("psych intro to intro psych"),
    await classNames("psych intro to")
  );
});

test("a search is still found as it is typed", async () => {
  // CSCI 1113 is "Introduction to C/C++ Programming for Scientists and
  // Engineers", and HORT 4113 "The Edible Garden: Garden Design & Management".
  assert.ok((await classNames("C/C")).includes("CSCI 1113"));
  assert.equal((await classNames("Garden: Garden"))[0], "HORT 4113");
  // HIST 3419 has a word that starts with "u" and one with "s", but no "U.S.".
  assert.ok(!(await classNames("U.S. history")).includes("HIST 3419"));
});

test("no typed word is left out of a search of many words", async () => {
  // A word that starts another typed word finds nothing more.
  assert.deepEqual(toClassWords("in intro to psych ps"), [
    "intro",
    "to",
    "psych",
  ]);
  const title =
    "Introduction to Algorithms, Data Structures, and Program Development";
  assert.deepEqual(await classNames(`${title} ${title} csci 1913`), [
    "CSCI 1913",
  ]);
  const starts = Array.from("introduction", (_, index) =>
    "introduction".slice(0, index + 1)
  );
  assert.deepEqual(
    await classNames(`${starts.join(" ")} algorithms program ${title}`),
    ["CSCI 1913"]
  );
  assert.deepEqual(await classNames(`${starts.join(" ")} ${title} zzz`), []);
  // Words longer in all than a class can be cannot each start one of its words.
  const words = Array.from({ length: 100 }, (_, index) => `${index}w`);
  assert.deepEqual(toClassWords(words.join(" ")), []);
  assert.deepEqual(await classNames(`intro psych ${words.join(" ")}`), []);
  assert.deepEqual(toClassWords(`intro ${"a".repeat(300)}`), []);
});

test("a number typed as a digit finds the Roman numeral of a title", async () => {
  // MATH 1272 is "Calculus II" and MATH 1271 is "Calculus I".
  assert.equal((await classNames("calculus 2"))[0], "MATH 1272");
  assert.equal((await classNames("2 calculus"))[0], "MATH 1272");
  assert.equal((await classNames("calc 1"))[0], "MATH 1271");
  // CHEM 2301 is "Organic Chemistry I".
  assert.equal((await classNames("organic chemistry 1"))[0], "CHEM 2301");
  // ARGN 1004 is "Intermediate Spanish IV".
  assert.deepEqual(await classNames("spanish 4"), ["ARGN 1004"]);
  assert.equal((await classNames("physics 1")).length, 10);
});

test("a typed digit is the Roman numeral only as a whole word of a title", async () => {
  // "1" is "I", not the "I" that starts "II", "III" or "Introduction".
  const titles = await query(
    `SELECT class_desc
     FROM classdistribution
     WHERE campus == "UMNTC" AND dept_abbr || ' ' || course_num IN (${(
       await classNames("calculus 1")
     )
       .map((name) => `'${name}'`)
       .join()})`
  );
  assert.ok(titles.length > 0);
  titles.forEach(({ class_desc: title }) => assert.match(title, /\bI\b/));
});

test("a typed Roman numeral finds the digit of a title", async () => {
  // DNCE 1101 is "Ballet Technique 1" and STAT 8102 "Theory of Statistics 2".
  assert.ok((await classNames("ballet technique i")).includes("DNCE 1101"));
  assert.ok((await classNames("theory statistics II")).includes("STAT 8102"));
  // No title has a word that starts with "zzz".
  assert.deepEqual(await classNames("zzz i"), []);
});

test("only the numbers 1 to 7 are written as Roman numerals", async () => {
  assert.deepEqual(toNumeralSearches("calculus 2 iv vii 7 x 10 8 0"), [
    null,
    "% ii %",
    "% 4 %",
    "% 7 %",
    "% vii %",
    null,
    null,
    null,
    null,
  ]);
  // GEOG 5545 is "Geospatial + X".
  assert.deepEqual(await classNames("geospatial 10"), []);
  assert.deepEqual(await classNames("geospatial + x"), ["GEOG 5545"]);
  assert.deepEqual(toNumeralSearches("csci 2021"), [null, null]);
});

test("a number that stands for a shorter typed word is only found as typed", async () => {
  // "i" starts "ii", so classes are looked up by "ii" alone, and a "2" has no
  // "I": DNCE 1102 is "Ballet Technique 2".
  assert.deepEqual(toNumeralSearches("ballet technique i ii"), [
    null,
    null,
    null,
  ]);
  assert.deepEqual(await classNames("ballet technique i ii"), []);
  assert.ok((await classNames("ballet technique ii")).includes("DNCE 1102"));
  assert.deepEqual(toNumeralSearches("calculus 1 10"), [null, null]);
  assert.deepEqual(await classNames("ballet technique I II"), []);
});

test("classes with a number as typed come before those that write it the other way", async () => {
  // "Theory of Capital Markets II" (FINA 8803) has fewer students than STAT
  // 8102, "Theory of Statistics 2", and only 10 classes are shown.
  const classes = await classNames("theory ii");
  assert.ok(classes.includes("FINA 8803"));
  assert.ok(classes.indexOf("FINA 8803") < classes.indexOf("STAT 8102"));
  // HIST 3721 and HIST 3722 have "World War II: 1900-45" and "1945 to present".
  assert.deepEqual((await classNames("world war 1")).slice(0, 2), [
    "HIST 3721",
    "HIST 3722",
  ]);
});

test("a Roman numeral finds the number after a number sign", async () => {
  // EPSY 5705 is "Field Experience in a Special Education School Classroom #2".
  const search = "field experience classroom";
  assert.deepEqual(await classNames(`${search} ii`), ["EPSY 5705"]);
  assert.deepEqual(await classNames(`${search} #2`), ["EPSY 5705"]);
  // A typed "#2" is that of a title, and a typed "2" is a number without the
  // sign, as before: STAT 8052 has one, and stays among the 10 classes shown.
  assert.deepEqual(await classNames("in #2"), ["EPSY 5705"]);
  const classes = await classNames("in 2");
  assert.ok(classes.includes("STAT 8052"));
  assert.ok(!classes.includes("EPSY 5705"));
});

test("a title with a symbol is found by its words typed without it", async () => {
  // EPSY 5704 to 5706 are "Field Experience in a Special Education School
  // Classroom #1", "#2" and "#3".
  const classroom = "special education school classroom";
  assert.deepEqual(await classNames(`${classroom} 1`), ["EPSY 5704"]);
  assert.deepEqual(await classNames(`${classroom} 2`), ["EPSY 5705"]);
  assert.deepEqual(await classNames(`${classroom} iii`), ["EPSY 5706"]);
  // DES 1000 is "D@MN: Design@Minnesota".
  assert.deepEqual(await classNames("design minnesota"), ["DES 1000"]);
  assert.deepEqual(await classNames("d mn design"), ["DES 1000"]);
  assert.deepEqual(await classNames("des 1000 design minnesota"), ["DES 1000"]);
  // MONT 3025W is "French [R]evolutions: Transformations in French Society
  // from 1945-Now through the Eyes of Filmmakers".
  assert.deepEqual(await classNames("french revolutions transformations"), [
    "MONT 3025W",
  ]);
  assert.deepEqual(await classNames("revolutions transformations"), [
    "MONT 3025W",
  ]);
});

test("a title with a symbol is still found as it is written", async () => {
  assert.deepEqual(await classNames("school classroom #1"), ["EPSY 5704"]);
  assert.deepEqual(await classNames("design@minnesota"), ["DES 1000"]);
  assert.deepEqual(await classNames("d@mn design"), ["DES 1000"]);
  assert.deepEqual(await classNames("french [r]evolutions"), ["MONT 3025W"]);
});

test("withoutSymbols leaves the words of a title as they are typed", () => {
  assert.equal(withoutSymbols("Classroom #1"), "Classroom  1");
  assert.equal(
    withoutSymbols("D@MN: Design@Minnesota"),
    "D MN: Design Minnesota"
  );
  assert.equal(withoutSymbols("French [R]evolutions"), "French Revolutions");
  assert.equal(withoutSymbols("Art + Ecology"), "Art + Ecology");
});

test("the letter of a code is not the Roman numeral of a title", async () => {
  // TH 1101V is "Honors Section: Introduction to the Theater".
  assert.deepEqual(await classNames("th 1101v 5"), []);
  assert.deepEqual(await classNames("th 1101 v 5"), []);
  assert.deepEqual(await classNames("th 1101 v"), ["TH 1101V"]);
  assert.deepEqual(await classNames("th 1101v theater"), ["TH 1101V"]);
});

test("a search with a number still finds classes by their code", async () => {
  assert.deepEqual(await classNames("1272"), await classNames(" 1272 "));
  assert.equal((await classNames("csci 2021"))[0], "CSCI 2021");
  assert.deepEqual(await classNames("csci 2021"), ["CSCI 2021"]);
});

test("a class is found by an abbreviation typed without its periods", async () => {
  const usHistory = await classNames("us history");
  // "Topics in U.S. History" holds the search as typed, once undotted.
  assert.ok(usHistory.includes("HIST 8910"));
  assert.deepEqual(
    [...usHistory].sort(),
    [...(await classNames("u.s. history"))].sort()
  );
  // "U.S. Women's Legal History", with its code and without.
  assert.deepEqual(await classNames("us women's legal"), ["HIST 3349"]);
  assert.deepEqual(await classNames("hist 3349 us legal"), ["HIST 3349"]);
  // The five "LL.M." classes and the "M.S." ones.
  assert.equal((await classNames("llm")).length, 5);
  assert.deepEqual(
    [...(await classNames("llm"))].sort(),
    [...(await classNames("ll.m."))].sort()
  );
  assert.ok((await classNames("ms colloquium")).includes("DSCI 8970"));
  // "Spanish Speakers of the U.S", stored without the last period.
  assert.ok((await classNames("speakers of the us")).length > 0);
  // "U. S. Foreign Relations Law", stored with a space.
  assert.deepEqual(await classNames("us foreign relations law"), ["LAW 6957"]);
  // "LAW 6023: LL.M. Contract Drafting", copied from its page.
  assert.deepEqual(await classNames("LAW 6023: LLM Contract"), ["LAW 6023"]);
  assert.deepEqual(await classNames("LAW 6023: LLMContract"), ["LAW 6023"]);
  assert.deepEqual(await classNames("LAW6023-LLMContract"), ["LAW 6023"]);
  // "U.S.-China Trade War"
  assert.ok((await classNames("us china trade")).length > 0);
});

test("a class with a dotted abbreviation is still found as it is stored", async () => {
  assert.ok((await classNames("U.S. history")).includes("HIST 8910"));
  assert.equal(
    (await classNames("HIST 3349: U.S. Women's Legal History"))[0],
    "HIST 3349"
  );
  assert.deepEqual(await classNames("hist 3349 u.s. legal"), ["HIST 3349"]);
});

test("only a dotted abbreviation is read without its periods", async () => {
  assert.equal(
    withoutAbbreviationPeriods("U.S.-China Trade War and the LL.M. of the U.S"),
    "US-China Trade War and the LLM of the US"
  );
  assert.equal(
    withoutAbbreviationPeriods("The U.S. on a Planet of U. S. Law"),
    "The US on a Planet of US Law"
  );
  [
    "Web 2.0: The Business of Social Media",
    "Internship at Katherine E. Nash Gallery",
    "Intro. to Psych.",
  ].forEach((title) => assert.equal(withoutAbbreviationPeriods(title), title));
  // "Web 2.0: The Business of Social Media" is not "Web 20".
  assert.deepEqual(await classNames("web 20"), []);
  // HIST 3419 has a word that starts with "u" and one with "s", but no "U.S.".
  assert.ok(!(await classNames("us history")).includes("HIST 3419"));
  // "Internship at Katherine E. Nash Gallery" has an initial, not an abbreviation.
  assert.deepEqual(await classNames("enash gallery"), []);
});

test("a class is found by a possessive typed without its apostrophe", async () => {
  // "U.S. Women's Legal History", with its abbreviation typed either way.
  assert.deepEqual(await classNames("us womens legal"), ["HIST 3349"]);
  assert.deepEqual(await classNames("u.s. womens legal"), ["HIST 3349"]);
  assert.deepEqual(await classNames("hist 3349 womens legal"), ["HIST 3349"]);
  // The search as typed, in one word or several.
  const womens = await classNames("womens");
  assert.equal(womens.length, 10);
  assert.ok(womens.includes("HIST 3349"));
  assert.ok((await classNames("womens history")).includes("LAW 6034"));
  assert.deepEqual(await classNames("childrens literature"), [
    "CI 3401W",
    "ENGL 3023",
    "SCAN 3613",
  ]);
  // Typed with a space inside the word, or joined to the code of the class.
  assert.deepEqual(await classNames("wom ens"), await classNames("womens"));
  assert.deepEqual(await classNames("LAW6034Womens"), ["LAW 6034"]);
  assert.deepEqual(await classNames("law 6034: womens legal"), ["LAW 6034"]);
  // "T'ai Chi Ch'uan"
  assert.deepEqual(await classNames("tai chi chuan"), ["DNCE 1335"]);
  // "What’s Money REALLY About?", stored with a curly apostrophe.
  assert.ok((await classNames("whats money")).includes("JOUR 1911"));
  // "The Child's Mind, the Child's Eye", with one apostrophe typed.
  assert.deepEqual(await classNames("childs mind child's eye"), ["HSEM 3076V"]);
});

test("a possessive is still found with its apostrophe", async () => {
  assert.deepEqual(await classNames("us women's legal"), ["HIST 3349"]);
  assert.deepEqual(await classNames("US Women’s legal"), ["HIST 3349"]);
  // LAW 6034 is "Women's Legal History", the whole search.
  assert.deepEqual(await classNames("women's legal history"), [
    "LAW 6034",
    "HIST 3349",
  ]);
  assert.deepEqual(await classNames("'green'"), ["HSEM 2231H"]);
});

test("a class found before is not moved by its apostrophes", async () => {
  // "'Race' in Brazil & Latin America" starts no word with "race in" as it is
  // written, and stays behind the titles that do.
  const names = await classNames("race in");
  assert.ok(names.includes("POL 4771"));
  assert.ok(!names.includes("SPPT 3601"));
});

test("a title without an apostrophe is not found as a possessive", async () => {
  // Every title with "womens" in it is one with "Women's".
  const titles = await query(
    `SELECT dept_abbr || ' ' || course_num AS class_name
     FROM classdistribution
     WHERE campus = 'UMNTC' AND class_desc LIKE '%women''s%'`
  );
  const womensTitles = new Set(titles.map((row) => row.class_name));
  (await classNames("womens")).forEach((name) =>
    assert.ok(womensTitles.has(name), name)
  );
  // "Women in ... Societies" has "women" and a word that starts with "s".
  assert.ok((await classNames("women's s")).length > 0);
  assert.deepEqual(await classNames("womens societies"), []);
  // "How 'Green'" holds "wg" around its apostrophe and "Goin' to" holds
  // "into", and neither starts a word of the title.
  assert.ok(!(await classNames("wg")).includes("HSEM 2231H"));
  assert.ok(!(await classNames("into the u")).includes("HIST 1913"));
  // Words are not joined across the end of a title: "History" then "U.S.".
  assert.deepEqual(await classNames("historyus womens"), []);
});

test("one word typed with marks around it finds what it finds without them", async () => {
  const classes = await classNames("calculus");
  assert.equal(classes.length, 10);
  const typedWithMarks = [
    "calculus.",
    "calculus,",
    "calculus?",
    "calculus!",
    "(calculus)",
    '"calculus"',
    "'calculus'",
    "calculus. calculus.",
    "(calculus.)",
    "calculus...",
    ".calculus",
    "...calculus",
    "(.calculus.)",
  ];
  await Promise.all(
    typedWithMarks.map(async (typed) =>
      assert.deepEqual(await classNames(typed), classes, typed)
    )
  );
  assert.deepEqual(
    await classNames("algorithms!"),
    await classNames("algorithms")
  );
  assert.deepEqual(await classNames("1133."), ["CSCI 1133", "CSCI 1133H"]);
  // A word found with its marks still finds only the titles that hold them.
  assert.deepEqual(await classNames("garden:"), ["HORT 4113"]);
  // A title with the accents that were typed still comes first.
  assert.deepEqual(await classNames("iró!"), await classNames("iró"));
  assert.deepEqual(await classNames("“iró”"), await classNames("iró"));
  assert.deepEqual(await classNames("‘iró’"), await classNames("iró"));
  // Marks alone, and marks between several words, stay as typed.
  assert.equal(withoutMarksAroundOneWord("?"), "?");
  assert.equal(withoutMarksAroundOneWord("..."), "...");
  // Any number of periods is taken out at once.
  const periods = ".".repeat(20000);
  assert.equal(withoutMarksAroundOneWord(`calculus${periods}`), "calculus");
  assert.equal(withoutMarksAroundOneWord(`(calculus${periods})`), "calculus");
  assert.equal(withoutMarksAroundOneWord(`${periods}calculus`), "calculus");
  assert.equal(withoutMarksAroundOneWord(`x${periods}x`), `x${periods}x`);
  assert.equal(withoutMarksAroundOneWord("c/c"), "c/c");
  assert.equal(withoutMarksAroundOneWord("calculus i."), "calculus i.");
});

test("a search of the classes with grades finds none without", async () => {
  const graded = new Set(
    (
      await query(
        `SELECT dept_abbr || ' ' || course_num AS class_name
         FROM classdistribution
         WHERE campus = 'UMNTC' AND ${CLASS_HAS_GRADES_SQL}`
      )
    ).map((row) => row.class_name)
  );
  const found = (
    await Promise.all(
      ["arts 8420", "mfa studio", "research", "8994", "a", "nurs 7"].map(
        classNames
      )
    )
  ).flat();

  assert.notEqual(found.length, 0);
  assert.deepEqual(
    found.filter((name) => !graded.has(name)),
    []
  );
});

test("a class without grades is found by its code and by its title", async () => {
  const ungradedNames = async (search) =>
    toClassNames((await classRowsOf(search, search, null, false)).asWritten);

  // ARTS 8420, "MFA Studio", only ran in sections with fewer than ten students.
  assert.deepEqual(await ungradedNames("arts 8420"), ["ARTS 8420"]);
  assert.deepEqual(await ungradedNames("arts8420"), ["ARTS 8420"]);
  assert.deepEqual(await ungradedNames("mfa studio"), ["ARTS 8420"]);
  // CSCI 2041 has grades.
  assert.deepEqual(await ungradedNames("csci 2041"), []);

  const ungraded = await query(
    `SELECT dept_abbr || ' ' || course_num AS class_name
     FROM classdistribution
     WHERE campus = 'UMNTC' AND NOT ${CLASS_HAS_GRADES_SQL}`
  );
  assert.notEqual(ungraded.length, 0);
  const missed = await Promise.all(
    ungraded.map(async ({ class_name: name }) =>
      (await ungradedNames(name.toLowerCase())).includes(name) ? [] : [name]
    )
  );
  assert.deepEqual(missed.flat(), []);
});

test("one search of both kinds finds the classes with grades first, as a search of them alone does", async () => {
  await Promise.all(
    ["musa", "arts 84", "directed research", "rad", "csci", "8994"].map(
      async (search) => {
        const rowsOf = async (hasGrades) =>
          (await classRowsOf(search, search, null, hasGrades)).asWritten;
        const [both, graded, ungraded] = await Promise.all(
          [null, true, false].map(rowsOf)
        );
        const places = CLASS_SEARCH_LIMIT - graded.length;
        assert.deepEqual(
          both,
          [...graded, ...ungraded].slice(0, CLASS_SEARCH_LIMIT),
          search
        );
        assert.deepEqual(
          both.map((row) => row.no_grades),
          [...graded.map(() => 0), ...ungraded.slice(0, places).map(() => 1)]
        );
      }
    )
  );
});

test("class search reads its classes from the index alone", async () => {
  const plan = await query(`EXPLAIN QUERY PLAN ${CLASS_SEARCH_SQL}`);
  const classRead = plan.find(({ detail }) =>
    detail.includes("classdistribution")
  );

  assert.match(classRead.detail, /USING COVERING INDEX .* \(campus=\?\)/);
});

[
  ["physics 1301", "phys 1301"],
  ["psychology 1001", "psy 1001"],
  ["chemistry 1061", "chem 1061"],
  ["computer science 2041", "csci 2041"],
  ["Computer  Science, 2041", "csci 2041"],
  ["2041 computer science", "2041 csci"],
  ["history of medicine 3001w", "hmed 3001w"],
  ["asian and middle eastern studies 3679", "ames 3679"],
  ["inter-college program 3101w", "icp 3101w"],
  ["intercollege program 3101w", "icp 3101w"],
  ["speechlanguage hearing sciences 1302", "slhs 1302"],
  ["physics 1301...", "phys 1301"],
  ["physics 1301 introductory", "phys 1301 introductory"],
].forEach(([named, coded]) => {
  test(`"${named}" finds the classes "${coded}" does`, async () => {
    const classes = await classNames(coded);
    assert.notDeepEqual(classes, []);
    assert.deepEqual(await classNamesAsTyped(named), []);
    assert.deepEqual(await classNames(named), classes);
  });
});

test("a department name is the code only where a search finds no class", async () => {
  // Each of these finds classes as typed, by the words of their titles.
  await Promise.all(
    [
      "math 1271",
      "calculus 1",
      "econ 1101 micro",
      "physics for science",
      "art history",
      "computer science",
    ].map(async (search) => {
      const classes = await classNamesAsTyped(search);
      assert.notDeepEqual(classes, [], search);
      assert.deepEqual(await classNames(search), classes, search);
    })
  );
});

test("a department name finds no class of another department", async () => {
  // "chemical phys" is CHEN 8401, Physical and Chemical Thermodynamics.
  assert.deepEqual(await classNames("chemical phys"), ["CHEN 8401"]);
  assert.deepEqual(await classNames("chemical physics"), []);
});

test("a department name finds its classes past those of other departments", async () => {
  // "la 2" fills most of its ten classes with other departments' titles.
  const coded = await classNames("la 2");
  assert.ok(coded.some((name) => !name.startsWith("LA ")));
  const named = await classNames("landscape architecture 2");
  assert.deepEqual(named, ["LA 2301", "LA 2302", "LA 5772"]);
});

test("toDepartmentCodeSearch puts the code where the whole name is typed", async () => {
  const names = toDepartmentNames(await query(EVERY_DEPARTMENT_SQL));
  const coded = (text) => toDepartmentCodeSearch(text, names);
  const search = (text) => coded(text).search;

  assert.deepEqual(coded("physics 1301"), {
    code: "PHYS",
    search: "PHYS 1301",
  });
  assert.equal(search("Computer Science 2041"), "CSCI 2041");
  assert.equal(search("english: literature 1001"), "ENGL 1001");
  assert.equal(search("veterinary & biomedical sciences 8134"), "VBS 8134");
  // The longest name: History of Medicine is not History.
  assert.equal(search("history of medicine 3001"), "HMED 3001");
  assert.equal(search("history 1301"), "HIST 1301");
  // Part of a word, the name alone and a name that is its code hold none.
  assert.equal(coded("astrophysics 1301"), null);
  assert.equal(coded("physics"), null);
  assert.equal(coded("urdu 1101"), null);
});

test("a department without graded classes is named in a search for its classes without grades", async () => {
  const coded = async (sql) =>
    toDepartmentCodeSearch(
      "radiology 7101",
      toDepartmentNames(await query(sql))
    );
  assert.equal(await coded(EVERY_DEPARTMENT_SQL), null);

  const { code, search } = await coded(EVERY_DEPARTMENT_OF_A_CLASS_SQL);
  assert.equal(code, "RAD");
  assert.deepEqual(
    toClassNames((await classRowsOf(search, search, code, false)).asWritten),
    ["RAD 7101"]
  );
});

test("the name alone of a department without a page is a search for its classes", async () => {
  const names = toDepartmentNames(await query(EVERY_DEPARTMENT_OF_A_CLASS_SQL));
  const coded = (text) => toDepartmentCodeSearch(text, names, new Set(["RAD"]));

  assert.deepEqual(coded("Radiology"), { code: "RAD", search: "RAD" });
  // A department with a page is found by its name.
  assert.equal(coded("physics"), null);
});

test("several words that end in an ellipsis find what they do without it", async () => {
  // The registrar's cut-off title of ESCI 1912, with its code and without.
  const glaciers = await classNames("glaciers, global warming");
  assert.deepEqual(glaciers, ["ESCI 1912"]);
  assert.deepEqual(await classNames("glaciers, global warming..."), glaciers);
  assert.deepEqual(
    await classNames("esci 1912 glaciers, global warming..."),
    glaciers
  );
  // The same title in quotes or brackets, where a mark follows the ellipsis.
  assert.deepEqual(await classNames('"glaciers, global warming..."'), glaciers);
  assert.deepEqual(await classNames("(glaciers, global warming...)"), glaciers);
  assert.deepEqual(await classNames("“glaciers, global warming...”"), glaciers);
  assert.deepEqual(await classNames("glaciers, global warming...?"), glaciers);
  assert.deepEqual(
    await classNames("lit...&music"),
    await classNames("lit and music")
  );
  // Words that find a class as typed keep finding it: a dotted word typed twice
  // is not looked up without its period.
  assert.deepEqual(await classNames("adv.; adv."), ["NURS 6504"]);
  assert.equal(toLooserClassSearch("... .."), "... ..");
  const periods = ".".repeat(100000);
  assert.equal(toLooserClassSearch(`a${periods} b${periods}`), "a b");
});

[
  ["aldawood", "Adel Al-Dawood"],
  ["elkhattabi", "Ahmed El-Khattabi"],
  ["leeyang", "May Lee-Yang"],
  ["adel aldawood", "Adel Al-Dawood"],
  ["aldawood, adel", "Adel Al-Dawood"],
  ["pachecofores", "Sofía Pacheco-Fores"],
].forEach(([typed, name]) => {
  test(`"${typed}" finds ${name}, typed without the hyphen`, async () => {
    assert.ok((await instructorNames(typed)).includes(name));
  });
});

test("a name written as typed stays ahead of one that has a hyphen there", async () => {
  assert.deepEqual(await instructorNames("benner"), [
    "Mary Benner",
    "Avner Ben-Ner",
  ]);
});

[
  ["prethesis", "CSCI 8666"],
  ["cooccurring", "ADDS 5071"],
  ["cooccurring", "ADDS 6001"],
  ["doctoral prethesis", "CSCI 8666"],
  ["cooccurring foundations", "ADDS 5071"],
  ["labor workingclass hist", "HIST 3852"],
  ["adds 5071 cooccurring", "ADDS 5071"],
  ["us china tradewar", "LAW 6847"],
  ["csci8666doctoralprethesiscredits", "CSCI 8666"],
  ["CSCI 8666: Doctoral PreThesis", "CSCI 8666"],
  [".China Trade War", "LAW 6847"],
  ["Contemporary SubSaharan African Popular Art Forms", "AFRO 3578"],
].forEach(([typed, code]) => {
  test(`"${typed}" finds a title with a hyphen it is typed without`, async () => {
    const found = await classNames(typed);
    assert.ok(found.includes(code), `${code} is not in ${found}`);
  });
});

test("a title written as typed stays ahead of one that has a hyphen there", async () => {
  const titles = (await classRowsAsTyped("multiphase")).map(
    (row) => row.class_desc
  );
  const firstHyphenated = titles.findIndex((title) =>
    /multi-phase/i.test(title)
  );
  assert.ok(firstHyphenated > 0);
  assert.ok(
    titles.slice(firstHyphenated).every((title) => /multi-phase/i.test(title))
  );
});

const JOINED_NAMES = toHyphenFreeNames([
  { id: 1, name: "Adel Al-Dawood" },
  { id: 2, name: "Doctoral Pre-Thesis Credits" },
  { id: 3, name: "U.S.-China Trade War" },
]).joined;

[
  "aldawood",
  "adel aldawood",
  "aldawood, adel",
  "ld",
  "al-dawood",
  "prethesis",
  "doctoral prethes",
  "csci8666doctoralprethesiscredits",
  "CSCI 8666: Doctoral PreThesis",
  "uschina",
  ".China Trade War",
  "s.china",
  ".C",
].forEach((typed) => {
  test(`"${typed}" is looked for in the names without their hyphens`, () => {
    assert.equal(isTypedWithoutHyphen(typed, JOINED_NAMES), true);
  });
});

[
  "dawood",
  "adel al",
  "doctoral",
  "xaldawood",
  "thesis credits",
  "trade war",
].forEach((typed) => {
  test(`"${typed}" is not looked for in the names without their hyphens`, () => {
    assert.equal(isTypedWithoutHyphen(typed, JOINED_NAMES), false);
  });
});

test("a title found without its hyphens does not keep a search from being looked up without its marks", async () => {
  const found = await classNames(".China");
  assert.equal(found.length, 10);
  assert.deepEqual(found, await classNames("China"));
});

// The keys next to Enter and Backspace: "]", "[", "\", "=" and "`".
test("a stray bracket, backslash, equals sign or backtick next to a search is not searched for", async () => {
  const strayMarks = ["]", "[", "\\", "=", "`"];
  const typedAround = (text) =>
    strayMarks.flatMap((mark) => [`${text}${mark}`, `${mark}${text}`]);
  const expectSame = async (find, text) => {
    const found = await find(text);
    assert.notEqual(found.length, 0, text);
    await Promise.all(
      [...typedAround(text), `[${text}]`].map(async (typed) =>
        assert.deepEqual(await find(typed), found, typed)
      )
    );
  };
  await expectSame(classNames, "psy 3604");
  await expectSame(classNames, "calculus");
  await expectSame(classNames, "3101");
  await expectSame(classNames, "intro psychology");
  await expectSame(instructorNames, "hasday");
  await expectSame(instructorNames, "john smith");
  await expectSame(departmentCodes, "computer science");
  // A code with a mark is found like it is with any other mark.
  assert.deepEqual(
    await departmentCodes("psy]"),
    await departmentCodes("psy;")
  );
  assert.deepEqual(await classNames("psy [3604"), await classNames("psy 3604"));
  // A period that ends a word before one is left out as before any other mark.
  await expectSame(classNames, "calculus ii.");
  assert.deepEqual(await classNames("psy= 3604"), await classNames("psy 3604"));
});

test("a bracket a title is written with is still found as it is written", async () => {
  assert.deepEqual(await classNames("[r]evolutions"), ["MONT 3025W"]);
  assert.deepEqual(await classNames("french [r]evolutions transformations"), [
    "MONT 3025W",
  ]);
  assert.deepEqual(await classNames("[french [r]evolutions]"), ["MONT 3025W"]);
});
