export const wellStatusLabels = {
  connected: 'Connected in scenario',
  affected: 'Newly affected in scenario',
  baseline: 'Disconnected at scenario baseline',
  unmodeled: 'Unmodeled'
};

export function linkWellInventory(inventory, ties, reference) {
  const memberships = new Map(reference.features.map(({ properties }) =>
    [properties.group_id, properties.api_numbers.split('; ')]));
  const assignments = new Map();
  for (const tie of ties) {
    const source = memberships.get(tie.id);
    const ids = new Set(tie.well_ids);
    if (!source || source.length !== ids.size || ids.size !== tie.well_ids.length ||
        source.some(id => !ids.has(id))) {
      throw new Error(`Tie-in membership does not match the supplied group: ${tie.id}`);
    }
    for (const id of ids) {
      if (assignments.has(id)) throw new Error(`Well belongs to multiple scenario ties: ${id}`);
      assignments.set(id, tie);
    }
  }
  const seen = new Set();
  const wells = inventory.features.map(feature => {
    const { properties, geometry } = feature;
    const id = properties?.api_number;
    if (typeof id !== 'string' || !id.trim() || seen.has(id) ||
        geometry.type !== 'Point' || geometry.coordinates.length !== 2 ||
        !geometry.coordinates.every(Number.isFinite)) {
      throw new Error(`Invalid or duplicate well record: ${id}`);
    }
    seen.add(id);
    return [feature, assignments.get(id)];
  });
  for (const id of assignments.keys()) {
    if (!seen.has(id)) throw new Error(`Scenario well missing from inventory: ${id}`);
  }
  return wells;
}
