import type { ReactNode } from 'react';
// Marks AI-generated content so it is never mistaken for clinician-approved text.
export default function AiDraft({ approved, children }: { approved: boolean; children: ReactNode }) {
  return (
    <div className={approved ? 'ai-draft approved' : 'ai-draft'}>
      <p className="ai-tag">{approved ? 'AI-assisted, approved by clinician' : 'AI-generated draft. Not approved. Not visible to the patient.'}</p>
      {children}
    </div>
  );
}
