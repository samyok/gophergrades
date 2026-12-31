from .abstract import AbstractSRT
import pandas as pd
from sqlalchemy.orm import lazyload
from db.Models import Session, ClassDistribution
from mapping.mappings import srt_retired_subject_codes

SCORES = ["DEEP_UND", "STIM_INT", "TECH_EFF", "ACC_SUP", "EFFORT", "GRAD_STAND", "RECC"]
# The scores a class page shows.
CARD_SCORES = ["RECC", "EFFORT", "DEEP_UND", "STIM_INT", "ACC_SUP"]
CURRENT_COURSE_NAMES = {
    f"{retired} {crse_nbr}": f"{current} {crse_nbr}"
    for (retired, current), crse_nbrs in srt_retired_subject_codes.items()
    for crse_nbr in crse_nbrs
}


class SRT(AbstractSRT):
    """Implements the interface to get reviews from SRT (Student Rating of Teachers)."""
    
    @staticmethod
    def initialize(filename: str) -> None:
        df = pd.read_csv(filename, encoding='utf-8')
        df.columns = [
            "SUBJECT",
            "CATALOG_NBR",
            "TITLE",
            "TERM",
            *SCORES,
            "RESP"
        ]
        # Rows filed under a retired subject code are averaged with the rows of the class they belong to.
        df["FULL_NAME"] = (df["SUBJECT"] + " " + df["CATALOG_NBR"]).replace(CURRENT_COURSE_NAMES)
        # Ratings run from 1 to 6, so a 0 is a rating that was never collected.
        df[SCORES] = df[SCORES].mask(df[SCORES] == 0)
        # Weight each term by its responses, leaving out terms where that score is missing.
        weights = df[SCORES].notna().mul(df["RESP"], axis=0)
        weighted_scores = df[SCORES].mul(df["RESP"], axis=0)
        courses = df["FULL_NAME"]
        responses = weights.groupby(courses).sum()
        grouped_df = weighted_scores.groupby(courses).sum() / responses
        grouped_df["RESP"] = df["RESP"].groupby(courses).sum()
        SRT.dataframe = grouped_df
        SRT.responses = responses[CARD_SCORES]

    @staticmethod
    def insertReviews() -> None:
        if SRT.dataframe is None:
            raise ValueError("Dataframe is not initialized.")

        # One read of the Twin Cities classes and one commit, so a failed run stores nothing.
        with Session() as session:
            classes = {}
            twin_cities_classes = (
                session.query(ClassDistribution)
                .options(lazyload(ClassDistribution.libeds))
                .filter(ClassDistribution.campus == "UMNTC")
                .order_by(ClassDistribution.id)
            )
            for classDist in twin_cities_classes:
                # Rows sharing a department and number: the first is the one the grade import and the site use.
                classes.setdefault((classDist.dept_abbr, classDist.course_num), classDist)
            for name, row in SRT.dataframe.iterrows():
                subject, crse_nbr = str(name).split(" ", 1)
                classDist = classes.get((subject, crse_nbr))
                if classDist is None:
                    # The ratings file and the grade data can disagree on a course's writing-intensive "W".
                    twin_nbr = crse_nbr[:-1] if crse_nbr.endswith("W") else crse_nbr + "W"
                    if f"{subject} {twin_nbr}" not in SRT.dataframe.index:
                        classDist = classes.get((subject, twin_nbr))
                if classDist is None:
                    print(f"[SRT FAIL] ClassDistribution for {name} not found. Cannot update SRT data.")
                    continue
                # A score nobody answered is NaN, which is not valid JSON; store null.
                # RESPONSES is how many responses each score is the average of: a term that left a score out adds none.
                classDist.srt_vals = {
                    **{score: None if pd.isna(value) else value for score, value in row.items()},
                    "RESPONSES": {score: int(count) for score, count in SRT.responses.loc[name].items()},
                }
                print(f"[SRT UPDATE] Updated {name} with new SRT data")
            session.commit()
