import { records, rights, sources, type RecordEntry } from './content.mts';

const id = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const date = (value: string) => /^\d{4}-\d\d-\d\d$/.test(value) &&
  new Date(value).toJSON()?.slice(0, 10) === value;
const populated = (value?: string) => Boolean(value?.trim());

export function validatePublication(entries: RecordEntry[] = records) {
  const slugs = new Set<string>();
  const problems: string[] = [];
  for (const registry of [sources, rights]) {
    const ids = new Set();
    for (const item of registry) {
      if (!id.test(item.id) || ids.has(item.id) || !date(item.checked)) problems.push('Invalid registry entry: ' + item.id);
      ids.add(item.id);
    }
  }
  for (const source of sources) {
    if (!URL.canParse(source.url) || new URL(source.url).protocol !== 'https:') {
      problems.push('Source requires an HTTPS reference: ' + source.id);
    }
  }
  for (const record of entries) {
    const reject = (reason: string) => problems.push(record.slug + ': ' + reason);
    if (!id.test(record.slug) || slugs.has(record.slug)) reject('Invalid or duplicate record slug');
    slugs.add(record.slug);
    if (!['demo', 'report'].includes(record.kind) || !record.versions.length) reject('Invalid record or missing history');
    record.versions.forEach((version, index) => {
      const previous = record.versions[index - 1];
      if (version.number !== index + 1 || !date(version.date) || (previous && version.date < previous.date) ||
          (index === 0 ? version.kind !== 'initial' : !['amendment', 'correction', 'retraction'].includes(version.kind)) ||
          ![version.note, version.title, version.summary].every(populated) ||
          (version.kind !== 'retraction' && !version.paragraphs.some(populated))) reject('Invalid version history');
      const claims = new Set();
      for (const claim of version.claims) {
        if (!id.test(claim.id) || claims.has(claim.id) || !populated(claim.text) || !populated(claim.reasoning) ||
            !['supported', 'mixed', 'insufficient'].includes(claim.verdict)) reject('Invalid claim');
        claims.add(claim.id);
        for (const edge of claim.evidence) {
          if (!sources.some(source => source.id === edge.source) || ![edge.locator, edge.note, edge.origin].every(populated) ||
              !['supports', 'contradicts', 'context'].includes(edge.role)) reject('Unregistered or incomplete evidence');
        }
        const supports = claim.evidence.filter(item => item.role === 'supports');
        if (record.kind === 'report' && claim.verdict === 'supported' &&
            (new Set(supports.map(item => item.origin)).size < 2 ||
             new Set(supports.map(item => item.source)).size < 2)) reject('Supported claim requires two distinct sources and origins');
        if (record.kind === 'report' && !claim.evidence.length) reject('Missing claim evidence');
      }
      for (const asset of version.assets) {
        if (!rights.some(item => item.id === asset && item.clearance === 'approved' && item.commercial &&
            date(item.checked) && [item.basis, item.credit, item.origin, item.creator].every(populated))) reject('Uncleared asset ' + asset);
      }
      if (record.kind === 'report') {
        const review = version.review;
        if (!review?.approved || ![review.editor, review.factChecker, review.rightsReviewer, review.terminologyReviewer].every(populated) ||
            review.editor === review.factChecker || (version.kind !== 'retraction' && claims.size === 0)) reject('Missing independent review or claim records');
      }
    });
  }
  return problems;
}

export function checkHistory(previous: RecordEntry[], current: RecordEntry[]) {
  return previous.flatMap(old => {
    const next = current.find(record => record.slug === old.slug);
    const intact = next && next.kind === old.kind && old.versions.every((version, index) =>
      JSON.stringify(version) === JSON.stringify(next.versions[index]));
    return intact ? [] : ['Existing public snapshot changed or was removed: ' + old.slug];
  });
}

export function checkRegistryHistory(
  previous: readonly {id: string}[], current: readonly {id: string}[], label: string,
) {
  return previous.flatMap(item => JSON.stringify(item) === JSON.stringify(current.find(entry => entry.id === item.id))
    ? [] : ['Existing ' + label + ' entry changed or was removed: ' + item.id]);
}
