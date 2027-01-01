// What a visitor can say is wrong with a class or instructor page. A report
// names one of these keys instead of carrying text of its own, so nothing a
// visitor types is ever posted to Discord.
export const REPORT_PROBLEMS = {
  grades: "Grade data looks wrong",
  instructor: "Grades listed under the wrong instructor",
  rating: "Wrong Rate My Professors rating",
  name: "Instructor's name is wrong",
  course: "Course details are wrong",
  privacy: "Privacy concern",
};

// What a page has to show for a problem to be possible there. A problem
// without an entry can be reported from any page.
const NEEDS = {
  grades: "grades",
  instructor: "grades",
  rating: "ratings",
  course: "course",
};

/**
 * The problems a visitor can report from a page, given what it shows:
 * `grades` (a grade breakdown), `ratings` (a Rate My Professors rating) and
 * `course` (a class's title, credits and description).
 */
export const problemsOn = (shows) =>
  Object.keys(REPORT_PROBLEMS).filter(
    (problem) => !NEEDS[problem] || shows[NEEDS[problem]]
  );
