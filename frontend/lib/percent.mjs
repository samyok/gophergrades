// "25%": a count as a share of a total. A count too small to round to 1%
// reads "<1%" and one just short of the total reads ">99%", so only a count
// of zero is ever "0%" and only the whole total is ever "100%".
export const percentOf = (count, total) => {
  const percent = Math.round((count * 100) / total);
  if (count > 0 && percent === 0) return "<1%";
  if (count < total && percent === 100) return ">99%";
  return `${percent}%`;
};
