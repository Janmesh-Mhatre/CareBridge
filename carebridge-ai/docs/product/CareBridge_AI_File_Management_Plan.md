# CareBridge AI --- File Management Plan

**Project:** Codegeist Hackathon\
**Repository:** `carebridge-ai`\
**Development model:** Solo development\
**Documentation:** GitHub + Confluence\
**Application data and file storage:** Supabase

------------------------------------------------------------------------

## 1. Purpose

This document defines how CareBridge AI's source code, project
documentation, application data, and uploaded documents will be
organized and managed during development.

The goal is to keep the project easy to navigate, secure, and
maintainable without adding unnecessary process overhead.

## 2. Confirmed tool responsibilities

  -----------------------------------------------------------------------
  Tool                                Responsibility
  ----------------------------------- -----------------------------------
  **GitHub**                          Source code, version control,
                                      branches, commits, pull requests,
                                      and documentation copies

  **Confluence**                      Central project knowledge base,
                                      product documentation, technical
                                      explanations, and decisions

  **Supabase**                        Application database,
                                      authentication, row-level security,
                                      and private file storage

  **Atlassian Jira / JSM / Forge**    Development and application
                                      workflow integrations, as
                                      applicable

  **Groq / AI services**              AI-assisted drafting and workflow
                                      support, subject to clinician
                                      review
  -----------------------------------------------------------------------

GitHub and Confluence support the development process. Supabase and
configured integrations support the running application. They have
different responsibilities and should not be treated as interchangeable
storage locations.

## 3. GitHub repository

Create one private GitHub repository named `carebridge-ai`.

Suggested description:

> AI-powered post-consultation healthcare communication and follow-up
> coordination platform.

### 3.1 Repository structure

Start with the following structure and add folders only when the
implementation needs them:

``` text
carebridge-ai/
├── frontend/
│   ├── public/
│   └── src/
│       ├── assets/
│       ├── components/
│       ├── context/
│       ├── hooks/
│       ├── layouts/
│       ├── pages/
│       │   ├── doctor/
│       │   └── patient/
│       ├── services/
│       └── types/
├── backend/
│   └── src/
│       ├── ai/
│       ├── config/
│       ├── controllers/
│       ├── integrations/
│       │   └── atlassian/
│       ├── middleware/
│       ├── routes/
│       ├── services/
│       └── utils/
├── supabase/
│   ├── migrations/
│   └── seed.sql
├── atlassian/
│   └── forge/
│       ├── manifest.yml
│       └── src/
├── docs/
│   ├── product/
│   ├── architecture/
│   ├── database/
│   ├── api/
│   ├── integrations/
│   └── demo/
├── tests/
│   ├── frontend/
│   ├── backend/
│   └── integrations/
├── scripts/
├── .env.example
├── .gitignore
└── README.md
```

The exact frontend framework, backend framework, and integration
implementation should follow the project's confirmed technology
decisions. Do not create empty folders merely to match this template.

### 3.2 What belongs in GitHub

-   Application source code.
-   Database migrations and safe seed scripts.
-   Forge application configuration and integration code.
-   Automated tests.
-   Setup instructions and technical documentation.
-   Sanitized synthetic data used for development and demonstrations.
-   `.env.example` files containing variable names and placeholder
    values only.

### 3.3 What must not be committed

-   Real API keys, passwords, tokens, or private certificates.
-   Actual `.env` files.
-   Real patient records or identifiable medical documents.
-   Production database dumps.
-   Private storage credentials.
-   Temporary build output, dependency folders, and local editor state
    unless deliberately required.

Ensure `.gitignore` excludes at least:

``` gitignore
node_modules/
dist/
build/
.env
.env.*
!.env.example
.DS_Store
coverage/
```

Review this list against the chosen tooling before relying on it.

## 4. Git workflow for solo development

Use `main` as the stable branch. Create a feature branch for each
meaningful development milestone.

Example branches:

-   `feature/project-setup`
-   `feature/authentication`
-   `feature/doctor-dashboard`
-   `feature/patient-portal`
-   `feature/ai-summary`
-   `feature/atlassian-integration`

Recommended workflow:

1.  Start from the latest `main`.
2.  Create a feature branch.
3.  Implement one coherent feature or milestone.
4.  Run relevant checks and tests.
5.  Commit with a descriptive message.
6.  Push the branch.
7.  Review the changes, then merge into `main`.
8.  Keep `main` in a working, demonstrable state.

Use these commit prefixes:

  Prefix        Use
  ------------- -------------------------------
  `feat:`       New feature
  `fix:`        Bug fix
  `docs:`       Documentation change
  `refactor:`   Code restructuring
  `test:`       Test changes
  `chore:`      Configuration and maintenance

Example:

``` bash
git add .
git commit -m "feat: add doctor consultation form"
git push origin feature/doctor-dashboard
```

Pull requests are useful even for a solo developer because they provide
a review checkpoint before changes enter the stable application. Keep
the process lightweight.

## 5. Confluence documentation space

Create a Confluence space named **CareBridge AI**.

Use it as the central knowledge base. Keep detailed explanations,
product decisions, architecture notes, and team-facing guides there. Do
not use it as a replacement for source control.

### 5.1 Suggested page structure

1.  **Product Overview**
    -   Project concept
    -   Problem statement
    -   Product objectives
    -   Doctor perspective
    -   Patient perspective
2.  **Technical Architecture**
    -   System architecture
    -   Technology stack
    -   Database design
    -   Authentication and permissions
3.  **Development**
    -   Development roadmap
    -   Feature specifications
    -   API documentation
    -   Local setup guide
4.  **Atlassian Integration**
    -   Jira configuration and workflows
    -   Jira Service Management workflows
    -   Forge integration
    -   Confluence knowledge integration
    -   Rovo use cases
5.  **AI and LLM**
    -   AI integration notes
    -   Prompt specifications
    -   Expected output formats
    -   Human review and approval workflow
6.  **Hackathon Demo**
    -   Demo scenario
    -   Synthetic patient profiles
    -   Demo script
    -   Known limitations

### 5.2 GitHub versus Confluence

  GitHub                            Confluence
  --------------------------------- ---------------------------------------
  Actual source code                Explanation of architecture
  SQL migration files               Database design documentation
  API implementation                API reference and examples
  Forge configuration               Integration explanation and decisions
  README and setup files            Detailed development guide
  Commit and pull-request history   Project decisions and notes

Keep the three original project documents as reference material. Upload
them to the relevant Confluence pages and retain copies in
`docs/product/` in GitHub. Preserve the originals; record implementation
decisions and later changes separately rather than silently rewriting
the original product concept.

## 6. Supabase application data and file storage

Supabase is the planned application data layer. Use PostgreSQL for
structured records, Supabase Auth for authentication, Row Level Security
(RLS) for data access controls, and private Storage buckets for uploaded
documents.

### 6.1 Initial logical database tables

  -----------------------------------------------------------------------
  Table                               Responsibility
  ----------------------------------- -----------------------------------
  `profiles`                          Application user profile and role
                                      information

  `patients`                          Patient profile references

  `consultations`                     Consultation information

  `consultation_summaries`            AI drafts and clinician-approved
                                      summaries

  `care_instructions`                 Doctor-approved patient
                                      instructions

  `patient_questions`                 Patient questions and response
                                      references/status

  `follow_up_tasks`                   Follow-up actions and their
                                      workflow status

  `audit_logs`                        Important application events

  `documents`                         Uploaded file metadata and storage
                                      references
  -----------------------------------------------------------------------

These are initial logical entities, not a final database schema. Define
relationships, constraints, retention rules, and access policies before
implementing migrations.

### 6.2 Private Storage buckets

Create private buckets for the document categories needed by the
prototype:

  Bucket                     Intended content
  -------------------------- -------------------------------------------
  `consultation-documents`   Permitted consultation-related documents
  `lab-reports`              Synthetic lab reports for the prototype
  `approved-summaries`       Clinician-approved consultation summaries
  `care-instructions`        Patient-facing care instructions

Example object path:

``` text
approved-summaries/
└── {patient-reference}/
    └── {consultation-reference}/
        └── summary.pdf
```

Use opaque, non-identifying references in storage paths. Avoid patient
names, dates of birth, or other identifying details in filenames and
object paths.

### 6.3 Document metadata

The `documents` table should contain fields such as:

-   `file_id`: unique document identifier.
-   `patient_id`: associated patient reference.
-   `uploaded_by`: authorized uploader reference.
-   `file_name`: sanitized display filename.
-   `file_type`: validated media type.
-   `storage_path`: private object path.
-   `created_at`: upload timestamp.
-   `visibility`: permitted audience or access classification.
-   `approval_status`: applicable review status.

The database stores metadata and references; the actual file bytes
remain in private object storage.

### 6.4 File access and security rules

1.  Patients may access only their own authorized documents.
2.  Doctors and staff may access only records within their authorized
    scope.
3.  Internal notes and operational tasks must not be exposed through
    patient-facing views.
4.  Keep storage buckets private.
5.  Authorize file access on the server and use short-lived signed URLs
    where appropriate.
6.  Validate file size, extension, and actual content type before
    accepting uploads.
7.  Never expose a Supabase service-role key in frontend code.
8.  Apply least-privilege permissions and audit important access and
    changes.
9.  Use synthetic patient data for the hackathon demonstration.

Do not store unrestricted identifiable patient medical records in
ordinary Jira issues or Confluence pages. Supabase/CareBridge remains
the intended source of truth for application clinical data. Atlassian
workflows should receive only the minimum authorized, preferably
pseudonymous, information they need.

## 7. Environment configuration and secrets

Keep frontend and backend configuration separate. Commit example files
with variable names and placeholders, never real credentials.

Example backend `.env.example`:

``` env
PORT=5000
NODE_ENV=development

SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=

GROQ_API_KEY=

ATLASSIAN_CLIENT_ID=
ATLASSIAN_CLIENT_SECRET=
ATLASSIAN_REDIRECT_URI=
```

Example frontend `.env.example`:

``` env
VITE_API_BASE_URL=
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Use only the variables required by the actual implementation.
Frontend-exposed variables are public to the browser; never place
privileged keys there. Keep privileged operations on the backend and use
the appropriate authentication and authorization flow for integrations.

## 8. How the systems connect

-   **GitHub** stores the application code, migrations, tests, and
    version history.
-   **Confluence** stores the team's product and technical knowledge.
-   **Supabase** stores application records, authentication data, and
    private uploaded files.
-   **Atlassian integrations** coordinate permitted workflow tasks,
    requests, and approved knowledge retrieval.
-   **AI services** assist with drafting, summarization, and
    categorization, with human review wherever clinical content is
    involved.

These systems have distinct responsibilities. Avoid unnecessary
duplication of sensitive information across them.

## 9. Recommended implementation sequence

### Phase 1 --- Local development setup

-   Install Git, Node.js, and VS Code.
-   Create the private GitHub repository.
-   Clone the repository locally.
-   Create the initial folder structure.
-   Configure `.gitignore` and `.env.example`.

### Phase 2 --- Supabase setup

-   Create a Supabase project.
-   Configure authentication.
-   Design the initial database schema.
-   Create migrations and safe synthetic seed data.
-   Implement and test RLS policies.
-   Create private Storage buckets.

### Phase 3 --- Confluence setup

-   Create the CareBridge AI space.
-   Upload the three original project documents.
-   Create architecture and technical documentation pages.
-   Maintain the development roadmap and decision log.

### Phase 4 --- Application foundation

-   Configure the frontend and backend.
-   Connect frontend to backend.
-   Connect backend to Supabase.
-   Implement authentication and role-based access.
-   Verify access restrictions before adding sensitive workflows.

### Phase 5 --- Core feature development

-   Doctor dashboard.
-   Patient portal.
-   Consultation management.
-   AI-generated summary drafts.
-   Clinician approval and publishing.
-   Patient questions and responses.
-   Follow-up management.

### Phase 6 --- Integrations and demonstration

-   Integrate the selected AI service.
-   Implement Jira and JSM workflows.
-   Integrate approved Confluence knowledge.
-   Demonstrate Rovo assistance if available and configured.
-   Test the complete post-consultation workflow.
-   Prepare deployment and demo materials.

## 10. MVP scope control

CareBridge is a post-consultation communication and follow-up
coordination platform, not a complete electronic medical record system.
File management should support the core workflow rather than become a
separate product.

  Capability                             MVP priority
  -------------------------------------- --------------
  Source-code organization               Essential
  Environment configuration              Essential
  Database schema and migrations         Essential
  Synthetic consultation data            Essential
  AI-generated consultation summary      Essential
  Clinician approval before publishing   Essential
  Storage of approved summaries          Useful
  Patient lab-report uploads             Later
  OCR and document extraction            Later
  Full medical document repository       Out of scope

The MVP demonstration should show one complete loop: doctor records a
consultation, AI drafts a summary, the doctor approves it, the patient
receives it, the patient asks a question, and the clinic responds while
follow-up work remains trackable.

## 11. Initial setup checklist

-   [ ] Install Git, Node.js, and VS Code.
-   [ ] Create the private GitHub repository.
-   [ ] Clone the repository locally.
-   [ ] Create the initial folder structure.
-   [ ] Configure `.gitignore` and environment examples.
-   [ ] Create the Supabase project.
-   [ ] Configure Supabase Auth.
-   [ ] Create database schema and migrations.
-   [ ] Implement and test initial RLS policies.
-   [ ] Create private Storage buckets.
-   [ ] Add synthetic seed data.
-   [ ] Create the Confluence space.
-   [ ] Upload the three original project documents.
-   [ ] Create technical architecture documentation.
-   [ ] Connect the frontend and backend.

## 12. Working principle

Keep the setup simple, the source code version-controlled, the
documentation understandable, and application data access-controlled.

Build the foundation first, then add features in small, testable
milestones. Do not expand file management into a full medical records
system during the hackathon.
