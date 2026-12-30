from .abstract import AbstractSRT
import pandas as pd
from db.Models import Session, ClassDistribution
from mapping.mappings import srt_retired_subject_codes

SCORES = ["DEEP_UND", "STIM_INT", "TECH_EFF", "ACC_SUP", "EFFORT", "GRAD_STAND", "RECC"]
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
        grouped_df = weighted_scores.groupby(courses).sum() / weights.groupby(courses).sum()
        grouped_df["RESP"] = df["RESP"].groupby(courses).sum()
        SRT.dataframe = grouped_df

    @staticmethod
    def findClass(session, subject: str, crse_nbr: str) -> ClassDistribution | None:
        return session.query(ClassDistribution).filter(
            ClassDistribution.campus == "UMNTC",
            ClassDistribution.dept_abbr == subject,
            ClassDistribution.course_num == crse_nbr
        ).first()

    @staticmethod
    def insertHelper(row: pd.Series) -> pd.Series:
        session = Session()
        try:
            subject, crse_nbr = str(row.name).split(" ", 1)
            classDist = SRT.findClass(session, subject, crse_nbr)
            if classDist is None:
                # The ratings file and the grade data can disagree on a course's writing-intensive "W".
                twin_nbr = crse_nbr[:-1] if crse_nbr.endswith("W") else crse_nbr + "W"
                if f"{subject} {twin_nbr}" not in SRT.dataframe.index:
                    classDist = SRT.findClass(session, subject, twin_nbr)
            if classDist:
                # A score nobody answered is NaN, which is not valid JSON; store null.
                classDist.srt_vals = {
                    name: None if pd.isna(value) else value
                    for name, value in row.items()
                }
                session.commit()
                print(f"[SRT UPDATE] Updated {row.name} with new SRT data")
            else:
                print(f"[SRT FAIL] ClassDistribution for {row.name} not found. Cannot update SRT data.")
        except Exception as e:
            session.rollback()
            print(f"[SRT ERROR] Failed to update {row.name} with SRT data: {e}")
            raise e
        finally:
            session.close()
        return row

    @staticmethod
    def insertReviews() -> None:
        if SRT.dataframe is None:
            raise ValueError("Dataframe is not initialized.")
    
        SRT.dataframe.apply(SRT.insertHelper, axis=1)
