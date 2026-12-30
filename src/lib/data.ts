/** Small lookups used by several pages. Both views are safe: they only return people/clients the viewer may see. */
export async function lookups(sb: any) {
  const [{ data: people }, { data: briefs }] = await Promise.all([
    sb.from('people').select('id,full_name,role,client_id'),
    sb.from('client_briefs').select('id,name'),
  ]);
  const person = new Map<string, any>((people ?? []).map((p: any) => [p.id, p]));
  const clientName = new Map<string, string>((briefs ?? []).map((c: any) => [c.id, c.name]));
  return { people: people ?? [], person, clientName };
}
export const who = (person: Map<string, any>, id?: string | null) => (id ? person.get(id)?.full_name || 'Teammate' : 'Unassigned');
