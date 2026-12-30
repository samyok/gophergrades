"""Match titles and descriptions to the current catalog

Revision ID: b6e1f4a92c57
Revises: f5a1c9d27b46
Create Date: 2026-12-30 23:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b6e1f4a92c57'
down_revision = 'f5a1c9d27b46'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('course_num', sa.VARCHAR),
    sa.column('class_desc', sa.VARCHAR),
    sa.column('onestop_desc', sa.VARCHAR),
)

# Twin Cities classes whose title the catalog replaced in both Fall 2026 and Spring 2027: the stored title, then the catalog's.
# A class holding any other title was imported since and is left alone.
CATALOG_TITLES = {
    ("HRIR", "4801W"): ("HRIR Capstone: Personal and Organizational Leadership", "Human Resources and Industrial Relations Capstone"),
    ("HSM", "4521W"): ("Inclusion and Equity in Healthcare Management", "Inclusive Excellence: Equity and Performance in Healthcare"),
    ("IDSC", "4411"): ("Information Technology Governance and Assurance", "Accounting Information Systems & IT Governance"),
    ("MSBA", "6321"): ("Data Management, Databases, and Data Warehousing", "Relational Databases for Data Scientists"),
    ("STAT", "8052"): ("Applied Statistical Methods 2: Design of Experiments and Mixed -Effects Modeling", "Applied Statistical Methods 2: Modern Methods of Design and Inference"),
}

# Twin Cities classes whose description the catalog rewrote in both terms: a phrase only the stored description has, then the catalog's text
# as an import stores it. A class without the phrase was imported since and is left alone; SQLite matches it whatever its case.
CATALOG_DESCRIPTIONS = {
    ("AFRO", "1131"): (
        "While issues in Africa have been",
        "This course explores Africa\u2019s opportunities in today\u2019s changing world. Moving beyond old narratives, students will explore the continent\u2019s creativity and resilience amid global change. Through contemporary examples, students will discuss how Africans address social and economic challenges by developing innovative solutions and creating new opportunities. Topics covered include climate change, renewable energy, and locally led adaptation strategies. The course also explores how sports foster peace, social harmony, nation-building, and continental unity. It also examines the rapid growth of digital entrepreneurship, mobile technology, information technology, and Africa\u2019s emerging innovation sector, which are vital to addressing the continent\u2019s challenges.\n",
    ),
    ("AHS", "1611"): (
        "Multi-disciplinary field of medicine. Challenges shaping",
        "This in-person, weekly class immerses students in lectures and discussions from practicing physicians, medical educators, and health leaders who share career insights related to current issues and trending topics in medicine and medical training. These topics are based on physicians\u2019 working experience and reflect emergent insights, including the evolution of medicine and core competencies, the opioid epidemic, rapidly accelerating use of technology, storytelling and humanism, race in medicine, interprofessional teams and teamwork, and more. Students also complete assignments identifying pre-med resources and create a plan for creating a competitive application for medical/physician assistant programs. This course is intended for pre-medical and pre-physician assistant students in any major and any year in school who are considering a career in medicine.",
    ),
    ("ANTH", "3043"): (
        "The relationship of art to culture",
        (
            "This class approaches the subject-matter of art anthropologically. What does approaching art anthropologically entail? As the Greek root of its name, anthropos (human), conveys, anthropology approaches all topics as fresh opportunities to answer the question \u201cwhat is the human?\u201d For this extremely general question, anthropologists examine mental as well as bodily dimensions of human existence. The topic of art is no exception. For an anthropologist, art is both a mental and bodily phenomenon. It is because our \u201cmental\u201d perception is subtlety influenced by our body which is, among other things, mobile. And our moving body, in turn, reflects the shape of the external world. What would this mean for studying art anthropologically? \n"
            "\n"
            "The human \u201cmind\u201d can be cultured, acquire knowledge, cultivate taste, learn refined manners, and so on. But the human body is not as supple, malleable, or versatile. The body which enters a museum and stands in front of an artwork is not essentially different from the body which goes about the daily life. Giving an equal attention to body and mind, anthropologists tend to think that imagination and creativity we find in art are not exclusive to art; they are part of the general human capacity for imagination and creativity. From this angle, an anthropologist would treat an artwork equally whether it is hung in a museum or painted on the side of a building as a mural. Unlike an artwork hung in a museum, a mural is part of the mundane life. Out of the cacophony of urban bustles, things, and people does a mural emerge to encounter us as if by chance.\n"
            "\n"
            "For this reason, anthropology encourages us to treat art\u2019s effects on us side-by-side with the effects of small everyday experiences of beauty, intensity, curiosity, apprehension, etc. With such everyday effects in mind, this class will ask questions such as: Why do we feel \u201cat home\u201d while playing particular video games, but not others? Why does a certain soccer player\u2019s feint motions strike us as novel, magical, or even beautiful? How is it that we find ourselves yearning for the miniature house reflected inside a snow globe? What does a crystal globe do to our perception? Why are we at times stunned by the figure of a person\u2019s face suddenly and fleetingly appearing from moving clouds or on a cliffside? Why do we often find such figures more compelling than any man-made portraits? What does the cloud\u2019s movement and our own mobility have to do with this effect?"
        ),
    ),
    ("ANTH", "4019"): (
        "Pragmatic/structural aspects of social symbolism cross-culturally.",
        (
            "The term \u201csymbol\u201d comes from the Greek word for a shard of pottery. The ancient Greeks entered a pact by breaking a pot in two, each partner keeping a shard as a material proof of their bond. The fit of the two halves was to authenticate the validity of the bond at a future time. The early Christians adopted this Greek idea of symbol for their own purpose. They made the Greek symbol \u2013 a \u201cshard\u201d \u2013 serve as a material, external proof for the Promise that the Savior will return. Why did they need a material proof? It was because during the most trying times of persecution, their subjective convictions alone were not enough; they needed a material, objective reminder of their own convictions. With this symbol, the Christians reassured themselves of their own unshakable faith in redemption, resilience, and hope even in the darkest of the times.\n"
            "\n"
            "How may we apply this Greek idea of symbol to our own ordinary lives? Consider the Internet meme \u201c#MeToo.\u201d The power shown by this meme-symbol resembles the power the early Christians saw from the Greek symbol. For the Christians, the fact that the Greek symbol was only the \u201chalf\u201d of a missing whole stood for what they themselves became after the Fall: half the persons. Likewise with the meme-symbol #MeToo. For its creator, the meme initially stood for what the meme-creator felt that she became after a sexual violation: half the person she used to be. \n"
            "\n"
            "But the Greek symbol had another power both for the Christians as well as for the global community which came to rally around #MeToo. As hinted already, the Greek symbol for Christians also stood for their own unfailing resilience and hope while enduring the state of the Fall. Likewise, the meme-symbol #MeToo stood for, for the community of victims of violation ignited by the meme, their own resilience and unshakable resolve to pursue redemption/justice.\n"
            "\n"
            "How might anthropologists use this idea of symbol in their research? Anthropologists would be especially drawn to how the Greek symbol connects the material world with that of the subjective (as in \u201csubjective conviction\u201d). From this angle, they would ask questions such as: How do social and material environments of a person influence the person\u2019s mental and bodily health? The healing power shown by #MeToo for the affected community justifies such a question. Anthropologists would also inquire about the flipside of the Internet phenomena like #MeToo: how does the algorithm and AI-driven world of the Internet and social media harm a person? More generally, what is the mechanism through which humans interact with tools and technological devices? This class samples the anthropological works which address such questions."
        ),
    ),
    ("ARTS", "3130"): (
        "Traditional printmaking techniques, evolving contemporary",
        (
            "This course explores the print as vehicle for conceptual/personal expression. Students will explore traditional printmaking techniques, study evolving contemporary processes for realizing visual concepts, and examine historical/cultural development of multiple/matrix as means of communication.\n"
            "\n"
            "Prerequisite: ARTS 1103 and must be a Degree Seeking Student."
        ),
    ),
    ("BMEN", "5001"): (
        "Commonly used biomaterials. Chemical/physical aspects. Practical",
        (
            "Fundamentals of biomaterials; material surface properties and biocompatibility; important types of biomaterials, including hydrogels, biodegradable materials, naturally derived biomaterials, and bioactive materials; various applications of biomaterials. The course has three components: lectures by the instructor, guest lectures by researchers in medical device companies, and reading and discussion of research articles published in peer-reviewed scientific journals.\n"
            "\n"
            "A good, balanced knowledge of physics, chemistry, biology, materials science, and engineering is recommended for this course.\n"
            "\n"
            "prereq: BMEN 3311 or MatS 3011 or CSE grad student or instructor consent."
        ),
    ),
    ("COMM", "3601"): (
        "Theoretical systems to explain/direct creation of",
        "\u201cIntroduction to Rhetorical Theory\u201d (i.e., \u201cSpeech/Representation/Power\u201d) is a large-lecture survey of key definitions, intellectual debates, and contemporary research in rhetoric. Its focus is on the distinct objects foregrounded by different theories of rhetoric (e.g., speech,  symbolic action, language/representation, propaganda/disinformation, ideology/power, visual/digital culture, and the public sphere). This course may follow a chronological or topical progression and may be offered via in-person, online, or blended (i.e., both in-person and online) modalities in different semesters.",
    ),
    ("ESL", "3006"): (
        "This 2-credit course is designed for",
        (
            "This course is designed for students who are currently business majors or in a closely-related major. The goal of this course is to help students polish their English skills for effective and culturally appropriate communication in the world of business. The course covers topics such as email for business communication, successful group work, cultural values, communication styles, interviewing, networking, and delivering effective presentations. \n"
            "\n"
            "This course has two major objectives: 1) to help students improve their English skills for internship- or job-seeking purposes, and 2) to help students improve their language, communication, and teamwork skills for use in a professional context in the U.S. \n"
            "\n"
            "prereq: non-native speaker of English"
        ),
    ),
    ("FIN", "1001"): (
        "Emphasis on working toward novice-intermediate low",
        (
            "Tervetuloa! FIN 1001 is an introductory course, and requires no previous knowledge of Finnish language or culture. In this class students get a foothold in the basics of the Finnish language at the Novice Low/Mid level. \n"
            "\n"
            "Structural topics include sound structures, asking simple questions, conjugating verbs, some basic grammatical cases, and understanding differences between English and Finnish. Vocabulary topics include simple daily needs, family, appearance, food, and holidays.\n"
            "\n"
            "Both local and distance students are welcome to join this hybrid course. "
        ),
    ),
    ("FINA", "4329"): (
        "prereq: FINA 4121 or 4121H, 4321",
        (
            "Valuation of equity securities. Principles. Relationship between various valuation approaches. Tools to test self-designed security selection rules.\n"
            "\n"
            "prereq: 4422 or 5322, 4522,  ACCT 5101"
        ),
    ),
    ("GER", "3011W"): (
        "level! We also read the novel,",
        (
            "Course taught in German.\n"
            "\n"
            "This course moves beyond the four-semester language sequence and prepares you to utilize advanced vocabulary and grammatical structures in order to understand, analyze, and communicate information in both social and academic situations. The course is broken into three units focusing on a range of topics and communicative modes, from expressing opinions and debating to analyzing short stories and biographies. In each unit, we learn grammatical structures that are common in each type of text and important phrases that will help bring your German to the next level! We also read the novel Tschick by Wolfgang Herrndorf and watch the film.\n"
            "\n"
            "This course is writing-intensive. Throughout the course, you will write three essays, and each will go through an extensive feedback process. There will also be shorter writing assignments that will serve as springboards to the longer assignments. However, the course also strives to improve your speaking abilities, and you will be encouraged to speak in every class. Assignments such as a class debate, collaborative dialogues, and tandem conversations will increase your German proficiency level. Instructors in this course aim to provide individualized feedback that will help you make significant gains in your German language abilities. Most of class time is spent working in pairs and small groups on a variety of activities.\n"
            "\n"
            "prereq: 1004."
        ),
    ),
    ("GER", "3021"): (
        "German economy, business culture. Practice of",
        (
            "Course taught in German\n"
            "\n"
            "German economy and business culture. Practice of language used in business. Reading/discussion of German business documents. Preparation of formal letters and reports.\n"
            "\n"
            "prereq: 1004"
        ),
    ),
    ("GER", "3104W"): (
        "Introduction to literary analysis. Readings from",
        (
            "Course Taught in German.\n"
            "\n"
            "What does it mean to understand a literary text? Many people assume that analyzing a text in too much detail can take away any enjoyment of the text. This course demonstrates the opposite: that the more closely you know a text, the more enjoyable and memorable it becomes. This course will introduce students to the range of options for literary analysis and to strategies for making convincing arguments about a work of literature. Readings in the class will cross genres, from drama, prose, and lyric poetry, and may span literature in German from the 18th century to the present.\n"
            "\n"
            "Prereq: 3011 or advanced German proficiency."
        ),
    ),
    ("GER", "3441"): (
        "German literature, from 1890 to present,",
        (
            "Course Taught in German.\n"
            "\n"
            "This course will examine German literature from 1890 to the present. This period covers some of the most challenging and tumultuous events in German history. Consequently, the literature of this period offers an unparalleled opportunity to reflect on how literature responds to traumatic events by offering paradigms for understanding them at the levels of the globe, the nation, the community, and the individual.\n"
            "\n"
            "Prereq: 3011 or advanced German proficiency."
        ),
    ),
    ("GER", "3633"): (
        "No knowledge of German required",
        (
            "Taught in English.  \n"
            "\n"
            "All readings are in English, with opportunities for interested students to do primary readings in the target language. Decades after the end of the Second World War, the Holocaust continues to play a formative role in public discourse about the past in Germany and Austria. As the event itself recedes into the past, our knowledge about the Holocaust has become increasingly shaped by literary and filmic representations of it. This course has several objectives: first, to deepen students' historical knowledge of the events and experiences of the Holocaust, and at the same time to introduce critical models for examining the relationship between personal experience, historical events, and forms of representation. This class will introduce students to the debates about the politics of memory and the artistic representation of the Holocaust, with special focus on public debates about the complex ways in which Holocaust memory surfaces in contemporary Germany and Austria, and by the accrual of layers of text and discourse about the Holocaust. We will explore the controversies and debates about public Holocaust memorialization in Germany, Austria, and the U.S. We will also explore the complex interplay between documentary and fictional accounts of the Holocaust, with attention paid to literary and film texts that challenge and \"remediate\" the limits of Holocaust representation. Additional topics will include Holocaust testimony; Holocaust memoirs; 2nd- and 3rd-generation Holocaust literature; the Historians' Debate of the 1980s."
        ),
    ),
    ("GER", "3651"): (
        "Authors include Goethe, Christa Wolf, Enzensberger.",
        "Taught in English.  All readings in English, with opportunities for interested students to do primary readings in the target language. How environmental thinking became social-political force through German literature/culture, with comparisons to global or U.S. developments. Authors include Goethe, Christa Wolf, and Enzensberger.",
    ),
    ("GER", "3655"): (
        "Discourses and practices of social control",
        "Taught in English.  All readings are in English, with opportunities for interested students to do primary readings in the target language. How do societies control their citizens through technologies of surveillance?  From drones to social media, from traffic cameras to face ID, we are aware that more practices of control and surveillance exist than ever before. This course will explore the central conceptual condition for modern ethics: the relationship between individual and society. Paintings, manuals, scholarly and philosophical essays, and literary texts, including writings by Franz Kafka.",
    ),
    ("HIST", "8888"): (
        "prereq: Max 14 cr per semester",
        "prereq: Max 14 credits per semester or summer, 24 credits required.",
    ),
    ("HRIR", "4801W"): (
        "This course is a writing intensive",
        (
            "This course is a writing-intensive capstone course for undergraduate students majoring in Human Resources and Industrial Relations. The major objectives of this course are to help students: 1. Strengthen HR Knowledge and Competencies: Review and apply HR concepts previously introduced in the undergraduate curriculum. 2. Strengthen Written and Oral Communication Skills: Develop greater confidence and effectiveness in communicating ideas in professional settings through written assignments, presentations, discussions, reflections, and applied exercises. 3. Build Connections and Learn from Peers: As students prepare to enter the workforce, strengthen relationships within the HR cohort and create opportunities for shared learning and support for many years to come. 4. Explore the Transition from Student to HR Professional: Reflect on career goals, strengths, values, leadership development, and future professional growth through a series of structured exercises woven throughout the semester, including a capstone paper and action plan, written reflections tied to individual sessions, and small group discussion. 5. Engage with HR Professionals and the HR Community: Interact with HR practitioners, alumni, and guest speakers representing a variety of HR roles and industries.\n"
            "\n"
            "prereq: HRIR 3021 or 3021H; senior status or dept consent"
        ),
    ),
    ("HSM", "4521W"): (
        "a variety of writing modalities to",
        "Good healthcare treats disease; great healthcare dismantles the barriers that cause it. Equipping future healthcare leaders to merge health equity with high-performance operations, this two-phase, writing-intensive course moves from diagnosis to strategic cure. First, uncover the root causes of systemic disparities\u2014including social determinants, implicit bias, and market failures. Then, translate those insights into operational strategy by embedding equity into clinic workflows, data governance, and quality metrics. You\u2019ll complete an actionable Leadership Playbook ready to transform institutional culture and advance sustainable access for all. This dynamic writing intensive course requires students to create problem-solving initiatives in a variety of writing modalities.",
    ),
    ("IDSC", "4411"): (
        "Organizations need to ensure that information",
        (
            "In an era of rapid digital transformation, the reliability of financial reporting is inextricably linked to the robustness of an organization\u2019s IT infrastructure. This course examines the critical role of Information Systems and Controls (ISC) in managing enterprise risk and ensuring regulatory compliance (SOX, GLBA, HIPAA).\n"
            "\n"
            "Students will transition from theoretical frameworks to practical application, analyzing how Automated Business Processes and Information Technology General Controls (ITGCs) support the accuracy of financial statements. The curriculum is specifically designed to align with the AICPA CPA Exam blueprints, focusing on the intersection of technology, audit oversight, and data-driven decision-making.\n"
            "\n"
            "Recommended Prerequisite: IDSC 3001, ACCT 2051."
        ),
    ),
    ("IDSC", "8721"): (
        "choice under conditions of certainty/uncertainty. Seminar",
        "Traditional/current research. Major models/methodologies. Issues of preference, judgment, and choice under conditions of certainty/uncertainty. ",
    ),
    ("JWST", "3633"): (
        "No knowledge of German required",
        "Taught in English. All readings in English, with opportunities for interested students to do primary readings in the target language. Decades after the end of the Second World War, the Holocaust continues to play a formative role in public discourse about the past in Germany and Austria. As the event itself recedes into the past, our knowledge about the Holocaust has become increasingly shaped by literary and filmic representations of it. This course has several objectives: first, to deepen students' historical knowledge of the events and experiences of the Holocaust, and at the same time to introduce critical models for examining the relationship between personal experience, historical events, and forms of representation. This class will introduce students to the debates about the politics of memory and the artistic representation of the Holocaust, with special focus on public debates about the complex ways in which Holocaust memory surfaces in contemporary Germany and Austria, and through the accrual of layers of text and discourse about the Holocaust. We will explore the controversies and debates about public Holocaust memorialization in Germany, Austria, and the U.S. We will also explore the complex interplay between documentary and fictional accounts of the Holocaust, with attention paid to literary and film texts that challenge and \"remediate\" the limits of Holocaust representation. Additional topics will include Holocaust testimony; Holocaust memoirs; 2nd- and 3rd-generation Holocaust literature; the Historians' Debate of the 1980s.",
    ),
    ("MATH", "8401"): (
        "Dimension analysis, similarity solutions, linearization, stability",
        "Systematic approach to modeling problems arising across science and engineering. Dimensional Analysis and Scaling, Perturbation Methods, Kinetics and Dynamical Systems, Stochastic Modeling and Diffusion, Transport and Nonlinear Conservation Laws.",
    ),
    ("MSBA", "6321"): (
        "Fundamentals of database modeling/design, normalization. Extract,",
        "Query relational databases with SQL, the core data-retrieval skill for data science. Write single-table and multi-table queries using joins, subqueries, grouping, aggregation, and window functions. Design sound table structures with DDL and normalization, interpret entity-relationship diagrams, and optimize queries for performance.",
    ),
    ("PA", "5631"): (
        "legal protection for LGBTQ Americans. This",
        (
            "The advancement of LGBTQ rights in the United States has experienced unprecedented success over the last twenty years, shifting both public attitude towards and legal protection for LGBTQ Americans. Yet, recent political attitudes have begun to rollback these rights, particularly for those identifying as trans gender, nonbinary, and/or gender nonconforming. This course will provide an in-depth analysis of historical and current LGBTQ policies with particular emphasis on how these advanced or reduced access, inclusion, and equity.\n"
            "\n"
            "Using an intersectional lens, we will take a critical look at milestones, obstacles, and challenges and examine what they mean for those identifying as LGBTQ. Much of our analysis will focus on how the differential effects of policy intersect with other personal identities including, but not limited to, race, economic status, and ability, and result in not experiencing the benefits of policy passage as quickly or as broadly. Incorporated into this analysis will be readings from queer liberation scholars to help us evaluate the pros and cons of existing LGBTQ policy gains. The course will explore what full equality might look like for LGBTQ people in the United States with an examination of what can and cannot be achieved through policy. Practical application on how policy is made will be intertwined throughout the course.\n"
            "\n"
            "Topics to be covered include the meaning and measurement of LGBTQ identity; estimates of those who identify as LGBTQ; the measurement of Americans\u2019 attitudes on LGBTQ issues and how these attitudes have changed over the past few decades; assessment of changes in law and policies at the national, state and local levels; and the implications of these changes for the lived experience of LGBTQ people and their families, including health, well-being, stigma and discrimination."
        ),
    ),
    ("PSY", "8881"): (
        "Reviews individual research on current topics",
        "Current research topics in quantitative psychology.",
    ),
    ("STAT", "8052"): (
        "Design experiments/analyze data with fixed effects,",
        (
            "This course provides a rigorous foundation in applied methodology and contemporary computational statistics, equipping students with modern tools for valid and reproducible inference in complex empirical settings. The curriculum first establishes a grounding in foundational methodology by exploring specialized topics in experimental design, ranging from specific design methods to optimal design theory, as well as linear mixed-effects modeling for structured, dependent data. Building on these classical frameworks, the course transitions to a suite of modern inferential and computational strategies. Throughout this latter portion, students will explore advanced multiple hypothesis testing to control false discoveries in high-dimensional data, alongside robust uncertainty quantification through resampling techniques like bootstrapping and subsampling, and distribution-free predictive inference via conformal prediction. Ultimately, students will develop both the theoretical intuition and the applied computational skills necessary to bridge classical design with state-of-the-art inferential methods.\n"
            "\n"
            "prereq: 8051 or instr consent."
        ),
    ),
}


def upgrade() -> None:
    for (dept_abbr, course_num), (stored, catalog) in CATALOG_TITLES.items():
        op.execute(
            classdistribution.update()
            .where(
                classdistribution.c.campus == "UMNTC",
                classdistribution.c.dept_abbr == dept_abbr,
                classdistribution.c.course_num == course_num,
                classdistribution.c.class_desc == stored,
            )
            .values(class_desc=catalog)
        )
    for (dept_abbr, course_num), (stored_phrase, catalog) in CATALOG_DESCRIPTIONS.items():
        op.execute(
            classdistribution.update()
            .where(
                classdistribution.c.campus == "UMNTC",
                classdistribution.c.dept_abbr == dept_abbr,
                classdistribution.c.course_num == course_num,
                classdistribution.c.onestop_desc.contains(stored_phrase, autoescape=True),
            )
            .values(onestop_desc=catalog)
        )


def downgrade() -> None:
    # The titles and descriptions are what the catalog lists, and an import may have set them before this ran, so nothing is put back.
    pass
