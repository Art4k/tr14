import { fleet, type Model } from './fleet.ts'

export type VehicleUpgrades = {
  heat: number
  battery: number
  poles: number
  tyres: number
  body: number
  motor: number
}
export const defaultVehicleUpgrades = (): VehicleUpgrades => ({
  heat: 0,
  battery: 0,
  poles: 0,
  tyres: 0,
  body: 0,
  motor: 0,
})

// Differences from the empty bus, expressed about its original centre of
// mass. A snapshot only needs these moments to replay the suspension.
export const emptyPayload = () => ({ kg: 0, x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0 })
export type Payload = ReturnType<typeof emptyPayload>

type Chassis = {
  mass: number
  wheelbase: number
  frontZ: number
  rearFraction: number
  comHeight: number
  yawInertia: number
  rollInertia: number
  pitchInertia: number
  driveForce: number
  drivePower: number
}

// SI units throughout (including angles in radians). Wheelbase and local
// axle positions match the GLBs. Mass, moments and tyre data are game tuning.
export const BUS_PHYSICS_CONFIG = {
  step: 1 / 60,
  maxCatchUp: 0.25,
  gravity: 9.81,
  // Representative winter clothing and hand luggage included. Heights are
  // metres above the road, in the same frame as the empty chassis.
  occupants: { kg: 78, seated: 1.41, standing: 1.76, rescueZ: 5.024, rescueX: 0.46 },
  windscreen: {
    period: 1.25, // seconds per round trip
    iceSlowdown: 0.29,
    glassTime: 4.5,
    deposition: 0.012,
    gust: 0.05,
    speedGain: 0.032,
    drain: 0.11,
    airDry: 0.009,
    freeze: 0.004,
    gustFreeze: 0.01,
    melt: 0.096,
    clearing: 0.36,
  },
  chassis: {
    skoda: {
      mass: 11600,
      wheelbase: fleet.skoda.wheelbase,
      frontZ: -3,
      rearFraction: 0.56,
      comHeight: 1.32,
      yawInertia: 120000,
      rollInertia: 21000,
      pitchInertia: 127000,
      driveForce: 22500,
      drivePower: 146000,
    },
    ikarus: {
      mass: 10900,
      wheelbase: fleet.ikarus.wheelbase,
      frontZ: -3.03,
      rearFraction: 0.57,
      comHeight: 1.27,
      yawInertia: 112000,
      rollInertia: 19300,
      pitchInertia: 118000,
      driveForce: 17700,
      drivePower: 139000,
    },
  } satisfies Record<Model, Chassis>,
  wheel: { radius: 0.52, halfTrack: 1.05, inertia: [23, 41], maxOmega: 62 },
  suspension: {
    spring: [222000, 285000],
    damping: [24000, 30000],
    reboundDamping: 1.18,
    antiRoll: [82000, 74000],
    bump: 0.123,
    droop: 0.135,
    bumpRate: 900000,
    maxLoad: 106000,
    maxGroundSpeed: 3,
    maxSlope: 0.32,
    maxRate: 1.3,
    maxHeaveRate: 4,
    rayOrigin: 0.55,
    resetHeight: 0.8,
  },
  surfaces: {
    cleared: { mu: 0.76, resistance: 0.009 },
    snow: { mu: 0.4, resistance: 0.028 },
    slush: { mu: 0.51, resistance: 0.019 },
    ice: { mu: 0.14, resistance: 0.006 },
  },
  snow: {
    cell: 0.125,
    maxCells: 32768,
    // Undisturbed deformable cover in metres. The shoulder sits on a
    // deeper, wetter bed than the ruts cut by earlier traffic.
    depth: { cleared: 0.012, snow: 0.092, slush: 0.052, ice: 0 },
    shoulderDepth: 0.245,
    shoulderWidth: 0.95,
    frontWidth: 0.188, // contact ellipse half-width
    rearWidth: 0.255, // equivalent dual tyre
    patchLength: 0.235,
    strength: 175000, // Pa
    settleRate: 37,
    pack: 0.79,
    dig: 0.47,
    maxSink: 0.91,
    churnSpeed: 3.2,
    churnRate: 4.8,
    bankGap: 0.115,
    bankLimit: 0.104,
    minDisplacement: 0.0015,
    displaced: 0.29,
    firmGain: 0.105,
    slurryLoss: 0.48,
    looseLoss: 0.27,
    plough: 0.122,
    viscosity: 0.083,
    viscousSpeed: 5.2,
    lateralDrag: 0.15,
    creep: 0.42,
  },
  road: {
    laneWidth: 3.5,
    trackOffset: 0.99,
    clearWidth: 0.38,
    slushWidth: 0.69,
    iceStart: 1090,
    iceEnd: 1190,
    secondIceStart: 1740,
    secondIceEnd: 1810,
    patchScale: 0.11,
    patchWidth: 0.46,
    patchPeriod: 117,
    patchLength: 13,
    sidePatchOffset: 1.16,
    deepSnowDrag: 0.029,
    gustLoss: 0.13,
    tyreGain: 0.06,
    crown: 0.016,
    pavement: 0.015,
    bridgeTolerance: 0.45,
    roadBlend: 13,
  },
  tyre: {
    peakRatio: 0.125,
    peakAngle: 0.137,
    slideLoss: 0.32,
    falloff: 3.6,
    lateralGrip: 0.97,
    velocityFloor: 1.75,
    lateralFloor: 2.45,
    lockStart: 0.45,
    lockEnd: 0.95,
    solveIterations: 16,
  },
  // Gameplay approximation in bar and bar/s for both vehicles.
  air: {
    cutIn: 6.9,
    cutOut: 8.3,
    charge: 0.19,
    fullLine: 6,
    fill: 39,
    release: 51,
    volumeRatio: 0.051,
    doorStroke: 0.11,
    warning: 5.5,
    springAt: 4.1,
    springRange: 1.4,
  },
  drivetrain: {
    forwardLimit: 13.9,
    reverseLimit: 2.8,
    reverseEngage: 0.15,
    motorUpgrade: 0.12,
    shiftRpm: 1990,
    peakRpm: 1300,
    rpmRange: 800,
    torqueDrop: 0.19,
    shiftFactor: 0.68,
    aero: 4.3,
    coastRegen: 0.37,
    dieselCoast: 0.17,
    retarder: 2.65,
    regenFadeSpeed: 1.5,
    service: 3.4,
    emergency: 7.65,
    frontBias: 0.56,
    brakeRise: 9,
    brakeRelease: 16,
    holdSpeed: 0.115,
    stopYaw: 0.055,
    spinLimit: 2.25,
    lateralLimit: 22,
  },
  aids: {
    abs: true,
    tcs: true,
    absMinSpeed: 1.4,
    absRelease: 0.135,
    absReapply: 0.072,
    absDumpRate: 13,
    absFillRate: 3.8,
    spinStart: 0.14,
    spinEnd: 0.07,
    cutRate: 12,
    restoreRate: 2.8,
  },
  steering: {
    innerLock: Math.PI / 4,
    speedScale: 6.8,
    fastLock: 0.095,
    response: 4.4,
    rate: 0.82,
    returnRate: 1.08,
    counterGain: 0.24,
    counterLimit: 0.084,
    slipSpeed: 3,
    deadzone: 0.02,
    guideDistance: 3.25,
    guideAngle: 0.8,
    minGuideLock: 0.32,
    offTracking: 2,
    preview: 2.7,
    lookTime: 0.38,
    lateralGain: 0.125,
    headingGain: 1.53,
    bendDistances: [0, 7, 15, 25, 36],
    cornerAccel: 1.55,
    approachDecel: 1.95,
    minBendSpeed: 3.2,
    speedGain: 1.35,
    comfortAccel: [1.01, 1.17],
    launchTime: 2.25,
    assistPower: [10.6, 12],
    gradeCompensation: 0.96,
  },
  catenary: {
    pivotX: 0.344,
    pivotY: 3.42,
    pivotZ: 0.12,
    poleLength: 6.51,
    segment: 4,
    wireX: 0.31,
    iterations: 16,
    enabled: true,
    reach: 4.15,
    extraReach: 0.12,
    tripAngle: 1.08,
    gateSpeed: 11.1,
    gateUpgrade: 0.9,
    gates: [640, 1280],
    tripSeconds: 3,
    gateDamage: 13,
  },
  collision: {
    safeSpeed: 0.8,
    impact: 1.6,
    reinforcement: 0.2,
    classicEdge: 4.47,
    begin: 8,
    end: 2244,
    gateOffset: 3,
    width: 2.5,
    deckMargin: 1.22,
  },
} as const

export type RoadSurface = keyof typeof BUS_PHYSICS_CONFIG.surfaces
