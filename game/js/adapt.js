// Holds 60 frames a second by trading sharpness against how far trees and houses are drawn.
// far runs from 0, the shortest range, through FAR0, the normal one, to 1, the longest.
export const FAR0 = .4;
const STEP = .2, SHARP = .7, r = v => +v.toFixed(2);

// a: { scale, far, rise }, ft: smoothed frame time in ms, max: sharpest scale. Called every dt seconds, about 1.5.
export function adapt(a, ft, dt, max = 1) {
  a.rise -= dt;
  if (ft > 18.4) { // struggling: give up the extra range first, then sharpness, then the normal range
    const d = ft > 27 ? .06 : .04; a.rise = 20;
    if (a.far > FAR0) { a.far = Math.max(FAR0, r(a.far - STEP)); a.rise = 60; } // that was one step too far, so do not try it again soon
    else if (a.scale > SHARP) a.scale = r(a.scale - d);
    else if (a.far > 0) a.far = Math.max(0, r(a.far - STEP));
    else a.scale = Math.max(.5, r(a.scale - d));
  } else if (ft < 17.6 && a.rise <= 0) { // power to spare: the same steps the other way
    if (a.scale < SHARP) a.scale = r(a.scale + .04);
    else if (a.far < FAR0) a.far = Math.min(FAR0, r(a.far + STEP));
    else if (a.scale < max) a.scale = Math.min(max, r(a.scale + .04));
    else if (a.far < 1) { a.far = Math.min(1, r(a.far + STEP)); a.rise = 6; } // let the new range fill in and be timed
  }
  return a;
}
// value at far, from [shortest, normal, longest]
export const ranged = (v, far) => far < FAR0 ? v[0] + (v[1] - v[0]) * far / FAR0 : v[1] + (v[2] - v[1]) * (far - FAR0) / (1 - FAR0);
