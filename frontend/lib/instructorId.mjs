/**
 * Instructor ids are positive integers, and only their plain decimal
 * spelling ("1000") names a page. SQLite would otherwise coerce "1e3",
 * "1000.0", " 1000" and "01000" to the same id.
 */
export const isInstructorId = (value) => /^[1-9]\d*$/.test(value);
