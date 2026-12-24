// Sections with no named instructor are filed under this placeholder professor.
export const UNKNOWN_INSTRUCTOR_NAME = "Unknown Instructor";

export const hasUnknownInstructor = (distributions) =>
  distributions.some((dist) => dist.professor_name === UNKNOWN_INSTRUCTOR_NAME);
