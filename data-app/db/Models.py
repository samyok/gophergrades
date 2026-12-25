import html
import re

from sqlalchemy import Column, ForeignKeyConstraint, Integer, PrimaryKeyConstraint, SmallInteger, ForeignKey, VARCHAR, JSON, Float, Table, create_engine, and_
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import relationship, sessionmaker, validates
from mapping.mappings import term_to_name

"""
This file establishes the ORM for SqlAlchemy.

Has definitions for Libeds, Distributions, Class Distributions, Professors, and Department Distributions.
"""


Base = declarative_base()

# Windows-1252 punctuation (curly quotes, dashes, bullets) that arrives as the C1 control character with the same byte value.
C1_CONTROL_TO_WINDOWS_1252 = {
    code: char for code in range(0x80, 0xA0) if (char := bytes([code]).decode("cp1252", errors="ignore"))
}


# Catalog text whose original character was lost at the source, so no rule can restore it.
LOST_CHARACTERS = {
    "\u00e2\u00bf\u00bfchildfree\u00e2\u00bf\x9d advocates": "\u201cchildfree\u201d advocates",  # POL 4495
    "a dental clinic\u00e2\x80\u00a6)": "a dental clinic\u2026)",  # AHS 1602
    "the far\u00e2\x80'reaching impacts": "the far-reaching impacts",  # HIST 3514
    "part of the Am\ufffdricas": "part of the Am\u00e9ricas",  # CHIC 1112
    "part of the Am?ricas": "part of the Am\u00e9ricas",  # CHIC 1112, as the catalog serves it now
    "Al-Andal?s": "Al-Andal\u00fas",  # SPAN 3703, not a possessive
    "Na?ve": "Na\u00efve",  # ARTH 5576
    "na?ve": "na\u00efve",  # ESPM 3921 and others
    "nonpro?t": "nonprofit",  # BIOL 5701, a lost "fi" ligature
    "Oceti ?akowi?": "Oceti \u0160akowi\u014b",  # AMIN 3312, not a quoted word
    "?galit?": "\u00e9galit\u00e9",  # AHS 3003, not a quoted word
}

# The catalog serves "?" where it lost an apostrophe, a quotation mark, a dash or a bullet. Only the forms a real question mark cannot take are rewritten.
LOST_PUNCTUATION = (
    (re.compile(r"(?<=[\w.])\?(?=s\b)|(?<=n)\?(?=t\b)", re.IGNORECASE), "\u2019"),  # Firm?s, isn?t
    (
        re.compile(r"\b(I|you|we|they|he|she|it|who|that|there|what)\?(?=(?:ll|ve|re|d|m)\b)", re.IGNORECASE),
        "\\1\u2019",
    ),  # they?ve, but not bi?re
    (
        re.compile(r"(?<![\w?!.])\?(?!(?:How|What|Why|Who|Whose|When|Where|Which|Is|Are|Do|Does|Did|Can|Should|Will)\b)(\w[^?\n]{0,60}[\w,.!])\?(?![\w?])"),
        "\u201c\\1\u201d",
    ),  # ?drug war?, ?tribalism,? as a pair on one line; a lone "?" or the one ending a quoted "?How does it work?" may be a real question
    (re.compile(r"(?<=\S) \?(?= +(?!of\b)\S)"), " \u2013"),  # between words on one line; "about ? of" lost a fraction
    (re.compile(r"^([ \t]*)\?(?=[ \t])", re.MULTILINE), "\\1\u2022"),  # at the start of a line
)


def repair_punctuation(text: str) -> str:
    """Restores punctuation the catalog lost: HTML entities, mis-decoded Windows-1252 characters and "?" placeholders."""
    for broken, repaired in LOST_CHARACTERS.items():
        text = text.replace(broken, repaired)
    for lost, repaired in LOST_PUNCTUATION:
        text = lost.sub(repaired, text)
    return html.unescape(text).translate(C1_CONTROL_TO_WINDOWS_1252)

libedAssociationTable = Table(
    "libedAssociationTable",
    Base.metadata,
    Column("left_id", ForeignKey("libed.id"),primary_key=True),
    Column("right_id", ForeignKey("classdistribution.id"),primary_key=True),
)

class Libed(Base):
    __tablename__ = "libed"
    id = Column(Integer,primary_key=True)
    name = Column(VARCHAR(128),nullable=False,unique=True)
    class_dists = relationship('ClassDistribution',secondary=libedAssociationTable,back_populates="libeds",lazy='selectin')
    def __str__(self) -> str:
        retVal = f"Libed: {self.name}"
        for class_dist in self.class_dists:
            retVal += "\n" + str(class_dist)
        return retVal       
    def __repr__(self) -> str:
        return f"Libed: {self.name}"

class TermDistribution(Base):
    __tablename__ = "termdistribution"
    id = Column(Integer,primary_key=True)
    dist_id = Column(Integer,ForeignKey('distribution.id',ondelete='CASCADE'),nullable=False,index=True)
    students = Column(Integer,nullable=False)
    term = Column(SmallInteger,nullable=False)
    grades = Column(JSON,nullable=False)

    def __str__(self) -> str:
        return f"{self.classdist.dept_abbr} {self.classdist.course_num} taught by {self.dist.prof.name} in {term_to_name(self.term)} for {self.students} students with a grade distribution of {self.grades}"
    def __repr__(self) -> str:
        return f"{self.classdist.dept_abbr} {self.classdist.course_num} taught by {self.dist.prof.name} in {term_to_name(self.term)} for {self.students} students with a grade distribution of {self.grades}"


class Distribution(Base):
    __tablename__ = "distribution"
    id = Column(Integer,primary_key=True)
    class_id = Column(Integer,ForeignKey('classdistribution.id',ondelete='CASCADE'),nullable=False,index=True)
    professor_id = Column(Integer,ForeignKey('professor.id',ondelete='CASCADE'),nullable=True,index=True)
    # There are ocassionally classes that do not have a professor listed, hence why this is nullable
    # It will be displayed as unlisted professor in class distributions.
    term_dists = relationship('TermDistribution',backref="dist")
    def __str__(self) -> str:
        return f"{self.classdist.dept_abbr} {self.classdist.course_num} taught by {self.prof.name} over {len(self.term_dists)} terms."
    def __repr__(self) -> str:
        return f"{self.classdist.dept_abbr} {self.classdist.course_num} taught by {self.prof.name} over {len(self.term_dists)} terms."
        

class Professor(Base):
    __tablename__ = "professor"
    id = Column(Integer,primary_key=True)
    name = Column(VARCHAR(255),nullable=False)
    RMP_score = Column(Float,nullable=True)
    RMP_diff = Column(Float,nullable=True)
    RMP_link = Column(VARCHAR(512),nullable=True)
    x500 = Column(VARCHAR(16),nullable=True)

    dists = relationship('Distribution',backref="prof")

    def __repr__(self) -> str:
        retVal = f"{self.name} has a RMP of {self.RMP_score} and has the following distributions\n"
        for dist in self.dists:
            retVal += f"{repr(dist)}\n"
        return retVal


class ClassDistribution(Base):
    __tablename__ = "classdistribution"
    id = Column(Integer,primary_key=True)

    campus = Column(VARCHAR(8),nullable=True)
    dept_abbr = Column(VARCHAR(4),nullable=True)
    course_num = Column(VARCHAR(8),nullable=True)

    class_desc = Column(VARCHAR(255),nullable=False)
    total_students = Column(Integer,nullable=False)
    total_grades = Column(JSON,nullable=False)
    # ASR VALS
    onestop = Column(VARCHAR(512),nullable=True)
    onestop_desc = Column(VARCHAR(2048),nullable=True)
    cred_min = Column(SmallInteger,nullable=True)
    cred_max = Column(SmallInteger,nullable=True)
    # SRT VALS: Deep Understanding, Stimulated Interest, Technical Effectiveness, Activities Supported Learning, Effort Reasonable, Grading Standards, Recommend, Number Responses
    srt_vals = Column(JSON,nullable=True)

    dists = relationship('Distribution',backref="classdist")
    libeds = relationship('Libed',secondary=libedAssociationTable,back_populates="class_dists",lazy='selectin')

    __table_args__ = (
        ForeignKeyConstraint(['campus','dept_abbr'], ['departmentdistribution.campus','departmentdistribution.dept_abbr']),
    )

    @validates("class_desc")
    def normalize_class_desc(self, key: str, class_desc: str) -> str:
        # Source titles arrive with line breaks, tabs and padding, which search cannot match.
        return " ".join(repair_punctuation(class_desc).split())

    @validates("onestop_desc")
    def repair_onestop_desc(self, key: str, onestop_desc: str | None) -> str | None:
        return onestop_desc and repair_punctuation(onestop_desc)

    def __str__(self) -> str:
        return f"{self.dept_abbr} {self.course_num}: {self.total_grades}"

    def __repr__(self) -> str:
        retVal = f"{self.campus} {self.dept_abbr} {self.course_num} ({self.class_desc}) has been taught to {self.total_students} with an overall distribution of {self.total_grades} comprised of the following:\n"
        for dist in self.dists:
            retVal += f"{repr(dist)}\n"
        return retVal

class DepartmentDistribution(Base):
    __tablename__ = "departmentdistribution"
    campus = Column(VARCHAR(8),nullable=True)
    dept_abbr = Column(VARCHAR(4),nullable=False)
    
    dept_name = Column(VARCHAR(255),nullable=False)
    class_dists = relationship('ClassDistribution',backref="dept",lazy="selectin")

    __table_args__ = (
        PrimaryKeyConstraint('campus','dept_abbr'),
    )

    def __repr__(self) -> str:
        retVal = f"The department of {self.dept_abbr} - {self.dept_name} has the following distributions:\n"
        for dist in self.class_dists:
            retVal += f"{str(dist)}\n"
        return retVal


engine = create_engine("sqlite:///../ProcessedData.db",echo=False,future=True)
if __name__ == "__main__":
    Base.metadata.drop_all(engine)
Base.metadata.create_all(engine)
Session = sessionmaker(bind=engine, autoflush=False)
