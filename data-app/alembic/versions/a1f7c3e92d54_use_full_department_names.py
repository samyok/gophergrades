"""Use the full names of Twin Cities departments stored with truncated ones

Revision ID: a1f7c3e92d54
Revises: c9d27e5a4f18
Create Date: 2026-12-25 01:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a1f7c3e92d54'
down_revision = 'c9d27e5a4f18'
branch_labels = None
depends_on = None

departmentdistribution = sa.table(
    'departmentdistribution',
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('dept_name', sa.VARCHAR),
)

# Truncated name, full name. The full names are from the subject list in https://schedulebuilder.umn.edu/
FULL_NAMES = {
    "AECM": ("Ag Educ, Comm & Mktg", "Agricultural Education, Communication & Marketing"),
    "AEM": ("Aerospace Engineering and Mech", "Aerospace Engineering and Mechanics"),
    "AFRO": ("African Amer & African Studies", "African American and African Studies"),
    "BBE": ("Bioproducts and Biosystems Eng", "Bioproducts and Biosystems Engineering"),
    "BCLA": ("CAPA Barcelona Study Abr Prgm", "CAPA Barcelona Study Abroad Program"),
    "BSE": ("Biology, Society, and Environ", "Biology, Society, and Environment"),
    "CEGE": ("Civil, Environ, and Geo-Engin", "Civil, Environmental, and Geo-Engineering"),
    "CESP": ("Commun Engage Scholars Program", "Community Engagement Scholars Program"),
    "CMB": ("Comparative & Molecular Biosci", "Comparative and Molecular Biosciences"),
    "CNRC": ("Classical/Near Eastern Rel/Cul", "Classical and Near Eastern Religions and Cultures"),
    "CSCL": ("Cultural Stdy/Comparative Lit", "Cultural Studies and Comparative Literature"),
    "CSE": ("Coll of Science, Engineering", "College of Science and Engineering"),
    "CSPH": ("Ctr for Spirituality/Healing", "Center for Spirituality and Healing"),
    "DSSC": ("Develpmt Std and Soc Change", "Development Studies and Social Change"),
    "ECP": ("Experimental and Clinical Phar", "Experimental and Clinical Pharmacology"),
    "EE": ("Electrical & Computer Eng", "Electrical and Computer Engineering"),
    "EEB": ("Ecology, Evolution, and Behav", "Ecology, Evolution, and Behavior"),
    "ESPM": ("Environment Sci, Policy, Mgmt", "Environmental Sciences, Policy, and Management"),
    "FMCH": ("Family Med & Community Health", "Family Medicine and Community Health"),
    "FNRM": ("Forest and Natural Res. Mgmt.", "Forest and Natural Resource Management"),
    "GCD": ("Genetics, Cell Biol/Developmnt", "Genetics, Cell Biology and Development"),
    "GHSR": ("Global Health & Soc Respnsb", "Global Health and Social Responsibility"),
    "GLBT": ("Gay, Lesbian, Bisexual, Transg", "Gay, Lesbian, Bisexual, and Transgender Studies"),
    "GWSS": ("Gender, Women, & Sexuality Std", "Gender, Women, and Sexuality Studies"),
    "HRIR": ("Human Resources/Indus Rel", "Human Resources and Industrial Relations"),
    "HSCI": ("History of Science and Tech", "History of Science and Technology"),
    "HSPH": ("Heritage Studies & Public Hist", "Heritage Studies and Public History"),
    "IDSC": ("Information and Decision Sci", "Information and Decision Sciences"),
    "INAR": ("Interdisciplinary Archaeologic", "Interdisciplinary Archaeological Studies"),
    "JOUR": ("Journalism & Mass Communicat", "Journalism and Mass Communication"),
    "LAMP": ("Laboratory Medicine and Path", "Laboratory Medicine and Pathology"),
    "LANG": ("Language Centr CLA Courseshare", "Language Center CLA Courseshare"),
    "MABA": ("Masters of Appl Bus Analytics", "Masters of Applied Business Analytics"),
    "MBA": ("Master of Business Admin", "Master of Business Administration"),
    "MICA": ("Microbiol/Immun/Cancer Biology", "Microbiology, Immunology, and Cancer Biology"),
    "MILI": ("Medical Industry Leadrshp Inst", "Medical Industry Leadership Institute"),
    "MLSP": ("Medical Laboratory Sciences Pr", "Medical Laboratory Sciences Program"),
    "MM": ("Manufacturing Operations Mgmt", "Manufacturing Operations Management"),
    "MRCO": ("Arabic Lang/Culture in Morocco", "Arabic Language and Culture in Morocco"),
    "MULT": ("Multi-Inst Cross Registration", "Multi-Institution Cross Registration"),
    "NR": ("Natural Resources Sci and Mgmt", "Natural Resources Science and Management"),
    "OLPD": ("Org Leadership, Policy & Dev", "Organizational Leadership, Policy and Development"),
    "OUE": ("Office of Undergrad Education", "Office of Undergraduate Education"),
    "PMED": ("Physical Med & Rehabilitation", "Physical Medicine and Rehabilitation"),
    "SACP": ("Social, Adm, and Clinical Phar", "Social, Administrative, and Clinical Pharmacy"),
    "SCMC": ("Studies in Cinema Media Cultur", "Studies in Cinema and Media Culture"),
    "SLHS": ("Speech-Language-Hearing Sci", "Speech-Language-Hearing Sciences"),
    "SST": ("Studies of Science and Tech", "Studies of Science and Technology"),
    "VBS": ("Veterinary & Biomedical Sci", "Veterinary & Biomedical Sciences"),
}


def rename(dept_abbr: str, old: str, new: str) -> None:
    op.execute(
        departmentdistribution.update()
        .where(
            departmentdistribution.c.campus == "UMNTC",
            departmentdistribution.c.dept_abbr == dept_abbr,
            departmentdistribution.c.dept_name == old,
        )
        .values(dept_name=new)
    )


def upgrade() -> None:
    for dept_abbr, (truncated, full) in FULL_NAMES.items():
        rename(dept_abbr, truncated, full)


def downgrade() -> None:
    for dept_abbr, (truncated, full) in FULL_NAMES.items():
        rename(dept_abbr, full, truncated)
