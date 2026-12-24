import { count } from "./count.mjs";

const startsWithVowelSound = (grade) => /^[AF]/.test(grade);

export const gradeHoverText = ({ grade, gradeCount, totalStudents }) => {
  const article = startsWithVowelSound(grade) ? "an" : "a";
  const percent = Math.round((gradeCount * 100) / totalStudents);
  return `${count(gradeCount, "student")} got ${article} ${grade} (${percent}%)`;
};
