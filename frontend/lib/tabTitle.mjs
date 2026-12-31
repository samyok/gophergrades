// Shows a tab title in a <title> element of its own. A browser translating the
// page answers for the text it read and writes that into the element it read it
// from, so a title updated in place could be replaced by an earlier one.
export const showTabTitle = (doc, title) => {
  const fresh = doc.createElement("title");
  fresh.textContent = title;
  const current = doc.querySelector("title");
  if (current) current.replaceWith(fresh);
  else doc.head.appendChild(fresh);
};
