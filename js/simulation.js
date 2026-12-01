export function createSimulation(network) {
  const { junctions, wells, well_groups: groups, segments, compressors, plants } = structuredClone(network);
  const switchable = new Map([...segments, ...compressors].map(asset =>
    [asset.segment_id ?? asset.compressor_id, asset]));
  const compressorById = new Map(compressors.map(asset => [asset.compressor_id, asset]));
  const wellById = new Map(wells.map(well => [well.well_id, well]));
  const initial = new Map([...switchable].map(([id, asset]) => [id, asset.is_active]));

  function reachableNodes() {
    const neighbors = new Map(junctions.map(node => [node.node_id, []]));
    for (const segment of segments) {
      segment.is_available = segment.is_active && segment.dependency_ids.every(
        id => compressorById.get(id)?.is_active === true);
      if (segment.is_available) {
        neighbors.get(segment.from_node_id).push(segment.to_node_id);
        neighbors.get(segment.to_node_id).push(segment.from_node_id);
      }
    }
    const queue = plants.filter(plant => plant.is_active).map(plant => plant.node_id);
    const visited = new Set(queue);
    for (let index = 0; index < queue.length; index++) {
      for (const neighbor of neighbors.get(queue[index])) {
        if (visited.has(neighbor)) continue;
        visited.add(neighbor);
        queue.push(neighbor);
      }
    }
    return visited;
  }

  const baseline = reachableNodes();

  function evaluate() {
    const reachable = reachableNodes();
    const counts = { modeled: wells.length, connected: 0, affected: 0, baseline: 0 };
    for (const group of groups) {
      const node = group.connection_node_id;
      group.status = reachable.has(node) ? 'connected' : baseline.has(node) ? 'affected' : 'baseline';
      counts[group.status] += group.well_ids.length;
      for (const id of group.well_ids) {
        const well = wellById.get(id);
        well.status = group.status;
        well.is_affected = group.status === 'affected';
      }
    }
    return counts;
  }

  return {
    junctions, wells, groups, segments, compressors, plants, evaluate,
    toggle(id) {
      const asset = switchable.get(id);
      if (asset) asset.is_active = !asset.is_active;
    },
    reset() {
      for (const [id, active] of initial) switchable.get(id).is_active = active;
    }
  };
}
