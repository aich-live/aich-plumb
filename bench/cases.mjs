// Inputs for the shared performance check of aich-live/.github. The size is the number of dwellings.
const outlets = ['shower', 'basin', 'tank', 'bath', 'basin', 'sink', 'washer', 'dishwasher']
const appliances = ['shower', 'basin', 'wc6', 'bath', 'basin', 'sink', 'washer6kg', 'dishwasher']

/** One pipe of a cold supply. */
function pipe(id, diameterMm, fixtures, children, riseM = 0, elevationM = 0) {
  return { id, lengthM: 3, diameterMm, riseM, elevationM, minorK: 2, maxSpeedMs: 2, maxLossM: 10,
    resistance: { method: 'darcy', roughnessMm: 0.0015, viscosityM2s: 1e-6 }, fixtures, children }
}

/** The run goes on from tee to tee, and the last one has the last outlet alone. */
function dwelling(at, elevationM) {
  return outlets.reduceRight((rest, outlet, i) => {
    const tap = pipe(`${at}/${i} branch`, 13, [{ outlet, minimumKPa: 50 }], [], 0, elevationM)
    return pipe(`${at}/${i} run`, 20, [], rest ? [tap, rest] : [tap], 0, elevationM)
  }, undefined)
}

/** A riser with one dwelling on each floor. */
function supply(size) {
  let above = []
  for (let floor = size - 1; floor >= 0; floor--) {
    above = [pipe(`riser ${floor}`, 39, [], [dwelling(floor, 3 * floor + 3), ...above], 3, 3 * floor + 3)]
  }
  return above[0]
}

function drains(size) {
  const children = Array.from({ length: size }, (_, at) => appliances.map((fixture, i) => {
    const dn = fixture === 'wc6' ? 100 : 50
    return { id: `${at}/${i}`, kind: 'branch', fixtures: [fixture], children: [], dn, diameterMm: dn - 4,
      maxSpeedMs: 3, lengthM: 3, gradientPct: 2, bends90: 1, directionChangeDeg: 90, dropM: 0, ventDn: 0 }
  })).flat()
  return { id: 'stack', kind: 'stack', fixtures: [], children, dn: 150, diameterMm: 146, maxSpeedMs: 3, swept: true,
    secondaryDn: 0, stackVentDn: 150 }
}

const stated = { roughnessMm: 1, viscosityM2s: 1.307e-6, filling: 0.5, continuousLs: 0, pumpedLs: 0, minSpeedMs: 0.5,
  minSpeedAt: 'flow', maxSpeedMs: 2.5, minGradientPct: 0.5 }

/** One stack for each dwelling enters a drain that runs on from stack to stack. */
function main(size) {
  let upstream = []
  for (let at = 0; at < size; at++) {
    const stack = { id: `stack ${at}`, kind: 'stack', fixtures: appliances, children: [], dn: 100, diameterMm: 101,
      maxSpeedMs: 3, swept: true, secondaryDn: 0, stackVentDn: 100 }
    upstream = [{ ...stated, id: `drain ${at}`, kind: 'building drain', dn: 150, diameterMm: 148, gradientPct: 1,
      fixtures: [], children: [stack, ...upstream] }]
  }
  return upstream[0]
}

export default [
  {
    // The whole network is solved again after every moved fixture or changed bore.
    name: 'check a cold supply',
    size: 4,
    prepare: ({ checkSupply }, size) => ({ checkSupply, network: supply(size),
      source: { model: 'en', side: 'cold', densityKgM3: 998, pressureKPa: 500 } }),
    run: ({ checkSupply, network, source }) => checkSupply(network, source)
  },
  {
    // The drains of the same dwellings are checked beside the supply.
    name: 'check a drainage stack',
    size: 4,
    prepare: ({ checkDrain, frequency }, size) => ({ checkDrain, k: frequency.intermittent, stack: drains(size) }),
    run: ({ checkDrain, k, stack }) => checkDrain(stack, 'I', k)
  },
  {
    // Release 0.2.1 has no such check, so there is no time to compare with until the next release.
    name: 'check a building drain',
    size: 16,
    limits: { release: Infinity },
    prepare: ({ checkBuildingDrain, frequency }, size) => ({ checkBuildingDrain, k: frequency.intermittent,
      drain: main(size) }),
    run: ({ checkBuildingDrain, k, drain }) => checkBuildingDrain?.(drain, 'I', k)
  }
]
