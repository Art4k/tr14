// Pure simulation, physics, world geometry and wire snapshot layer.
// Zero runtime or type dependencies on shared/gameplay/.
export * from '../fleet.ts'
export * from '../busPhysicsConfig.ts'
export * from '../vehicle.ts'
export * from '../busDynamics.ts'
export * from '../suspension.ts'
export * from '../tyre.ts'
export * from '../airBrakes.ts'
export * from '../snowpack.ts'
export * from '../winterRoad.ts'
export * from '../catenary.ts'
export * from '../guidance.ts'
export * from '../worldAdapter.ts'
export * from '../snapshot.ts'
export * from '../baltBin.ts'
export {
  end,
  doors,
  sites,
  sideStreetKeepouts,
  clamp,
  line,
  heading,
  wireY,
  dist,
  world,
  local,
  site,
  hut,
  profile,
  elevation,
  grade,
  track as classicTrack,
  type Point,
  type Pose,
} from '../route.ts'
export {
  curb,
  river,
  crossing,
  district as classicDistrictStyle,
  obstacles,
  near,
  blocked,
  slide,
  touches,
  aboard,
  type Box,
} from '../obstacles.ts'
export {
  reliefStops,
  cellSize,
  cellKey,
  wardKey,
  district,
  dem,
  cells,
  path,
  arterial,
  ground,
  limits,
  inside,
  along,
  gap,
  legPoint,
  roadsAt,
  closest,
  blockedAt,
  roadOpen,
  useDistrict,
  bridgeRise,
  nextRise,
  clearedAt,
  type Footprint,
  type Way,
  type Mark,
  type Zone,
  type Parked,
  type Survey,
  type Terrain,
  type Leg,
  type Cell,
} from '../baltGeo.ts'
export {
  stopLabel,
  track as baltTrack,
  chainage,
  forkDistance,
  haltsAt,
  terminus,
} from '../baltRoute.ts'
