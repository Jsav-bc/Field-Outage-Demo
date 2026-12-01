import { linkWellInventory } from './well-inventory.js';

class Asset {
  constructor(record, type) {
    Object.assign(this, record);
    this.type = type;
    this.active = record.active ?? true;
    this.initiallyActive = this.active;
  }

  reset() {
    this.active = this.initiallyActive;
  }
}

export class PipelineSegment extends Asset {
  constructor(record) {
    super(record, 'segment');
  }
}

export class WellTieIn extends Asset {
  constructor(record) {
    super(record, 'tie-in');
  }
}

export class Compressor extends Asset {
  constructor(record) {
    super(record, 'compressor');
    this.from_id = record.inlet_id;
    this.to_id = record.outlet_id;
  }
}

export class ProcessingFacility extends Asset {
  constructor(record) {
    super(record, 'plant');
  }
}

export class Well {
  constructor(feature, tie) {
    this.id = feature.properties.api_number;
    this.name = feature.properties.name;
    this.operator = feature.properties.operator;
    this.coordinates = feature.geometry.coordinates;
    this.tie = tie;
    this.status = 'unmodeled';
  }
}

export class ScenarioNetwork {
  constructor(scenario, inventory, tieReferences) {
    this.nodes = new Map();
    for (const node of scenario.nodes) {
      if (!node.id || this.nodes.has(node.id) || !validPoint(node.coordinates)) {
        throw new Error(`Invalid or duplicate node: ${node.id}`);
      }
      this.nodes.set(node.id, node);
    }
    this.segments = scenario.segments.map(record => new PipelineSegment(record));
    this.tieIns = scenario.tie_ins.map(record => new WellTieIn(record));
    this.compressors = scenario.compressors.map(record => new Compressor(record));
    this.plants = scenario.plants.map(record => new ProcessingFacility(record));
    this.edges = [...this.segments, ...this.tieIns, ...this.compressors];
    this.assets = new Map();
    this.incoming = new Map([...this.nodes.keys()].map(id => [id, []]));
    this.outgoing = new Map([...this.nodes.keys()].map(id => [id, []]));
    for (const asset of [...this.edges, ...this.plants]) {
      if (!asset.id || this.assets.has(asset.id) || typeof asset.active !== 'boolean') {
        throw new Error(`Invalid or duplicate asset: ${asset.id}`);
      }
      this.assets.set(asset.id, asset);
      const [from, to] = this.endpoints(asset);
      if (!this.nodes.has(from) || !this.nodes.has(to)) {
        throw new Error(`Missing endpoint for ${asset.id}`);
      }
      if (asset.type === 'plant') continue;
      if (from === to) throw new Error(`Same endpoints for ${asset.id}`);
      if (asset.type !== 'compressor') {
        if (!Array.isArray(asset.coordinates) || asset.coordinates.length < 2 ||
            !asset.coordinates.every(validPoint) ||
            !samePoint(asset.coordinates[0], this.nodes.get(from).coordinates) ||
            !samePoint(asset.coordinates.at(-1), this.nodes.get(to).coordinates)) {
          throw new Error(`Geometry does not meet declared endpoints for ${asset.id}`);
        }
      }
      this.incoming.get(to).push(asset);
      this.outgoing.get(from).push(asset);
    }
    for (const plant of this.plants) {
      if (this.outgoing.get(plant.node_id).length || !this.incoming.get(plant.node_id).length) {
        throw new Error(`Plant must be a terminal destination: ${plant.id}`);
      }
    }
    for (const compressor of this.compressors) {
      if (!this.incoming.get(compressor.inlet_id).length || !this.outgoing.get(compressor.outlet_id).length ||
          this.outgoing.get(compressor.inlet_id).some(edge => edge !== compressor) ||
          this.incoming.get(compressor.outlet_id).some(edge => edge !== compressor)) {
        throw new Error(`Invalid suction or discharge connection for ${compressor.id}`);
      }
    }

    this.wells = new Map(linkWellInventory(inventory, this.tieIns, tieReferences)
      .map(([feature, tie]) => [feature.properties.api_number, new Well(feature, tie)]));
    for (const tie of this.tieIns) {
      if (!this.outgoing.get(tie.to_id).some(asset => asset.type === 'segment') &&
          !this.incoming.get(tie.to_id).some(asset => asset.type === 'segment')) {
        throw new Error(`Tie-in does not attach to a segment: ${tie.id}`);
      }
      if (this.incoming.get(tie.from_id).length || this.outgoing.get(tie.from_id).length !== 1) {
        throw new Error(`Tie-in must start at its own well-group node: ${tie.id}`);
      }
    }
    this.baseline = this.reachableNodes();
  }

  endpoints(asset) {
    return asset.type === 'plant' ? [asset.node_id, asset.node_id] : [asset.from_id, asset.to_id];
  }

  relatedAssets(asset) {
    const [from, to] = this.endpoints(asset);
    const upstream = this.incoming.get(from);
    const downstream = [
      ...this.outgoing.get(to),
      ...this.plants.filter(plant => plant.node_id === to)
    ];
    return {
      upstream: upstream.filter(item => item !== asset),
      downstream: downstream.filter(item => item !== asset)
    };
  }

  reachableNodes() {
    const queue = this.plants.filter(plant => plant.active).map(plant => plant.node_id);
    const visited = new Set(queue);
    for (let index = 0; index < queue.length; index++) {
      for (const edge of this.incoming.get(queue[index])) {
        if (edge.active && !visited.has(edge.from_id)) {
          visited.add(edge.from_id);
          queue.push(edge.from_id);
        }
      }
    }
    return visited;
  }

  evaluate() {
    const reachable = this.reachableNodes();
    const counts = { modeled: 0, connected: 0, affected: 0, baseline: 0, unmodeled: 0 };
    for (const well of this.wells.values()) {
      const node = well.tie?.from_id;
      well.status = !node ? 'unmodeled' : reachable.has(node) ? 'connected' :
        this.baseline.has(node) ? 'affected' : 'baseline';
      if (node) counts.modeled++;
      counts[well.status]++;
    }
    return counts;
  }

  toggle(id) {
    const asset = this.assets.get(id);
    if (asset) asset.active = !asset.active;
  }

  reset() {
    for (const asset of this.assets.values()) asset.reset();
  }
}

function validPoint(point) {
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) &&
    Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90;
}

function samePoint(left, right) {
  return left.every((value, index) => Math.abs(value - right[index]) <= 1e-8);
}
