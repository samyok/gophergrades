// Runs in Schedule Builder's own JavaScript world, the only place its state can
// be read, and puts on the document, for the content scripts, the campus and
// term the page is showing and whether the page is still waiting for data.
const publishCampus = () => {
  const { campus } = SB2.Application;
  document.documentElement.dataset.ggCampus = campus;
  document.documentElement.dataset.ggInstitution =
    SB2.campuses[campus].institution;
};

SB2.Application.on("campus", publishCampus);
publishCampus();

// The term as the API takes it, e.g. 1273 for Spring 2027. The page only names
// the term in its breadcrumbs, which it leaves out below 992 px.
const publishTerm = () => {
  document.documentElement.dataset.ggTerm = String(SB2.Application.term);
};

SB2.Application.on("term", publishTerm);
publishTerm();

// Schedule Builder fires "ajax" when its first request starts and when its
// last one ends
const publishLoading = () => {
  document.documentElement.dataset.ggLoading = String(
    SB2.Application.ajax_in_progress
  );
};

SB2.Application.on("ajax", publishLoading);
publishLoading();
