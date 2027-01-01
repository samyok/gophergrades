# courseInfo.py - Handles API calls to UMN CourseInfo API for course attributes/libed information
# credit to https://github.com/003MattB/ScheduleBuilderImproved this github for saving us on how to use courseInfo

from .abstract import EnhanceBase
from db.Models import DepartmentDistribution, ClassDistribution, Libed, Session, and_
import requests
from sqlalchemy.orm import lazyload
import datetime
from src.clean.deadline import finish_within
from mapping.mappings import libed_mapping, catalog_mapping

API_URL = "https://courses.umn.edu"
# Seconds to wait for a connection, and for each read; without it a stalled server hangs a pool worker forever.
TIMEOUT_SECONDS = 30
# Seconds for the whole request, to stop a server that keeps sending a little.
DEADLINE_SECONDS = 60

# The attributes a Twin Cities course number carries in its last letter.
SUFFIX_LIBEDS = {"W": ["Writing Intensive"], "H": ["Honors"], "V": ["Writing Intensive", "Honors"]}


class CourseInfoEnhance(EnhanceBase):

    def __init__(self, without_grades_only: bool = False):
        """
        `without_grades_only` leaves every class with grades as it is stored: the small-section load sets it, as
        it adds only classes without grades and `main.py` updates the rest with each term's grades.
        """
        super().__init__()
        self.without_grades_only = without_grades_only

    def _updated_classes(self, session, dept_dist: DepartmentDistribution):
        """The stored classes of the department that this run updates."""
        classes = session.query(ClassDistribution).filter(
            and_(ClassDistribution.dept_abbr == dept_dist.dept_abbr, ClassDistribution.campus == dept_dist.campus)
        )
        if self.without_grades_only:
            classes = classes.filter(ClassDistribution.total_students == 0)
        return classes

    def _calculate_current_term(self) -> str:
        """
        Calculates the current UMN term code (STERM) based on the current date.
        Example: Fall 2025 -> (2025-1900) = 125, code = 9 -> "1259"
        """
        now = datetime.datetime.now()
        year = now.year
        month = now.month

        if 1 <= month <= 5:  # Spring
            semester_code = '3'
        elif 6 <= month <= 8:  # Summer
            semester_code = '5'
        else:  # Fall
            semester_code = '9'
        
        sterm = f"{year - 1900}{semester_code}"
        return sterm
    
    def enhance_helper(self, dept_dist: DepartmentDistribution) -> None:
        dept = dept_dist.dept_abbr
        campus = dept_dist.campus
        campus_str = str(campus)

        # Only process UMNTC and UMNRO campuses
        if campus_str not in ["UMNTC", "UMNRO"]:
            return
        
        if self.without_grades_only:
            with Session() as session:
                if self._updated_classes(session, dept_dist).first() is None:
                    return

        current_term = self._calculate_current_term()
        link = f"{API_URL}/campuses/{campus_str.lower()}/terms/{current_term}/courses.json?q=subject_id={dept}"

        with finish_within(DEADLINE_SECONDS, lambda: requests.get(link, timeout=TIMEOUT_SECONDS)) as url:
            try:
                req = url.json()
                courses = req.get("courses", [])
            except ValueError as e:
                print("[CI Enhance] JSON Error:", e)
                return
            
        session = Session()
        libeds = self._libeds_by_name(session)
        for course in courses:
            course_nbr = course["catalog_number"]
            class_dist = self._updated_classes(session, dept_dist).filter(ClassDistribution.course_num == course_nbr).first()
            if class_dist:

                class_dist.cred_min = course["credits_minimum"]
                class_dist.cred_max = course["credits_maximum"]
                class_dist.onestop = f"https://{catalog_mapping.get(campus_str)}.catalog.prod.coursedog.com/courses/{course['course_id']}1"
                class_dist.onestop_desc = course["description"]
                class_dist.class_desc = course["title"]

                class_dist.libeds.clear()
                
                for attribute in course.get("course_attributes", []):
                    family = attribute.get("family", "")
                    attr_id = attribute.get("attribute_id", "")
                    api_key = f"{family}_{attr_id}"
                    
                    if api_key in libed_mapping:
                        libed_name = libed_mapping[api_key]
                    elif attr_id in libed_mapping:
                        libed_name = libed_mapping[attr_id]
                    else:
                        continue
                    # Removed logging for libed not found due to many irrelevant unmapped attributes making it hard to monitor
                    # [CI Enhanced] Libed mapping not found for attribute: ONL_ONLINE / ONLINE
                    # [CI Enhanced] Libed mapping not found for attribute: DELM_08 / 08
                    # There are more examples like this but they are not useful to log
                    
                    if libeds[libed_name] not in class_dist.libeds:
                        class_dist.libeds.append(libeds[libed_name])
                        
                print(f"[CI Enhance] Updated [{class_dist.campus}] {class_dist.dept_abbr} {class_dist.course_num} : Libeds: ({class_dist.libeds})")
        session.commit()
        session.close()

        # Only once the catalog has been read: a class it lists must keep what it says, not what its suffix says.
        if campus_str == "UMNTC":
            self._tag_never_listed_classes_by_suffix(dept_dist)

    def _tag_never_listed_classes_by_suffix(self, dept_dist: DepartmentDistribution) -> None:
        """
        Tags the classes no import has found in the catalog, which have no attributes to read, with what their
        suffix says. A class the catalog has listed, now or in an earlier import, keeps exactly what it was given.
        Such a class is told by its credits: its link is dropped once its catalog page is retired.
        """
        with Session() as session:
            never_listed = self._updated_classes(session, dept_dist).filter(ClassDistribution.cred_min.is_(None))
            libeds = {}
            for class_dist in never_listed:
                for libed_name in SUFFIX_LIBEDS.get(class_dist.course_num[-1], []):
                    if libed_name not in libeds:
                        libeds[libed_name] = session.query(Libed).options(lazyload(Libed.class_dists)).filter(Libed.name == libed_name).one()
                    if libeds[libed_name] not in class_dist.libeds:
                        class_dist.libeds.append(libeds[libed_name])
            session.commit()

    @staticmethod
    def _libeds_by_name(session) -> dict[str, Libed]:
        """Every tag by its name, read once and without the classes that carry it."""
        return {libed.name: libed for libed in session.query(Libed).options(lazyload(Libed.class_dists))}
