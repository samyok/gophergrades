import { count } from "./count.mjs";
import { percentsOf } from "./percent.mjs";

const startsWithVowelSound = (grade) => /^[AF]/.test(grade);

export const gradeHoverText = ({ grade, gradeCount, grades }) => {
  const students = count(gradeCount, "student");
  const article = startsWithVowelSound(grade) ? "an" : "a";
  const percent = percentsOf(grades)[grade] ?? "0%";
  return `${students} got ${article} ${grade} (${percent})`;
};
