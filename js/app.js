import { ScenarioNetwork, Well } from './simulation.js';
import { createMap, referenceLayers } from './map.js';
import { wellStatusLabels } from './well-inventory.js';

const byId = id => document.getElementById(id);

async function fetchData(file) {
  const response = await fetch(new URL(`../data/${file}`, import.meta.url));
  if (!response.ok) throw new Error(response.status === 404 ? 'File unavailable' : `HTTP ${response.status}`);
  return response.json();
}

function text(tag, content) {
  const element = document.createElement(tag);
  element.textContent = content;
  return element;
}

function button(label, click, className = 'secondary') {
  const element = text('button', label);
  element.type = 'button';
  element.className = className;
  element.addEventListener('click', click);
  return element;
}

const referenceRequests = new Map(referenceLayers.map(spec => [
  spec.file,
  fetchData(`${spec.file}.geojson`).then(data => {
    if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
      throw new Error('Invalid GeoJSON');
    }
    return { data };
  }).catch(error => ({ error }))
]));

async function start() {
  if (!window.L) throw new Error('Leaflet could not load. Check your connection and reload.');
  const [scenario, inventory, ties] = await Promise.all([
    fetchData('demo_network.json'), fetchData('wells.geojson'), referenceRequests.get('illustrative_tie_ins')
  ]);
  if (ties.error) throw ties.error;
  const network = new ScenarioNetwork(scenario, inventory, ties.data);
  const assetPicker = byId('asset');
  const toggle = byId('toggle');
  const detail = byId('selected');
  const compressorItems = new Map();
  let selected = null;
  let referenceSelection = null;
  const map = createMap(network, {
    onAsset: toggleAsset, onWell: select,
    onReference(properties, spec) {
      selected = null;
      referenceSelection = { properties, spec };
      render();
    }
  });

  function select(asset) {
    selected = asset;
    referenceSelection = null;
    render();
  }

  function toggleAsset(asset) {
    network.toggle(asset.id);
    select(asset);
  }

  function renderReference({ properties, spec }) {
    const fields = Object.entries(properties).filter(([key]) => key !== 'name' && !key.startsWith('_'));
    detail.replaceChildren(text('h3', properties.name ?? spec.label), text('p', 'Historical reference'),
      ...fields.map(([key, value]) => text('p', `${key.replaceAll('_', ' ')}: ${typeof value === 'object' ? JSON.stringify(value) : value}`)));
    if (!properties.source) detail.append(text('p', spec.source));
  }

  function renderWell(well) {
    detail.replaceChildren(
      text('h3', well.name), text('p', `API number ${well.id}`),
      text('p', well.operator), text('p', wellStatusLabels[well.status])
    );
    if (well.tie) detail.append(button(`Inspect ${well.tie.name}`, () => select(well.tie)));
  }

  function renderRelationships(label, assets) {
    if (!assets.length) return;
    const list = document.createElement('ul');
    list.className = 'relationship-list';
    for (const asset of assets) {
      const item = document.createElement('li');
      item.append(button(asset.name, () => select(asset), 'text-button'));
      list.append(item);
    }
    detail.append(text('h4', label), list);
  }

  function renderAsset(asset, { upstream, downstream }) {
    const descriptions = {
      segment: asset.kind === 'trace' ? 'Scenario route on a historical trace' : 'Assumed scenario connection',
      'tie-in': `Illustrative tie-in serving ${asset.well_ids?.length ?? 0} wells`,
      compressor: 'Modeled compressor',
      plant: 'Modeled processing destination'
    };
    detail.replaceChildren(text('h3', asset.name), text('p', descriptions[asset.type]),
      text('p', asset.type === 'compressor' || asset.type === 'plant' ?
        (asset.active ? 'Online' : 'Offline') : (asset.active ? 'Open' : 'Closed')));
    if (asset.type === 'compressor') {
      detail.append(text('p', 'Flow enters at suction and leaves at discharge.'));
    }
    if (asset.source) detail.append(text('p', `Source: ${asset.source}`));
    if (asset.type === 'tie-in') {
      renderRelationships('Wells served', asset.well_ids.map(id => network.wells.get(id)));
    }
    renderRelationships(asset.type === 'compressor' ? 'Suction inlet' : 'Upstream', upstream);
    renderRelationships(asset.type === 'compressor' ? 'Discharge outlet' : 'Downstream', downstream);
  }

  function render() {
    for (const [key, count] of Object.entries(network.evaluate())) byId(key).textContent = count.toLocaleString();
    const asset = network.assets.get(selected?.id);
    const links = asset ? network.relatedAssets(asset) : { upstream: [], downstream: [] };
    const related = selected instanceof Well && selected.tie ? [selected.tie] : [...links.upstream, ...links.downstream];
    map.update(selected, related);
    assetPicker.value = asset?.id ?? '';
    toggle.disabled = !asset;
    toggle.textContent = !asset ? 'Change operating state' :
      asset.type === 'compressor' || asset.type === 'plant' ?
        (asset.active ? 'Take offline' : 'Bring online') : (asset.active ? 'Close connection' : 'Open connection');
    for (const [compressor, { name, switchButton }] of compressorItems) {
      name.setAttribute('aria-pressed', compressor === asset);
      switchButton.textContent = compressor.active ? 'Online' : 'Offline';
      switchButton.setAttribute('aria-pressed', compressor.active);
      switchButton.setAttribute('aria-label', `${compressor.name} is ${compressor.active ? 'online. Take offline' : 'offline. Bring online'}`);
    }
    if (asset) renderAsset(asset, links);
    else if (selected instanceof Well) renderWell(selected);
    else if (referenceSelection) renderReference(referenceSelection);
    else detail.replaceChildren(text('p', 'Select a well or scenario asset on the map, or choose an asset below.'));
  }

  for (const [label, assets] of [
    ['Pipeline segments', network.segments], ['Well tie-ins', network.tieIns],
    ['Compressors', network.compressors], ['Processing facilities', network.plants]
  ]) {
    const group = document.createElement('optgroup');
    group.label = label;
    for (const asset of assets) group.append(new Option(asset.name, asset.id));
    assetPicker.append(group);
  }
  for (const compressor of network.compressors) {
    const item = document.createElement('li');
    const name = button(compressor.name, () => select(compressor), 'text-button');
    const switchButton = button('', () => toggleAsset(compressor), 'state-switch');
    item.append(name, switchButton);
    byId('compressors').append(item);
    compressorItems.set(compressor, { name, switchButton });
  }
  assetPicker.addEventListener('change', () => select(network.assets.get(assetPicker.value)));
  toggle.addEventListener('click', () => toggleAsset(selected));
  byId('reset').addEventListener('click', () => {
    network.reset();
    render();
  });

  function addLayerControl(key, label, checked, parent) {
    const row = document.createElement('label');
    row.className = 'layer';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = checked;
    checkbox.addEventListener('change', () => {
      map.setVisible(key, checkbox.checked);
      render();
    });
    row.append(checkbox, document.createTextNode(label));
    byId(parent).append(row);
  }

  for (const [key, label] of [
    ['routes', 'Scenario segments'], ['assumed', 'Assumed connections'],
    ['ties', 'Modeled well tie-ins'], ['facilities', 'Modeled facilities'], ['wellPoints', 'Chord wells']
  ]) addLayerControl(key, label, true, 'scenario-layers');

  render();
  for (const spec of referenceLayers) {
    const result = await referenceRequests.get(spec.file);
    if (result.error) {
      const notice = text('p', `${spec.label} · ${result.error.message}`);
      notice.className = 'attribute';
      byId('reference-layers').append(notice);
      continue;
    }
    map.addReference(result.data, spec);
    addLayerControl(spec.file, `${spec.label} · ${result.data.features.length}`, false, 'reference-layers');
  }
}

start().catch(error => {
  const notice = byId('error');
  notice.textContent = `Unable to start the simulator. ${error.message}`;
  notice.hidden = false;
});
