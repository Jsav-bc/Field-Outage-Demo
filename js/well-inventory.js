export const wellStatusLabels = {
  connected: 'Connected in scenario',
  affected: 'Newly affected in scenario',
  baseline: 'Disconnected at scenario baseline',
  unmodeled: 'Unmodeled'
};

export function linkWellInventory(scenario, inventory) {
  const inventoryById = new Map();
  for (const { properties, geometry } of inventory.features) {
    const id = properties?.api_number;
    const [longitude, latitude] = geometry.coordinates ?? [];
    if (typeof id !== 'string' || !id.trim() || inventoryById.has(id)) {
      throw new Error(`Missing or duplicate well API number: ${id ?? 'blank'}`);
    }
    if (geometry.type !== 'Point' || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      throw new Error(`Invalid coordinates for well ${id}`);
    }
    inventoryById.set(id, { properties, latitude, longitude });
  }

  const wells = [];
  const assignedIds = new Set();
  const groupIds = new Set();
  const nodeIds = new Set(scenario.junctions.map(node => node.node_id));
  for (const group of scenario.well_groups) {
    if (!group.group_id || groupIds.has(group.group_id) || !nodeIds.has(group.connection_node_id) ||
        !Array.isArray(group.well_ids) || !group.well_ids.length || group.well_ids.length !== group.well_count) {
      throw new Error(`Invalid scenario group: ${group.group_id}`);
    }
    groupIds.add(group.group_id);
    for (const id of group.well_ids) {
      const record = inventoryById.get(id);
      if (!record || assignedIds.has(id)) {
        throw new Error(`Scenario well must match one inventory record and one group: ${id}`);
      }
      assignedIds.add(id);
      const { properties, latitude, longitude } = record;
      wells.push({
        well_id: id,
        well_name: properties.name,
        operator: properties.operator,
        latitude,
        longitude,
        group_id: group.group_id,
        is_affected: false
      });
    }
  }

  return { network: { ...scenario, wells }, unmodeled: inventoryById.size - wells.length };
}
