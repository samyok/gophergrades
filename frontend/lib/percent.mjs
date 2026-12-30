// { S: 98, N: 1, W: 1 }: each grade's share of every student in `grades`, in
// whole percents that total 100. Rounding each share on its own can total 99
// or 101, so shares are rounded down and the points left over go to the
// largest remainders.
export const pointsOf = (grades) => {
  const entries = Object.entries(grades);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  if (total === 0) {
    return Object.fromEntries(entries.map(([grade]) => [grade, 0]));
  }

  const shares = entries.map(([grade, count]) => {
    const points = Math.floor((count * 100) / total);
    return { grade, count, points, remainder: (count * 100) % total };
  });
  const leftOver = 100 - shares.reduce((sum, { points }) => sum + points, 0);
  const lifted = new Set(
    [...shares]
      // on a tie the point goes to the smaller count, where it shows most, and
      // between equal counts to the first grade by name, whatever order they
      // are stored in
      .sort(
        (a, b) =>
          b.remainder - a.remainder ||
          a.count - b.count ||
          a.grade.localeCompare(b.grade)
      )
      .slice(0, leftOver)
      .map(({ grade }) => grade)
  );

  return Object.fromEntries(
    shares.map(({ grade, points }) => [
      grade,
      lifted.has(grade) ? points + 1 : points,
    ])
  );
};

// { S: "98%", N: "1%", W: "1%" }: `pointsOf` as text. A count too small to
// get a point reads "<1%" and one just short of the total reads ">99%", so
// only a count of zero is ever "0%" and only the whole total is ever "100%".
export const percentsOf = (grades) => {
  const points = pointsOf(grades);
  const total = Object.values(grades).reduce((sum, count) => sum + count, 0);
  const percentOf = (grade, count) => {
    if (count > 0 && points[grade] === 0) return "<1%";
    if (count < total && points[grade] === 100) return ">99%";
    return `${points[grade]}%`;
  };
  return Object.fromEntries(
    Object.entries(grades).map(([grade, count]) => [
      grade,
      percentOf(grade, count),
    ])
  );
};
