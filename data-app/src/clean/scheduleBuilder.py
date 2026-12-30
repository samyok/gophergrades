import pandas as pd
from abstract import CleanBase
from deadline import finish_within
import requests
from requests.adapters import HTTPAdapter
from urllib3.util import Retry
from typing import Optional

API_URL = "https://schedulebuilder.umn.edu/api.php"
# Schedule Builder answers with this for terms and courses it does not serve.
REJECTED_STATUS = 400
RETRIED_STATUSES = (500, 502, 503, 504)
# Seconds to wait for a connection, and for each read; without it a stalled server hangs the clean step forever.
TIMEOUT_SECONDS = 10
# Seconds for a whole query, retries included, to stop a server that keeps sending a little.
DEADLINE_SECONDS = 60

class ScheduleBuilderCleaner(CleanBase):
    def __init__(self):
        super().__init__()
        retries = Retry(total=3, backoff_factor=1, status_forcelist=RETRIED_STATUSES, raise_on_status=False)
        self.session = requests.Session()
        self.session.mount(API_URL, HTTPAdapter(max_retries=retries))

    def fetch(self, params: dict) -> Optional[requests.Response]:
        """Query Schedule Builder, retrying outages and stalled requests.

        :return: The response, or None when Schedule Builder rejects the request.
        :raises requests.RequestException: If Schedule Builder is still failing, stalled or unreachable after the retries.
        """
        resp = finish_within(DEADLINE_SECONDS, lambda: self.session.get(API_URL, params=params, timeout=TIMEOUT_SECONDS))
        if resp.status_code == REJECTED_STATUS:
            return None
        resp.raise_for_status()
        return resp

    def fetch_unknown_prof(self, x: pd.DataFrame) -> pd.DataFrame:
        dept = x["SUBJECT"].iloc[0]
        catalog_nbr = x["CATALOG_NBR"].iloc[0]
        if not x["NAME"].isnull().any():
            print(f"[SB PRESENT] Skipping search for {dept} {catalog_nbr}")
            return x
        
        term = str(x["TERM"].iloc[0])
        institution = str(x["INSTITUTION"].iloc[0])
        campus = str(x["CAMPUS"].iloc[0])

        course_resp = self.fetch(
            {
                "type": "course",
                "institution": institution,
                "campus": campus,
                "term": term,
                "subject": dept,
                "catalog_nbr": catalog_nbr,
            }
        )

        if course_resp is None:
            print(f"[SB REJECTED] No section data for {dept} {catalog_nbr}, using Unknown Instructor")
            return x.fillna({"NAME": "Unknown Instructor"})

        data = course_resp.json()
        
        sections = data.get("sections", [])

        if len(sections) == 0:
            # No data to work with.
            return x.fillna({"NAME": "Unknown Instructor"})

        sections_resp = self.fetch(
            {
                "type": "sections",
                "institution": institution,
                "campus": campus,
                "term": term,
                "class_nbrs": ", ".join([str(x) for x in data["sections"]]),
            }
        )

        if sections_resp is None:
            print(f"[SB REJECTED] No section data for {dept} {catalog_nbr}, using Unknown Instructor")
            return x.fillna({"NAME": "Unknown Instructor"})

        lectures = []
        section_lectures = []
        for item in sections_resp.json():
            if not item.get("auto_enroll_sections?"):
                if not item.get("meetings"):
                    # This course just doesn't meet so skip it
                    continue

                for meeting in item["meetings"]:
                    if meeting.get("instructors"):
                        instructor_info = meeting["instructors"][0]
                        lectures.append(
                            (
                                item["id"],
                                instructor_info.get("label_name", "Unknown Instructor"),
                                instructor_info.get("internet_id", ""),
                            )
                        )
                        section_lectures.append((item["section_number"], item["id"]))
                        break
            else:
                section_lectures.append((item["section_number"], item["auto_enroll_sections"][0]))

        lectures_df = pd.DataFrame(lectures, columns=["LECTURE_ID", "NAME", "INTERNET_ID"])
        section_lectures_df = pd.DataFrame(section_lectures, columns=["CLASS_SECTION", "LECTURE_ID"])
        # Every section, the lecture itself included, takes its lecture's instructor.
        section_instructors = pd.merge(section_lectures_df, lectures_df, on="LECTURE_ID").drop(columns="LECTURE_ID")

        merged_total = pd.merge(x, section_instructors, on="CLASS_SECTION", how="left", suffixes=("", "_FOUND"))
        for column in ("NAME", "INTERNET_ID"):
            merged_total[column] = merged_total[column].fillna(merged_total.pop(f"{column}_FOUND")).astype("string")

        merged_total = merged_total.fillna({"NAME": "Unknown Instructor"})

        print(f"[SB SEARCH] Filled data for {dept} {catalog_nbr}")

        return merged_total

