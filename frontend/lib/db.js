import path from "path";
import {
  CLASS_CODE_MATCHES_SQL,
  CLASS_HAS_GRADES_SQL,
  CLASS_LIBEDS_SQL,
  toClassCodeParams,
} from "./classQueries.mjs";
import {
  DEPARTMENT_CLASS_CARDS_SQL,
  DEPARTMENT_INFO_SQL,
  EVERY_DEPARTMENT_OF_A_CLASS_SQL,
  EVERY_DEPARTMENT_SQL,
} from "./departmentQueries.mjs";
import {
  EVERY_INSTRUCTOR_SQL,
  INSTRUCTOR_CLASS_CARDS_SQL,
  INSTRUCTOR_INFO_SQL,
} from "./instructorQueries.mjs";
import { groupSmallSections, SMALL_SECTIONS_SQL } from "./smallSections.mjs";
import { isBlankSearch } from "./blankSearch.mjs";
import { LIKE_ESCAPE, toContainsPattern } from "./likePattern";
import { catalogLink } from "./catalogLink.mjs";
import { tryJSONParse } from "./tryJSONParse.mjs";
import { createQuery } from "./database.mjs";
import {
  ACCENTED_CLASS_NAMES_SQL,
  ACCENTED_INSTRUCTOR_NAMES_SQL,
  RESPELLED_CLASS_NAMES_SQL,
  CLASS_SEARCH_LIMIT,
  CLASS_SEARCH_SQL,
  DEPARTMENT_SEARCH_SQL,
  INSTRUCTOR_SEARCH_SQL,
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
        classdistribution.campus == "UMNTC" AND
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
      WHERE classdistribution.campus == "UMNTC" AND
      ${CLASS_CODE_MATCHES_SQL}`;

  const rows = await promisedQuery(sql, toClassCodeParams(classCode));

  return rows.map(parseJSONFromRow);
};

// The class as the data API and the share image show it: by its grades, which
// a class that only ran in small sections does not have.
export const getGradedClassInfo = async (classCode) =>
  (await getClassInfo(classCode)).filter((info) => info.total_students > 0);

export const getEveryClassCode = async () => {
  const sql = `
      SELECT dept_abbr, course_num, class_desc
      FROM classdistribution
      WHERE campus == "UMNTC"`;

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
        classdistribution.campus == "UMNTC" AND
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
      AND c.campus == "UMNTC"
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

let plainNames;

// The database is read-only, so its accented names, the titles with a dotted
// abbreviation or a symbol and the names of its departments are read once.
const getPlainNames = () => {
  plainNames ??= Promise.all(
    [
      [ACCENTED_CLASS_NAMES_SQL, toPlainNames],
      [ACCENTED_INSTRUCTOR_NAMES_SQL, toPlainNames],
      [RESPELLED_CLASS_NAMES_SQL, toRespelledNames],
      [EVERY_DEPARTMENT_SQL, toDepartmentNames],
      [EVERY_DEPARTMENT_OF_A_CLASS_SQL, toDepartmentNames],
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
});

export const getSearch = async (search) => {
  const [
    plainClassNames,
    plainInstructorNames,
    respelledClassNames,
    departmentNames,
    departmentOfAClassNames,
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

  const departments = await promisedQuery(DEPARTMENT_SEARCH_SQL, {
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
  const searchClasses = (
    hasGrades,
    classPlainSearch,
    typedSearch,
    department = null
  ) => {
    const classTyped = toClassSearchText(withoutSpaces(classPlainSearch));
    const joinedTitleStart = toJoinedClassTitleStart(classPlainSearch);
    const classWords = toClassWords(classPlainSearch);
    return promisedQuery(CLASS_SEARCH_SQL, {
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
    });
  };
  // A search that finds nothing as typed is looked up again without the marks
  // around its one word or the periods that end its words (see
  // toLooserClassSearch), and without them in the text it is typed as too, so
  // a title with its accents still comes first.
  const classPlainSearch = toPlainText(classSearch);
  const looserClassSearch = toLooserClassSearch(classPlainSearch);
  // The classes with grades (true) or without (false) of a search that found
  // none of them as typed.
  const findClassesNotAsTyped = async (hasGrades) => {
    const classesOfWord =
      looserClassSearch !== classPlainSearch
        ? await searchClasses(
            hasGrades,
            looserClassSearch,
            toLooserClassSearch(classTypedSearch)
          )
        : [];
    // A search that still finds nothing is looked up with the department name it
    // holds as the code, among the classes of that department: "physics 1301" is
    // "PHYS 1301". A class with grades is in a department with a page, and one
    // without may be in a department without: "radiology 7101" is "RAD 7101",
    // and "radiology" alone is the classes of RAD.
    const codeSearch =
      classesOfWord.length === 0
        ? toDepartmentCodeSearch(
            looserClassSearch,
            hasGrades ? departmentNames : departmentOfAClassNames,
            hasGrades ? undefined : departmentCodesWithoutPage
          )
        : null;
    return codeSearch === null
      ? classesOfWord
      : searchClasses(
          hasGrades,
          codeSearch.search,
          codeSearch.search,
          codeSearch.code
        );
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
  const gradedAsTyped = classesAsTyped.filter((row) => !row.no_grades);
  const ungradedAsTyped = classesAsTyped.filter((row) => row.no_grades);
  const gradedClasses =
    gradedAsTyped.length > 0
      ? gradedAsTyped
      : await findClassesNotAsTyped(true);
  const emptyPlaces = CLASS_SEARCH_LIMIT - gradedClasses.length;
  const ungradedClasses =
    ungradedAsTyped.length > 0 || emptyPlaces === 0
      ? ungradedAsTyped
      : await findClassesNotAsTyped(false);
  // A search of nothing but punctuation that names are found without would
  // match every instructor.
  const professors = isBlankSearch(instructorText)
    ? []
    : await promisedQuery(INSTRUCTOR_SEARCH_SQL, {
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
      });

  return {
    departments: departments.map(parseJSONFromRow),
    classes: [
      ...gradedClasses.map(toClassResult),
      ...ungradedClasses
        .slice(0, emptyPlaces)
        .map((row) => ({ ...toClassResult(row), no_grades: true })),
    ],
    professors: professors.map(parseJSONFromRow),
  };
};
