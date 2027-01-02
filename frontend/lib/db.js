import path from "path";
import {
  CLASS_CODE_MATCHES_SQL,
  CLASS_HAS_GRADES_SQL,
  CLASS_LIBEDS_SQL,
  toClassCodeParams,
} from "./classQueries.mjs";
import {
  DEPARTMENT_CLASS_CARDS_SQL,
  DEPARTMENT_CLASSES_WITHOUT_GRADES_SQL,
  DEPARTMENT_INFO_SQL,
  EVERY_DEPARTMENT_OF_A_CLASS_SQL,
  EVERY_DEPARTMENT_SQL,
} from "./departmentQueries.mjs";
import {
  EVERY_INSTRUCTOR_SQL,
  INSTRUCTOR_CLASS_CARDS_SQL,
  INSTRUCTOR_INFO_SQL,
} from "./instructorQueries.mjs";
import {
  groupSmallClasses,
  groupSmallSections,
  INSTRUCTOR_SMALL_CLASSES_SQL,
  SMALL_SECTIONS_SQL,
} from "./smallSections.mjs";
import { isBlankSearch } from "./blankSearch.mjs";
import { TWIN_CITIES } from "./campus.mjs";
import { LIKE_ESCAPE, toContainsPattern } from "./likePattern";
import { catalogLink } from "./catalogLink.mjs";
import { tryJSONParse } from "./tryJSONParse.mjs";
import { createQuery } from "./database.mjs";
import { CARDS } from "./srtCards.mjs";
import { rankScores, srtPercentiles } from "./srtPercentiles.mjs";
import {
  ACCENTED_CLASS_NAMES_SQL,
  ACCENTED_INSTRUCTOR_NAMES_SQL,
  RESPELLED_CLASS_NAMES_SQL,
  CLASSES_OF_DEPARTMENT_WITHOUT_PAGE_SQL,
  CLASS_HYPHEN_FREE_SEARCH_SQL,
  CLASS_SEARCH_LIMIT,
  CLASS_SEARCH_SQL,
  EXACT_CLASSES_WITHOUT_GRADES_SQL,
  HYPHENATED_CLASS_NAMES_SQL,
  HYPHENATED_INSTRUCTOR_NAMES_SQL,
  DEPARTMENT_SEARCH_SQL,
  INSTRUCTOR_HYPHEN_FREE_SEARCH_SQL,
  INSTRUCTOR_SEARCH_SQL,
  isTypedWithoutHyphen,
  toHyphenFreeClassNames,
  toHyphenFreeNames,
  withExactClassesFirst,
  withHyphenFreeMatches,
  withHyphenFreeMatchesOf,
  toClassSearchText,
  toClassTitleStart,
  toJoinedClassTitleStart,
  toLooserClassSearch,
  toClassCodeWords,
  toClassWords,
  toDepartmentNames,
  toDepartmentCodeSearch,
  toDepartmentWords,
  toNumeralSearches,
  toDistinctWords,
  toInstructorSearchText,
  toPlainNames,
  toRespelledNames,
  toPlainText,
  toTypedText,
  withSingleSpaces,
  withoutRepeatedWord,
  withStraightApostrophes,
  withoutInstructorMarks,
  withoutSpaces,
} from "./searchQueries.mjs";
// get the database from the root of the repo
const dbPath = path.resolve(process.cwd(), "../ProcessedData.db");

const promisedQuery = createQuery(dbPath);

const searchDepartments = promisedQuery.prepared(DEPARTMENT_SEARCH_SQL);
const searchClassesAsWritten = promisedQuery.prepared(CLASS_SEARCH_SQL);
const searchHyphenFreeClasses = promisedQuery.prepared(
  CLASS_HYPHEN_FREE_SEARCH_SQL
);
const findClassesOfDepartmentWithoutPage = promisedQuery.prepared(
  CLASSES_OF_DEPARTMENT_WITHOUT_PAGE_SQL
);
const findExactClassesWithoutGrades = promisedQuery.prepared(
  EXACT_CLASSES_WITHOUT_GRADES_SQL
);
const searchInstructorsAsWritten = promisedQuery.prepared(
  INSTRUCTOR_SEARCH_SQL
);
const searchHyphenFreeInstructors = promisedQuery.prepared(
  INSTRUCTOR_HYPHEN_FREE_SEARCH_SQL
);

const parseJSONFromRow = (row) => {
  const newRow = { ...row };
  if (row.grades) newRow.grades = tryJSONParse(row.grades);
  if (row.total_grades) newRow.total_grades = tryJSONParse(row.total_grades);
  if (row.libEds !== undefined) newRow.libEds = tryJSONParse(row.libEds, []);
  if (row.onestop) newRow.onestop = catalogLink(row.onestop);
  return newRow;
};

// Tied grade counts resolve to whichever grade is seen first, so the term
// rows need a fixed order rather than whatever the query plan produces.
const TERM_ROW_ORDER = "ORDER BY d.id, t.students, t.term";

const groupBy = (array, key) => {
  return Object.values(
    array.reduce((result, currentValue) => {
      // eslint-disable-next-line no-param-reassign
      (result[currentValue[key]] = result[currentValue[key]] || []).push(
        currentValue
      );
      return result;
    }, {})
  );
};

const summarizeTerms = (groupedDistributions) => {
  // grouped distributions is an array of arrays of distributions
  // each distribution has a grades property, which is an object with the letter grades as keys and the number of students as values
  // we want to sum up the number of students for each letter grade across all distributions

  return groupedDistributions.map((distributions) => {
    const grades = {};
    const terms = distributions.map((distribution) => ({
      term: distribution.term,
      grades: distribution.grades,
      students: distribution.students,
    }));
    const students = terms.reduce((acc, term) => acc + term.students, 0);
    distributions.forEach((distribution) => {
      Object.keys(distribution.grades).forEach((grade) => {
        if (grades[grade]) {
          grades[grade] += distribution.grades[grade];
        } else {
          grades[grade] = distribution.grades[grade];
        }
      });
    });
    return { ...distributions[0], grades, terms, students };
  });
};

export const getDistribution = async (classCode) => {
  const sql = `
      SELECT d.id      as distribution_id,
             students,
             term,
             grades,
             professor_id,
             name      as professor_name,
             RMP_score as professor_RMP_score
      FROM classdistribution
               LEFT JOIN distribution d on classdistribution.id = d.class_id
               LEFT JOIN termdistribution t on d.id = t.dist_id
               LEFT JOIN professor p on d.professor_id = p.id
      WHERE 
        classdistribution.campus == "${TWIN_CITIES}" AND
        ${CLASS_CODE_MATCHES_SQL}
      ${TERM_ROW_ORDER}`;

  const rows = await promisedQuery(sql, toClassCodeParams(classCode));

  return summarizeTerms(groupBy(rows.map(parseJSONFromRow), "professor_id"));
};

export const getSmallSections = async (classCode) =>
  groupSmallSections(
    await promisedQuery(SMALL_SECTIONS_SQL, toClassCodeParams(classCode))
  );

export const getClassInfo = async (classCode) => {
  const sql = `
      SELECT *, (${CLASS_LIBEDS_SQL}) as libEds
      FROM classdistribution
               LEFT JOIN departmentdistribution d on classdistribution.dept_abbr = d.dept_abbr AND classdistribution.campus = d.campus
      WHERE classdistribution.campus == "${TWIN_CITIES}" AND
      ${CLASS_CODE_MATCHES_SQL}`;

  const rows = await promisedQuery(sql, toClassCodeParams(classCode));

  return rows.map(parseJSONFromRow);
};

// The class as the data API and the share image show it: by its grades, which
// a class that only ran in small sections does not have.
export const getGradedClassInfo = async (classCode) =>
  (await getClassInfo(classCode)).filter((info) => info.total_students > 0);

let rankedSrtScores;

// Every class's ratings are read and sorted once per server process; a
// failed read is tried again on the next request.
const getRankedSrtScores = () => {
  rankedSrtScores ??= promisedQuery(
    `SELECT srt_vals
     FROM classdistribution
     WHERE campus == "UMNTC" AND srt_vals IS NOT NULL`
  )
    .then((rows) =>
      rankScores(
        rows.map((row) => tryJSONParse(row.srt_vals, {})),
        CARDS.map(({ key }) => key)
      )
    )
    .catch((error) => {
      rankedSrtScores = undefined;
      throw error;
    });
  return rankedSrtScores;
};

/** Where a class's student ratings stand among all classes' ratings. */
export const getSrtPercentiles = async (srtVals) =>
  srtPercentiles(tryJSONParse(srtVals, {}), await getRankedSrtScores());

export const getEveryClassCode = async () => {
  const sql = `
      SELECT dept_abbr, course_num, class_desc
      FROM classdistribution
      WHERE campus == "${TWIN_CITIES}"`;

  const rows = await promisedQuery(sql);

  return rows.map(parseJSONFromRow);
};

export const getEveryProfessorCode = async () => {
  const rows = await promisedQuery(EVERY_INSTRUCTOR_SQL);

  return rows.map(parseJSONFromRow);
};

export const getEveryDepartmentCode = async () => {
  const rows = await promisedQuery(EVERY_DEPARTMENT_SQL);

  return rows.map(parseJSONFromRow);
};

export const getDeptInfo = async (deptCode) => {
  const params = {
    $dept_code: deptCode.toUpperCase(),
  };

  const rows = await promisedQuery(DEPARTMENT_INFO_SQL, params);

  return rows.map(parseJSONFromRow);
};

export const getClassDistribtionsInDept = async (deptCode) => {
  const sql = `
      SELECT *
      FROM departmentdistribution
        LEFT JOIN classdistribution on classdistribution.dept_abbr = departmentdistribution.dept_abbr AND
        classdistribution.campus = departmentdistribution.campus
      WHERE 
        classdistribution.dept_abbr = $dept_code AND
        classdistribution.campus == "${TWIN_CITIES}" AND
        classdistribution.${CLASS_HAS_GRADES_SQL}
      ORDER BY course_num ASC
  `;

  const params = {
    $dept_code: deptCode.toUpperCase(),
  };

  const rows = await promisedQuery(sql, params);

  return rows.map(parseJSONFromRow);
};

export const getClassCardsInDept = async (deptCode) => {
  const params = {
    $dept_code: deptCode.toUpperCase(),
  };

  const rows = await promisedQuery(DEPARTMENT_CLASS_CARDS_SQL, params);

  return rows.map(parseJSONFromRow);
};

export const getClassesWithoutGradesInDept = (deptCode) =>
  promisedQuery(DEPARTMENT_CLASSES_WITHOUT_GRADES_SQL, {
    $dept_code: deptCode.toUpperCase(),
  });

export const getInstructorInfo = async (instructorId) => {
  const params = {
    $instructor_id: instructorId,
  };

  const rows = await promisedQuery(INSTRUCTOR_INFO_SQL, params);

  return rows.map(parseJSONFromRow);
};

export const getInstructorClasses = async (instructorId) => {
  const sql = `
      SELECT *
      FROM professor
               LEFT JOIN distribution d on professor.id = d.professor_id
               LEFT JOIN termdistribution t on d.id = t.dist_id
               LEFT JOIN classdistribution c on d.class_id = c.id
      WHERE professor.id = $instructor_id
      AND c.campus == "${TWIN_CITIES}"
      ${TERM_ROW_ORDER}`;

  const params = {
    $instructor_id: instructorId,
  };

  const rows = await promisedQuery(sql, params);

  return summarizeTerms(groupBy(rows.map(parseJSONFromRow), "class_id"));
};

export const getInstructorClassCards = async (instructorId) => {
  const params = {
    $instructor_id: instructorId,
  };

  const rows = await promisedQuery(INSTRUCTOR_CLASS_CARDS_SQL, params);

  return summarizeTerms(groupBy(rows.map(parseJSONFromRow), "id"));
};

export const getInstructorSmallClasses = async (instructorId) =>
  groupSmallClasses(
    await promisedQuery(INSTRUCTOR_SMALL_CLASSES_SQL, {
      $instructor_id: instructorId,
    }),
    Number(instructorId)
  );

let plainNames;

// The database is read-only, so its accented names, the titles with a dotted
// abbreviation or a symbol, the names of its departments and its names with a
// hyphen are read once.
const getPlainNames = () => {
  plainNames ??= Promise.all(
    [
      [ACCENTED_CLASS_NAMES_SQL, toPlainNames],
      [ACCENTED_INSTRUCTOR_NAMES_SQL, toPlainNames],
      [RESPELLED_CLASS_NAMES_SQL, toRespelledNames],
      [EVERY_DEPARTMENT_SQL, toDepartmentNames],
      [EVERY_DEPARTMENT_OF_A_CLASS_SQL, toDepartmentNames],
      [HYPHENATED_CLASS_NAMES_SQL, toHyphenFreeClassNames],
      [HYPHENATED_INSTRUCTOR_NAMES_SQL, toHyphenFreeNames],
    ].map(async ([sql, toNames]) => toNames(await promisedQuery(sql)))
  ).catch((error) => {
    plainNames = undefined;
    throw error;
  });
  return plainNames;
};

// What a search shows of a class: only one without grades says so.
const toClassResult = (row) => ({
  class_name: row.class_name,
  class_desc: row.class_desc,
  ...(row.no_grades && { no_grades: true }),
});

export const getSearch = async (search) => {
  const [
    plainClassNames,
    plainInstructorNames,
    respelledClassNames,
    departmentNames,
    departmentOfAClassNames,
    hyphenFreeClassNames,
    hyphenFreeInstructorNames,
  ] = await getPlainNames();

  const departmentCodesWithPage = new Set(
    departmentNames.map(([, code]) => code)
  );
  const departmentCodesWithoutPage = new Set(
    departmentOfAClassNames
      .map(([, code]) => code)
      .filter((code) => !departmentCodesWithPage.has(code))
  );

  const plainSearch = toPlainText(search);
  const typed = withoutSpaces(plainSearch);
  const typedName = withSingleSpaces(plainSearch);
  const instructorText = toInstructorSearchText(plainSearch);
  const instructorTyped = withoutSpaces(instructorText);
  const instructorTypedName = withSingleSpaces(instructorText);

  const params = {
    $search: toContainsPattern(typed),
    $escape: LIKE_ESCAPE,
  };

  const departments = await searchDepartments({
    ...params,
    $name_search: toContainsPattern(typedName),
    $typed: typed,
    $typed_name: typedName,
    $word_searches: JSON.stringify(
      toDepartmentWords(plainSearch).map(toContainsPattern)
    ),
  });
  const classSearch = withoutRepeatedWord(search);
  const classTypedSearch = toTypedText(classSearch);
  const searchClasses = async (
    hasGrades,
    classPlainSearch,
    typedSearch,
    department = null
  ) => {
    const classTyped = toClassSearchText(withoutSpaces(classPlainSearch));
    const joinedTitleStart = toJoinedClassTitleStart(classPlainSearch);
    const classWords = toClassWords(classPlainSearch);
    const classParams = {
      $search: toContainsPattern(withoutSpaces(classPlainSearch)),
      $escape: LIKE_ESCAPE,
      $typed_search: toContainsPattern(withoutSpaces(typedSearch)),
      $class_typed: classTyped,
      $class_search: toContainsPattern(classTyped),
      $title_start_search: toContainsPattern(
        ` ${toClassTitleStart(classPlainSearch)}`
      ),
      $joined_title_start_search:
        joinedTitleStart === null
          ? null
          : toContainsPattern(` ${joinedTitleStart}`),
      $word_searches: JSON.stringify(classWords.map(toContainsPattern)),
      $numeral_searches: JSON.stringify(toNumeralSearches(classPlainSearch)),
      $code_words: JSON.stringify(toClassCodeWords(classPlainSearch)),
      $plain_names: plainClassNames,
      $respelled_names: respelledClassNames,
      $department: department,
      $has_grades: hasGrades === null ? null : Number(hasGrades),
    };
    return {
      asWritten: await searchClassesAsWritten(classParams),
      // The classes of one kind, of a search that read both.
      findWithoutHyphens: (kind = hasGrades) =>
        isTypedWithoutHyphen(classPlainSearch, hyphenFreeClassNames.joined)
          ? searchHyphenFreeClasses({
              ...classParams,
              ...hyphenFreeClassNames.params,
              $has_grades: kind === null ? null : Number(kind),
            })
          : [],
    };
  };
  // A search that finds nothing as typed is looked up again without the marks
  // around its one word or the periods that end its words (see
  // toLooserClassSearch), and without them in the text it is typed as too, so
  // a title with its accents still comes first.
  const classPlainSearch = toPlainText(classSearch);
  const looserClassSearch = toLooserClassSearch(classPlainSearch);
  // The searches run for the classes with grades (true) or without (false)
  // after the search as typed found none of them as written, in order.
  const searchClassesNotAsTyped = async (hasGrades) => {
    const classesOfWord =
      looserClassSearch !== classPlainSearch
        ? [
            await searchClasses(
              hasGrades,
              looserClassSearch,
              toLooserClassSearch(classTypedSearch)
            ),
          ]
        : [];
    // A search that still finds nothing is looked up with the department name it
    // holds as the code, among the classes of that department: "physics 1301" is
    // "PHYS 1301". A class with grades is in a department with a page, and one
    // without may be in a department without: "radiology 7101" is "RAD 7101",
    // and "radiology" alone is the classes of RAD.
    const codeSearch = classesOfWord.some(
      ({ asWritten }) => asWritten.length > 0
    )
      ? null
      : toDepartmentCodeSearch(
          looserClassSearch,
          hasGrades ? departmentNames : departmentOfAClassNames,
          hasGrades ? undefined : departmentCodesWithoutPage
        );
    return codeSearch === null
      ? classesOfWord
      : [
          ...classesOfWord,
          await searchClasses(
            hasGrades,
            codeSearch.search,
            codeSearch.search,
            codeSearch.code
          ),
        ];
  };
  // One pass finds the classes with grades and, in the places they leave
  // empty, those without. Each kind found as typed is the result for that
  // kind, and one that is not is looked up again on its own, so a search shows
  // the classes with grades it showed before there were classes without.
  const classesAsTyped = await searchClasses(
    null,
    classPlainSearch,
    classTypedSearch
  );
  // Which of the searches of a kind is shown is told by the titles as they are
  // written alone, so a title found without its hyphens keeps none of them
  // from being run.
  const findClasses = async (hasGrades) => {
    const asTyped = {
      asWritten: classesAsTyped.asWritten.filter(
        (row) => !row.no_grades === hasGrades
      ),
      findWithoutHyphens: () => classesAsTyped.findWithoutHyphens(hasGrades),
    };
    return withHyphenFreeMatchesOf(
      asTyped.asWritten.length > 0
        ? [asTyped]
        : [asTyped, ...(await searchClassesNotAsTyped(hasGrades))],
      (row) => row.class_name
    );
  };
  const gradedClasses = await findClasses(true);
  const ungradedClasses =
    gradedClasses.length === CLASS_SEARCH_LIMIT ? [] : await findClasses(false);
  // The code of a department without a page shows that department's classes
  // first: "ENDO" is the classes of ENDO before other titles with "endo".
  const foundClasses = await withHyphenFreeMatches(
    await findClassesOfDepartmentWithoutPage({
      $dept_code: typedName.toUpperCase(),
    }),
    () => [...gradedClasses, ...ungradedClasses],
    (row) => row.class_name
  );
  // The class without grades that is the search comes first, and it is looked
  // up without the marks the other searches leave out when it is not found
  // with them: "Islam." is "Islam".
  const withExactClassesOf = async (searches) => {
    if (searches.length === 0) return foundClasses;
    const joinedSearch = withoutSpaces(searches[0]);
    const exactClasses = await findExactClassesWithoutGrades({
      $class_typed: toClassSearchText(joinedSearch),
      $search: toContainsPattern(joinedSearch),
      $escape: LIKE_ESCAPE,
    });
    return exactClasses.length > 0
      ? withExactClassesFirst(foundClasses, exactClasses, joinedSearch)
      : withExactClassesOf(searches.slice(1));
  };
  const classes = await withExactClassesOf([
    ...new Set([classPlainSearch, looserClassSearch]),
  ]);
  // A search of nothing but punctuation that names are found without would
  // match every instructor.
  const instructorParams = {
    ...params,
    $search: toContainsPattern(instructorTyped),
    // The apostrophe a name was typed with puts the names that have one
    // first, whichever kind it is, and so do its accents, with or without
    // marks around it: "Lê?" shows Adam Lê first, as "Lê" does.
    $typed_search: toContainsPattern(
      withoutSpaces(
        withoutInstructorMarks(withStraightApostrophes(toTypedText(search)))
      )
    ),
    $plain_names: plainInstructorNames,
    $typed: instructorTyped,
    $typed_name: instructorTypedName,
    $word_searches: JSON.stringify(
      toDistinctWords(instructorTypedName).map(toContainsPattern)
    ),
  };
  const professors = isBlankSearch(instructorText)
    ? []
    : await withHyphenFreeMatches(
        await searchInstructorsAsWritten(instructorParams),
        () =>
          isTypedWithoutHyphen(instructorText, hyphenFreeInstructorNames.joined)
            ? searchHyphenFreeInstructors({
                ...instructorParams,
                ...hyphenFreeInstructorNames.params,
              })
            : [],
        (row) => row.id
      );

  return {
    departments: departments.map(parseJSONFromRow),
    classes: classes.map(toClassResult),
    professors: professors.map(parseJSONFromRow),
  };
};
