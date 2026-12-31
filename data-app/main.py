import argparse
import pandas as pd
from db.Models import Base, Session, Professor, DepartmentDistribution, compact, engine

from mapping.mappings import dept_mapping
from src.generation.process import Process
from src.enhance.courseInfo import CourseInfoEnhance
from src.rmp.rmp import RMP
from src.srt.srt import SRT

# Add all libeds as defined in libed_mapping. This is a constant addition as there are a finite amount of libed requirements.

# The files cleaned before this term (Spring 2023) hold only Twin Cities classes and have no CAMPUS column.
FIRST_TERM_WITH_CAMPUS = 1233

def load_grades(clean_filename: str) -> pd.DataFrame:
    # Files cleaned before Spring 2025 name the instructor column HR_NAME.
    df = pd.read_csv(clean_filename, dtype={"CLASS_SECTION": str, "CATALOG_NBR": str}).rename(columns={"HR_NAME": "NAME"})
    if "CAMPUS" not in df and (df["TERM"] < FIRST_TERM_WITH_CAMPUS).all():
        df["CAMPUS"] = "UMNTC"
    return df

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description='Run Data Generation!')
    parser.add_argument("clean_filename", type=str, help="The filename of the CSV file to process.")
    parser.add_argument('-dr','--disableRMP', dest='DisableRMP', action='store_true', help='Disables RMP Search.')
    parser.add_argument('-ds','--disableSRT', dest='DisableSRT', action='store_true', help='Disables SRT Updating for Class Distributions.')
    parser.add_argument('-dc','--disableCI', dest='DisableCI', action='store_true', help='Disables CourseInfo Updating for Class Libeds and Attributes.')

    args = parser.parse_args()
    clean_filename = args.clean_filename

    Base.metadata.create_all(engine)

    print("[MAIN] Loading Data")
    df = load_grades(clean_filename)
    print(f"[MAIN] Loaded Data from {clean_filename}")

    print("[MAIN] Defining Libeds")
    Process.process_libeds()
    print("[MAIN] Libeds Defined")

    print("[MAIN] Adding Instructors")
    # Add All Instructors Including an "Unknown Instructor" for non-attributed values to the Database
    # Every row then carries the stored spelling of its instructor, so one person is one group below.
    df["NAME"] = df["NAME"].map(Process.process_profs(df["NAME"].unique()))

    session = Session()
    if session.query(Professor).filter(Professor.name == "Unknown Instructor").first() == None:
        session.add(Professor(name="Unknown Instructor"))
        session.commit()
        print("[MAIN] Added 'Unknown Instructor' to Instructors.")
    session.close()

    print("[MAIN] Finished Instructor Insertion")

    print("[MAIN] Adding Departments")
    session = Session()
    # A department the small sections stored under its code, having no name for it, gets its name with its grades.
    dept_list = [
        (dept.campus, dept.dept_abbr) for dept in session.query(DepartmentDistribution).all()
        if dept.dept_abbr in dept_mapping.get(dept.campus, {})
    ]
    session.close()
    diff_list = set(zip(df['CAMPUS'], df["SUBJECT"])).difference(set(dept_list))
    if len(diff_list) > 0:
        missingDepts = []
        for x in sorted(diff_list):
            print(f"[MAIN] Processing Department: {x[0], x[1]}")
            try:
                Process.process_dept(x)
            except ValueError:
                missingDepts.append(x)

        if len(missingDepts) > 0:
            print(f"[MAIN] The following departments failed to process: {sorted(missingDepts)}")
            raise ValueError("[MAIN] One or more departments failed to process. See errors above.")
    
    else:
        print("[MAIN] No new departments found.")
    
    print("[MAIN] Finished Department Insertion")

    print("[MAIN] Generating Distributions")
    Process.process_new_terms(df)
    print("[MAIN] Finished Generating Distributions")

    if not args.DisableCI:
        print("[MAIN] Beginning CourseInfo Updating")
        session = Session()
        dept_dists = session.query(DepartmentDistribution).all()
        session.close()
        CourseInfoEnhance().enhance(dept_dists)
        print("[MAIN] Finished CourseInfo Updating")
    
    if not args.DisableRMP:
        print("[MAIN] RMP Update For Instructors")
        RMP().update_profs()
        print("[MAIN] RMP Updated")
    
    if not args.DisableSRT:
        print("[MAIN] Beginning SRT Updating")
        SRT.initialize("SRT_DATA/main.csv")
        SRT.insertReviews()
        print("[MAIN] Finished SRT Updating")

    print("[MAIN] Compacting the Database")
    compact(engine)
    print("[MAIN] Database Compacted")
