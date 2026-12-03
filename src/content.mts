export const brand = {
  name: 'The Evidence',
  slogan: 'Facts first. Evidence always.',
  description: 'An evidence-first newsroom covering local, national and international affairs worldwide.',
};
export const sources = [
  {
    id: 'icj', name: 'International Court of Justice', kind: 'Primary · court record',
    title: '19 July 2024 advisory opinion: ICJ press summary',
    url: 'https://api.icj-cij.org/sites/default/files/case-related/186/186-20240719-pre-01-00-en.pdf', checked: '2026-12-03',
    scope: 'Authoritative for the Court’s opinions and proceedings. Read the opinion and separate writings in context.',
    collection: 'Manual links only', ai: 'Unreviewed', reuse: 'Link only',
    commercial: 'No copy clearance', rating: 'Not rated · no accuracy audit',
  },
  {
    id: 'israel-mfa', name: 'Israel Ministry of Foreign Affairs', kind: 'Primary · government position',
    title: 'Legal Aspects: Legal Status of the Land',
    url: 'https://www.gov.il/en/pages/legal-aspects-legal-status-of-the-land', checked: '2026-12-03',
    scope: 'Primary evidence of the ministry’s stated position. Interested party on the underlying legal question.',
    collection: 'Manual links only', ai: 'Unreviewed', reuse: 'Link only',
    commercial: 'No copy clearance', rating: 'Not rated · no accuracy audit',
  },
] as const;

export const rights = [
  { id: 'record-art', file: 'src/components/RecordArt.astro', name: 'Evidence record illustration',
    creator: 'The Evidence project', basis: 'original', credit: 'Illustration by The Evidence',
    origin: 'Original CSS artwork created for this project', checked: '2026-12-03',
    clearance: 'approved', commercial: true, adaptations: true, restrictions: 'Illustrative use. Project artwork.' },
] as const;

export type Evidence = { source: string; origin: string; role: 'supports' | 'contradicts' | 'context'; locator: string; note: string };
export type Claim = { id: string; text: string; verdict: 'supported' | 'mixed' | 'insufficient'; reasoning: string; evidence: Evidence[] };
export type Version = {
  number: number; date: string; kind: 'initial' | 'amendment' | 'correction' | 'retraction';
  note: string; title: string; summary: string; paragraphs: string[]; claims: Claim[];
  assets: string[];
  discovery?: {tags: string[]; coverage: {publisher: string; date: string; url: string}[]};
  review?: { editor: string; factChecker: string; rightsReviewer: string; terminologyReviewer: string; approved: boolean };
};
export type RecordEntry = { slug: string; kind: 'demo' | 'report'; versions: Version[] };
const initial: Version = {
  number: 1, date: '2026-12-03', kind: 'initial', note: 'Opened the demonstration record.',
  title: 'Anatomy of an evidence record',
  summary: 'A walkthrough of how we document a claim, account for independent sources and make changes visible.',
  paragraphs: [
    'This demonstration uses an abstract editorial exercise. It describes no real-world event and cites no invented documents.',
    'Imagine a claim appears in two places. Before counting corroboration, establish whether the two accounts trace back to independent reporting. Identical wording or a shared citation can point to a single origin.',
  ],
  claims: [{ id: 'independence', text: 'Example question: do two references establish independent corroboration?', verdict: 'insufficient',
    reasoning: 'No source material is entered in this demonstration. The evidence record remains open and carries no finding about an actual event.', evidence: [] }],
  assets: ['record-art'],
};
export const records: RecordEntry[] = [{
  slug: 'anatomy-of-an-evidence-record', kind: 'demo',
  versions: [initial, {
    ...initial, number: 2, kind: 'amendment',
    note: 'Clarified what absence of evidence means in the demonstration.',
    paragraphs: [...initial.paragraphs, 'In this exercise the evidence field is empty. That leaves the question unresolved. A real dossier would identify the source, the relevant passage, how it bears on the claim, and where uncertainty remains.'],
  }],
}];
export const latest = (record: RecordEntry) => record.versions[record.versions.length - 1]!;
export const verdicts = { supported: 'Supported', mixed: 'Mixed evidence', insufficient: 'Insufficient evidence' };
