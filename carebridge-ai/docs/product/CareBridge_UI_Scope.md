# CareBridge AI --- UI Scope and Design Specification

**Project:** Codegeist 2026\
**Product:** CareBridge AI\
**Document purpose:** Define the screens, components, navigation, visual
direction, and interaction expectations for the CareBridge user
interface.

------------------------------------------------------------------------

## 1. Product UI principle

CareBridge is **one application with two role-specific experiences**:

-   **Doctor workspace:** a coordination interface for consultation
    preparation, summary approval, patient communication, follow-up
    management, and communication-gap detection.
-   **Patient portal:** a simple care-information and communication
    interface for reading approved information, understanding next
    steps, and asking questions.

The doctor experience may be information-dense where operational work
requires it. The patient experience must remain deliberately minimal.

## 2. Visual design system

### 2.1 Colour palette

The interface must use a monochrome foundation with restrained status
colours.

  Purpose                  Colour
  ------------------------ ---------------------------
  Main background          `#FFFFFF`
  Secondary background     `#F5F5F5`
  Primary text             `#111111`
  Secondary text           `#666666`
  Borders and dividers     `#E5E5E5`
  Primary action buttons   `#111111` with white text
  Pending / attention      `#F4D35E`
  Approved / completed     `#D9EAD3`
  Error / overdue          `#E6B8AF`

**Strict restriction:** Do not use blue or purple anywhere in the UI,
including gradients, hover states, borders, backgrounds, charts, badges,
or decorative elements.

Status colours should be muted and used sparingly. Do not rely on colour
alone to communicate a status; include a text label.

### 2.2 Visual style

-   Minimalistic, professional healthcare product.
-   White space and clear visual hierarchy.
-   Black and white as the dominant colours.
-   Thin, subtle borders and restrained shadows.
-   Consistent spacing and alignment.
-   Slightly rounded rectangular controls; avoid excessive rounding.
-   Clear typography, with a font such as Inter or Manrope.
-   No gradients, glassmorphism, decorative illustrations, or
    unnecessary visual effects.
-   No icons or emojis. Add icons only if explicitly requested and
    approved by the product owner.

### 2.3 Content and layout principles

-   Avoid unnecessary text, repeated explanations, decorative headings,
    and redundant dashboard statistics.
-   Use concise labels and clear action wording.
-   Keep important dates, statuses, ownership, and next actions visible
    where they are needed.
-   Do not remove information required for safe understanding or
    completion of a care-related action.
-   Use consistent page headers, navigation, form labels, buttons, and
    status treatments.

------------------------------------------------------------------------

## 3. Login screen

### 3.1 Shared entry point

Both roles use the same CareBridge login screen. The user selects their
role and enters the corresponding credentials.

### 3.2 Elements

-   CareBridge wordmark / text branding.
-   Short sign-in heading.
-   Role selector:
    -   Patient
    -   Doctor
-   Role-dependent ID field:
    -   Patient ID when Patient is selected.
    -   Doctor ID when Doctor is selected.
-   Password field.
-   Forgot-password entry point.
-   Sign In button.
-   Brief secure-access helper text.

### 3.3 Behaviour

  Selected role   Credentials             Successful destination
  --------------- ----------------------- ------------------------
  Patient         Patient ID + password   Patient dashboard
  Doctor          Doctor ID + password    Doctor dashboard

The backend must verify the user's actual role and permissions. A role
selected in the UI must not itself grant access.

New-user registration, patient onboarding, and doctor application flows
are excluded from this UI scope.

------------------------------------------------------------------------

## 4. Doctor dashboard

### 4.1 Purpose

The doctor dashboard is the primary operational workspace. It should
make pending work and the next required action easy to identify without
overwhelming the doctor.

### 4.2 Main dashboard overview

The homepage should prioritize:

-   Active patient overview.
-   Open patient questions.
-   Consultation summaries awaiting approval.
-   Overdue follow-up actions.
-   Attention-required items with a clear status and next action.

Use concise summary counts only where they help the doctor understand
workload. The main emphasis should be on actionable pending items, not
decorative metrics.

### 4.3 Doctor navigation

The doctor workspace should provide the following areas:

1.  **Dashboard** --- overview of outstanding work and daily priorities.
2.  **Patients** --- authorized patient overview and access to relevant
    patient workflows.
3.  **Consultations** --- consultation workspace and note entry.
4.  **AI Summaries** --- generated drafts awaiting review and approved
    summaries.
5.  **Communication Inbox** --- patient questions, request categories,
    status, age, owner, and response workflow.
6.  **Follow-ups** --- follow-up actions, owners, due dates, and
    statuses.
7.  **Communication Gaps** --- unanswered questions, overdue follow-ups,
    and summaries awaiting approval.
8.  **Daily Briefing** --- concise operational summary of outstanding
    work.

### 4.4 Consultation workspace

Include:

-   Patient reference and consultation date.
-   Structured consultation note fields.
-   Key observations.
-   Proposed next steps and instructions.
-   Action to generate an AI-assisted summary.

The workspace should distinguish clinician-entered information from
AI-generated content.

### 4.5 AI summary drafting and review

Display:

-   Structured consultation summary draft.
-   Plain-language patient-facing explanation draft.
-   Proposed follow-up checklist.
-   Clear AI-generated and unapproved labels.
-   Editing controls.
-   Approve and publish action.

**Approval rule:** AI-generated clinical summaries and instructions must
not be shared with the patient until an authorized doctor has reviewed
and approved them. AI suggestions must never silently become approved
instructions.

### 4.6 Approval and publishing

The doctor must be able to:

-   Review the patient-facing content.
-   Edit the content.
-   Approve it.
-   Publish/share the approved content with the patient.

The interface must clearly distinguish draft, awaiting approval, and
approved/published states.

### 4.7 Communication inbox

Each request should show the information needed to manage it:

-   Patient reference.
-   Question or request.
-   Category.
-   Received date or age of request.
-   Current status.
-   Assigned owner.
-   Response action.

The doctor or authorized staff member should be able to open a request,
review it, respond through CareBridge, and update its workflow status as
appropriate.

### 4.8 Follow-up manager

Include:

-   Follow-up action.
-   Associated patient reference.
-   Assigned owner.
-   Due date.
-   Status, such as pending, in progress, overdue, or resolved.
-   Ability to create, assign, update, and resolve follow-up actions.

Examples include report review and return-visit actions.

### 4.9 Communication-gap view

This is a signature CareBridge capability. Surface operational gaps
requiring human attention:

-   Unanswered patient questions.
-   Overdue follow-up tasks.
-   Consultation summaries awaiting approval.

Each item should make its status and next action clear. This feature
detects workflow gaps; it does not make autonomous clinical judgments.

### 4.10 Daily briefing

Provide a concise summary of the doctor's outstanding operational work,
including relevant pending approvals, open questions, and follow-up
actions.

------------------------------------------------------------------------

## 5. Patient dashboard

### 5.1 Purpose

The patient portal should answer two practical questions:

1.  What has my doctor shared with me?
2.  What do I need to do next?

It should be noticeably simpler and less information-dense than the
doctor workspace.

### 5.2 Patient navigation

Keep the primary navigation to five sections:

1.  **Overview**
2.  **My Consultation**
3.  **Care Instructions**
4.  **Follow-ups**
5.  **Messages**

Consultation history can be accessed within **My Consultation**, rather
than taking up a separate primary navigation item.

### 5.3 Patient overview

The homepage should contain only the most useful information:

-   Latest approved consultation summary and consultation date.
-   A concise follow-up checklist with relevant statuses.
-   Current message/request status.
-   A clear **Ask the Doctor** action.

Avoid:

-   Large welcome paragraphs.
-   Decorative statistics or analytics.
-   Internal workflow terminology.
-   Doctor-only operational tasks.
-   AI drafts that have not been approved.
-   Repeated medical explanations already available in the relevant
    section.
-   Unnecessary cards, banners, or promotional content.

### 5.4 My Consultation

Include:

-   Latest clinician-approved consultation summary.
-   Consultation date.
-   Clear indication that the content was approved by the clinician.
-   Patient-friendly explanation of approved information.
-   Access to relevant previous summaries where consultation history is
    enabled.

### 5.5 Care Instructions

Show only doctor-approved instructions, using clear and understandable
wording.

Include relevant dates and next steps where applicable. Explanatory
content must not be presented as a new diagnosis or independent medical
advice.

### 5.6 Follow-ups

Show patient-facing actions only, for example:

-   Completing a test.
-   Reviewing instructions.
-   Attending a follow-up.

Allow the patient to acknowledge or mark an action as completed where
appropriate. Show relevant due dates and completion status.

Do not expose internal staff tasks, Jira issue details, internal owners,
or operational notes.

### 5.7 Messages

Include:

-   Patient-submitted questions.
-   Request status: received, under review, or answered, as appropriate.
-   Doctor or authorized clinic staff responses.
-   A clear way to submit a new question.

Keep the actual patient-facing conversation in CareBridge.

### 5.8 Patient-facing safety notice

Clearly state that CareBridge messaging is not an emergency service and
may not be monitored continuously. Keep this notice accessible without
turning the dashboard into a wall of warnings.

------------------------------------------------------------------------

## 6. Shared workflow between both dashboards

The UI must support one connected post-consultation workflow:

1.  Doctor records consultation notes and proposed instructions.
2.  CareBridge AI prepares a structured summary and patient-friendly
    draft.
3.  Doctor reviews, edits, and approves the content.
4.  Approved summary and relevant follow-up actions become visible in
    the patient portal.
5.  Patient submits a clarification question.
6.  The request enters the CareBridge communication workflow.
7.  Doctor or authorized clinic staff reviews and responds.
8.  Patient sees the response and an appropriate request status.
9.  CareBridge surfaces unresolved questions, overdue follow-ups, and
    pending approvals for staff review.

Changes must remain synchronized between the doctor workspace and
patient portal, subject to role permissions.

------------------------------------------------------------------------

## 7. Role-based visibility and permissions

  -----------------------------------------------------------------------
  Information             Doctor / authorized     Patient
                          staff                   
  ----------------------- ----------------------- -----------------------
  Consultation notes      Create and edit within  Not directly visible;
                          authorized scope        view approved
                                                  patient-facing summary

  AI-generated draft      Review and approve      Not visible before
                                                  approval

  Approved instructions   Create and approve      View
                          within authorized       
                          workflow                

  Patient questions       View and respond when   Submit and view own
                          authorized              requests

  Internal Jira tasks     View/manage according   Not directly visible
                          to permissions          

  Request status          Manage workflow status  View
                                                  patient-appropriate
                                                  status

  Knowledge articles      Maintain or reference   View selected
                          approved content        patient-appropriate
                                                  content

  Other patients'         Only when authorized    Never visible
  information                                     
  -----------------------------------------------------------------------

Enforce role-based access in the backend, not only by hiding frontend
navigation items.

------------------------------------------------------------------------

## 8. Atlassian integration boundaries

The CareBridge interface should present a coherent healthcare
experience. Patients should not need Atlassian accounts or direct
Jira/Jira Service Management access.

  -----------------------------------------------------------------------
  Atlassian capability                UI/workflow responsibility
  ----------------------------------- -----------------------------------
  Forge                               Application foundation and secure
                                      integrations

  Jira                                Doctor-side follow-up task
                                      tracking; patient-facing status may
                                      be reflected in CareBridge

  Jira Service Management (JSM)       Request intake, routing, ownership,
                                      and response tracking

  Confluence                          Approved clinic knowledge and
                                      educational content

  Rovo                                Request categorization,
                                      authorized-context summaries,
                                      knowledge retrieval, and
                                      operational briefings for human
                                      review
  -----------------------------------------------------------------------

Atlassian products coordinate work; they must not become the
unrestricted repository for identifiable patient medical records. Keep
sensitive clinical content in the dedicated secure CareBridge backend
and send only the minimum authorized workflow context to Atlassian
services.

------------------------------------------------------------------------

## 9. Responsive behaviour

The UI should work on desktop and smaller screens.

-   Doctor workspace: prioritize desktop usability for tables, queues,
    consultation forms, and operational review. On smaller screens,
    preserve access to all workflows without forcing wide content
    off-screen.
-   Patient portal: prioritize a simple, readable layout that adapts
    comfortably to mobile screens.
-   Navigation should remain predictable across screen sizes.
-   Forms, buttons, statuses, and text must remain readable and usable
    without horizontal scrolling wherever practical.

------------------------------------------------------------------------

## 10. UI states and feedback

Provide clear, text-labelled states for:

-   Loading.
-   Empty lists and no pending items.
-   Successful save.
-   Submission received.
-   Awaiting approval.
-   Approved/published.
-   Under review.
-   Answered/resolved.
-   Overdue.
-   Validation error.
-   Permission denied.
-   Connection or service failure.

Use the agreed neutral, yellow, muted green, and muted red palette.
Never introduce blue or purple for default component states.

------------------------------------------------------------------------

## 11. Explicitly out of scope

Do not add the following to this UI unless the project scope is
deliberately revised:

-   New patient registration or doctor application.
-   Cross-clinic patient identity network.
-   Family caregiver or proxy accounts.
-   Full longitudinal electronic medical record.
-   Doctor discovery or healthcare marketplace.
-   Telemedicine video consultations.
-   Autonomous diagnosis, prescription decisions, or clinical triage.
-   Patient access to Jira or internal clinic workflows.

------------------------------------------------------------------------

## 12. Recommended implementation order

1.  Shared design system, layout, and navigation.
2.  Login screen and backend-verified role-based access.
3.  Doctor dashboard overview and patient overview.
4.  Consultation workspace and AI summary draft.
5.  Doctor approval and publishing workflow.
6.  Patient overview, consultation summary, and care instructions.
7.  Patient follow-up checklist.
8.  Patient questions and doctor communication inbox.
9.  Follow-up manager and communication-gap view.
10. Daily briefing, responsive refinements, and integration feedback
    states.

Build and validate one complete doctor-to-patient workflow before
expanding into secondary polish.

------------------------------------------------------------------------

## 13. Final product direction

**Doctor workspace:** functional, information-dense where necessary, and
focused on coordination, approvals, communication, and follow-up.

**Patient portal:** minimal, calm, and focused on approved care
information, next steps, and communication.

**Shared design identity:** monochrome-first, restrained status colours,
no blue or purple, and no icons or emojis unless explicitly approved.

**Core principle:** Reduce interface clutter, not essential care
information.
