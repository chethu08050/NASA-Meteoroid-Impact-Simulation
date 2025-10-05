/* predictCollision.js

   Exports two collision-prediction helpers for meteoroid / Earth interactions.
   Designed to be used in the browser alongside THREE.js (uses THREE.Vector3).

   Usage (one of):
     // in a module-aware HTML script
     import { predictCollisionLinear, predictCollisionWithGravity } from './predictCollision.js';

     // or (legacy) include this file via <script type="module"> and call from other module code

   Both functions expect THREE.Vector3 and will use the global `THREE` object.
   If you prefer to pass your own vector implementation, adapt the code accordingly.
*/

export function predictCollisionLinear(p0, v, earthPos, earthRadius, meteoroidRadius = 0, maxTime = 60) {
  // Ensure THREE is available
  if (typeof THREE === 'undefined') throw new Error('predictCollisionLinear requires THREE to be loaded');

  const r0 = new THREE.Vector3().subVectors(p0, earthPos); // relative pos
  const vDotV = v.dot(v);
  const R = earthRadius + meteoroidRadius;

  if (vDotV === 0) {
    const distNow = r0.length();
    const will = distNow <= R;
    return {
      willCollide: will,
      t: will ? 0 : null,
      closestDistance: distNow,
      collisionPoint: will ? new THREE.Vector3().copy(p0) : null
    };
  }

  const t_ca = - r0.dot(v) / vDotV;

  // clamp time horizon
  if (t_ca < 0 || t_ca > maxTime) {
    // If t_ca outside [0, maxTime], check endpoints: t=0 or t=maxTime for possible collision
    const pos0 = new THREE.Vector3().copy(r0);                     // at t=0
    const posMax = new THREE.Vector3().addVectors(r0, v.clone().multiplyScalar(maxTime));
    const d0 = pos0.length();
    const dMax = posMax.length();
    const will = (d0 <= R) || (dMax <= R);
    return {
      willCollide: will,
      t: d0 <= R ? 0 : (dMax <= R ? maxTime : null),
      closestDistance: Math.min(d0, dMax),
      collisionPoint: will ? (d0 <= R ? new THREE.Vector3().copy(p0) : new THREE.Vector3().addVectors(p0, v.clone().multiplyScalar(maxTime))) : null
    };
  }

  const posAtT = new THREE.Vector3().addVectors(r0, v.clone().multiplyScalar(t_ca));
  const dMin = posAtT.length();

  if (dMin <= R) {
    // Compute approximate collision time by solving quadratic |r0 + v t|^2 = R^2
    // Solve (v·v) t^2 + 2 (r0·v) t + (r0·r0 - R^2) = 0
    const a = vDotV;
    const b = 2 * r0.dot(v);
    const c = r0.dot(r0) - R * R;
    const disc = b*b - 4*a*c;
    if (disc < 0) {
      // numerical oddity, but we already know dMin <= R so just return t_ca
      return { willCollide: true, t: t_ca, closestDistance: dMin, collisionPoint: new THREE.Vector3().addVectors(earthPos, posAtT) };
    }
    const sqrtD = Math.sqrt(disc);
    const t1 = (-b - sqrtD) / (2*a);
    const t2 = (-b + sqrtD) / (2*a);
    // we want the smallest positive root
    let tCollision = null;
    if (t1 >= 0 && t1 <= maxTime) tCollision = t1;
    else if (t2 >= 0 && t2 <= maxTime) tCollision = t2;
    else tCollision = (t1 >= 0) ? t1 : (t2 >= 0 ? t2 : t_ca);

    const collisionPointWorld = new THREE.Vector3().addVectors(p0, v.clone().multiplyScalar(tCollision));
    return { willCollide: true, t: tCollision, closestDistance: dMin, collisionPoint: collisionPointWorld };
  }

  // no collision
  return { willCollide: false, t: t_ca, closestDistance: dMin, collisionPoint: null };
}

export function predictCollisionWithGravity(p0, v, earthPos, earthRadius, meteoroidRadius = 0, mu = 398600.4418, dt = 0.01, maxTime = 300, recordTrajectory = false) {
  if (typeof THREE === 'undefined') throw new Error('predictCollisionWithGravity requires THREE to be loaded');

  // Note: default mu is Earth's μ in km^3/s^2 only if your units are km and seconds.
  // Set mu consistent with your simulation units.
  const R = earthRadius + meteoroidRadius;
  const steps = Math.ceil(maxTime / dt);
  let pos = new THREE.Vector3().copy(p0);
  let vel = new THREE.Vector3().copy(v);
  let time = 0;
  const traj = recordTrajectory ? [{ t: 0, pos: pos.clone() }] : null;

  function accel(position) {
    const r = new THREE.Vector3().subVectors(position, earthPos);
    const rLen = r.length();
    if (rLen === 0) return new THREE.Vector3(0,0,0);
    // a = -mu * r / r^3
    return r.multiplyScalar(-mu / Math.pow(rLen, 3));
  }

  for (let i = 0; i < steps; i++) {
    // simple RK4 for position/velocity
    const k1v = accel(pos).clone().multiplyScalar(dt);
    const k1p = vel.clone().multiplyScalar(dt);

    const pos2 = pos.clone().add(k1p.clone().multiplyScalar(0.5));
    const vel2 = vel.clone().add(k1v.clone().multiplyScalar(0.5));
    const k2v = accel(pos2).clone().multiplyScalar(dt);
    const k2p = vel2.clone().multiplyScalar(dt);

    const pos3 = pos.clone().add(k2p.clone().multiplyScalar(0.5));
    const vel3 = vel.clone().add(k2v.clone().multiplyScalar(0.5));
    const k3v = accel(pos3).clone().multiplyScalar(dt);
    const k3p = vel3.clone().multiplyScalar(dt);

    const pos4 = pos.clone().add(k3p);
    const vel4 = vel.clone().add(k3v);
    const k4v = accel(pos4).clone().multiplyScalar(dt);
    const k4p = vel4.clone().multiplyScalar(dt);

    // update
    pos.add( k1p.clone().add(k2p.clone().multiplyScalar(2)).add(k3p.clone().multiplyScalar(2)).add(k4p).multiplyScalar(1/6) );
    vel.add( k1v.clone().add(k2v.clone().multiplyScalar(2)).add(k3v.clone().multiplyScalar(2)).add(k4v).multiplyScalar(1/6) );

    time += dt;

    const rRel = new THREE.Vector3().subVectors(pos, earthPos);
    const dist = rRel.length();

    if (recordTrajectory && (i % Math.ceil(0.1/dt) === 0)) {
      traj.push({ t: time, pos: pos.clone() });
    }

    if (dist <= R) {
      // collision
      return { willCollide: true, t: time, collisionPoint: pos.clone(), trajectory: traj };
    }
  }

  return { willCollide: false, t: null, collisionPoint: null, trajectory: traj };
}
