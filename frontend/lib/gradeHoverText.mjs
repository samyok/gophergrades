import { count } from "./count.mjs";
import { percentOf } from "./percent.mjs";

const startsWithVowelSound = (grade) => /^[AF]/.test(grade);

export const gradeHoverText = ({ grade, gradeCount, totalStudents }) => {
  const students = count(gradeCount, "student");
  const article = startsWithVowelSound(grade) ? "an" : "a";
  const percent = percentOf(gradeCount, totalStudents);
  return `${students} got ${article} ${grade} (${percent})`;
};
