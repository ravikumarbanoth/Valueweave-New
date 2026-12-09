// Researched knowledge for one business idea, computed on the server.
//
// The same steps BusinessKnowledgeSection used to run in the browser against
// Supabase, moved here unchanged so they run at build time against the static
// knowledge files:
//   sector term  -> industry (vocabulary crosswalk)
//   industry     -> up to 6 MSME / BusinessOpportunity members (PART_OF, in, limit 40)
//   each member  -> its schemes (SUPPORTED_BY_SCHEME, out, limit 8), de-duplicated, first 6
//   skill and district terms -> crosswalk hits, for the "covered / not yet" chips

import { getNeighbours, resolveTerms } from "@/lib/knowledge";

export async function computeBusinessKnowledge({ sectorLabel, skills = [], districts = [] }) {
  try {
    const [sectorHit, skillHits, districtHits] = await Promise.all([
      resolveTerms("sector", sectorLabel ? [sectorLabel] : []),
      resolveTerms("skill", skills),
      resolveTerms("district", districts),
    ]);

    const industry = sectorHit.resolved[0] || null;

    const members = industry
      ? await getNeighbours(industry.global_entity_id, { relationshipType: "PART_OF", direction: "in", limit: 40 })
      : [];
    const businesses = members
      .filter(({ entity }) => ["MSME", "BusinessOpportunity"].includes(entity.entity_type))
      .slice(0, 6);

    const schemeLists = await Promise.all(
      businesses.map(({ entity }) =>
        getNeighbours(entity.global_entity_id, { relationshipType: "SUPPORTED_BY_SCHEME", direction: "out", limit: 8 })
      )
    );
    const seen = new Set();
    const schemes = [];
    schemeLists.flat().forEach(({ entity, edge }) => {
      if (seen.has(entity.global_entity_id)) return;
      seen.add(entity.global_entity_id);
      schemes.push({ entity, edge });
    });

    return { industry, businesses, schemes: schemes.slice(0, 6), skillHits, districtHits };
  } catch {
    return { failed: true };
  }
}
