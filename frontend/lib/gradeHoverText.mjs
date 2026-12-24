const startsWithVowelSound = (grade) => /^[AF]/.test(grade);

export const gradeHoverText = ({ grade, gradeCount, totalStudents }) => {
  const students = gradeCount === 1 ? "student" : "students";
  const article = startsWithVowelSound(grade) ? "an" : "a";
  const percent = Math.round((gradeCount * 100) / totalStudents);
  return `${gradeCount} ${students} got ${article} ${grade} (${percent}%)`;
};
