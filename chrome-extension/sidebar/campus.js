// Runs in Schedule Builder's own JavaScript world, the only place its state can
// be read, and puts the campus the page is showing on the document for the
// content scripts.
const publishCampus = () => {
  const { campus } = SB2.Application;
  document.documentElement.dataset.ggCampus = campus;
  document.documentElement.dataset.ggInstitution =
    SB2.campuses[campus].institution;
};

SB2.Application.on("campus", publishCampus);
publishCampus();
