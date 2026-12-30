import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogDescription, joinWrappedLines } from "./catalogDescription.mjs";

const PREREQ = "prereq: Doctoral student, adviser and DGS consent";

test("a placeholder line is dropped and the prereq paragraph kept", () => {
  [
    "TBD",
    "tbd",
    "To be determined",
    "(No description)",
    "(no description)",
    "No description available. ",
    "Not published in catalog.",
    "x",
  ].forEach((placeholder) => {
    assert.equal(catalogDescription(`${placeholder}\n\n${PREREQ}`), PREREQ);
  });
});

test("a description that is only a placeholder is empty", () => {
  [
    "TBD",
    "tbd",
    "To be determined",
    "(No description)",
    "Not published in catalog.",
    "x",
    "",
    null,
    undefined,
  ].forEach((placeholder) => {
    assert.equal(catalogDescription(placeholder), "");
  });
});

test("a real description that starts with similar words is kept", () => {
  [
    "TBD by the instructor each term.",
    "To be determined by respective instructors.\n\nprereq: 5211",
    "Topics to be determined.",
    "No description of the field is complete without fieldwork.",
    "Not published in catalog. Contact the department for details.",
    "Tbd.",
    "X-ray crystallography of proteins.",
  ].forEach((description) => {
    assert.equal(catalogDescription(description), description);
  });
});

test("a parenthesised placeholder is dropped from the start of a line", () => {
  assert.equal(catalogDescription(`(No description) ${PREREQ}`), PREREQ);
});

test("a placeholder below the first line is kept", () => {
  [
    `Topics vary.\nTBD\n\n${PREREQ}`,
    `Topics vary.\n(No description)\n\n${PREREQ}`,
    "Topics vary (no description) each term.",
  ].forEach((description) => {
    assert.equal(catalogDescription(description), description);
  });
});

test("a real description is only trimmed", () => {
  assert.equal(
    catalogDescription("  Intro to circuits.\n\nprereq: 2011\n"),
    "Intro to circuits.\n\nprereq: 2011"
  );
});

test("a sentence wrapped onto the next line is joined with one space", () => {
  [
    [
      "Kinetic theory \nof gases. Collision theories.",
      "Kinetic theory of gases. Collision theories.",
    ],
    [
      "the basics of cutting,\nsewing, and pressing",
      "the basics of cutting, sewing, and pressing",
    ],
    [
      "methods for\nassembling products\nmade of soft goods",
      "methods for assembling products made of soft goods",
    ],
    ["stress and \n deformation", "stress and deformation"],
  ].forEach(([stored, shown]) => {
    assert.equal(catalogDescription(stored), shown);
    assert.equal(joinWrappedLines(stored), shown);
  });
});

test("a wrapped sentence is joined and the breaks around it kept", () => {
  assert.equal(
    catalogDescription(
      `Modes/media of\nrepresentation, their impact.\n\n${PREREQ}\nrepeatable: up to 6 credits`
    ),
    `Modes/media of representation, their impact.\n\n${PREREQ}\nrepeatable: up to 6 credits`
  );
});

test("intended line breaks are kept", () => {
  [
    "Intro to circuits.\n\nprereq: 2011",
    "Intro to control.\nprereq: AEM 2021",
    "Design features.\nPrereq-Dental Anatomy, Biomaterials.",
    "prereq: instructor consent\nrepeatable: Allow up to 6 repetitions",
    "Topics specified in Class Schedule,\nprereq: MATH 1271",
    "prereq: undergraduate- MUS 1502 or higher\ngraduate prerequisite: MUS 3508",
    "prereq: undergraduate- MUS 1502 or higher\ngraduate- MUS 3508 or higher",
    "The course explores:\n• contemporary theories of arts\n• psychological foundations",
    "Course components include:\n- Regular running workouts\n- Instruction in proper form",
    "Areas of focus include: \n* Psychosocial assessment \n* Treatment interventions",
    "Objectives\n1. examine GDP differences across countries\n2. Understand labor markets",
    "Standards are upheld, including: \nthe scope is reasonable (42 hours)\nthe mentor is qualified for this role\nassessment criteria are clear",
    "Course Goals: \na. Describe common models used for improvement work\nb. Utilize common tools",
    "first paragraph\n\nsecond paragraph",
    "immigrant and non-\nimmigrant visas",
  ].forEach((description) => {
    assert.equal(catalogDescription(description), description);
  });
});

test("a break before a capital is joined only inside a wrapped sentence", () => {
  assert.equal(
    catalogDescription(
      "transitions such as those brought\nabout by agriculture, the Age of\nExploration, and industrialization."
    ),
    "transitions such as those brought about by agriculture, the Age of Exploration, and industrialization."
  );
  [
    "Mortuary Science Major\nPre / Co-requisite: 3021W",
    "Fall Semester Only\nThis practicum course is a service-learning course.",
    "Required prereq: adviser consent\nRecommended prereq: APLS 3001",
  ].forEach((description) => {
    assert.equal(catalogDescription(description), description);
  });
});

test("a list ends at the next blank line", () => {
  assert.equal(
    catalogDescription(
      "Topics:\nkinetics\nthermodynamics\n\nStudents study\nboth in depth."
    ),
    "Topics:\nkinetics\nthermodynamics\n\nStudents study both in depth."
  );
});

test("a run of blank lines between paragraphs is shown as one", () => {
  [
    [
      "computer graphics.\n\n\nprereq: coreq CSci 2033",
      "computer graphics.\n\nprereq: coreq CSci 2033",
    ],
    [
      "decision-making.\n\n \n\nStudents will exit",
      "decision-making.\n\nStudents will exit",
    ],
    [
      "studying in Spain.  \n\n\nPrereq: C- or better",
      "studying in Spain.  \n\nPrereq: C- or better",
    ],
    [
      "Sales.\n\n\n\n\nprereq: SMGT major\n\n\nFall, Spring",
      "Sales.\n\nprereq: SMGT major\n\nFall, Spring",
    ],
    [
      `TBD\n\n\nfirst paragraph\n \n \n${PREREQ}`,
      `first paragraph\n\n${PREREQ}`,
    ],
    ["private sectors\n\n\n", "private sectors"],
  ].forEach(([description, shown]) => {
    assert.equal(catalogDescription(description), shown);
  });
});

test("a first line that repeats the class title is dropped", () => {
  [
    ["Financial Accounting ", "Financial Accounting", ""],
    ["Topics in Design.", "Topics in Design", ""],
    [
      "Men's Varsity track and field - Outdoor",
      "Men's Varsity Track and Field-Outdoor",
      "",
    ],
    [
      `Thesis credit: doctoral.\n\n${PREREQ}`,
      "Thesis Credit: Doctoral",
      PREREQ,
    ],
    [
      "Human Threats to Ocean Health\n\nThis grand challenge course addresses the oceans.",
      "Human Threats to Ocean Health",
      "This grand challenge course addresses the oceans.",
    ],
  ].forEach(([description, title, shown]) => {
    assert.equal(catalogDescription(description, title), shown);
  });
});

test("a description that only starts with the class title is kept", () => {
  [
    ["Financial Accounting for managers.", "Financial Accounting"],
    [
      "Directed research in music.\n\nprereq: instr consent",
      "Directed Research",
    ],
    ["An introduction.\n\nFinancial Accounting", "Financial Accounting"],
    ["Financial Accounting", undefined],
    ["Financial Accounting", null],
    ["...", "?"],
  ].forEach(([description, title]) => {
    assert.equal(catalogDescription(description, title), description);
  });
});
