"""Turn 2D pose tracks of a lead and a follow into low-poly 3D motion for assets/js/fig/replay.js.

Input: the JSON written by the tracking step (YOLO11-pose + ByteTrack: per frame, people with box and
17 COCO keypoints), and the video itself (for shirt colours, to tell the dancers apart).

Output: {fps, frames, lead, follow, legsEstimated}. lead/follow are flat int arrays in centimetres:
frame-major, 13 joints (see JOINTS), x right, y up, z toward the camera.

The 3D is an estimate from one camera:
  * camera pan and zoom are removed by measuring each frame relative to the couple;
  * depth between the dancers comes from their relative size;
  * body facing comes from shoulder width and the nose; limb depth from fixed bone lengths;
  * legs that are out of frame are synthesized and flagged in legsEstimated.

Usage: python -I tools/dance_lift.py track.json video.mp4 out.json [--follow-hue green] [--bottom 1430]
"""
import argparse
import json

import cv2
import numpy as np

COCO = dict(nose=0, leye=1, reye=2, lear=3, rear=4, lsho=5, rsho=6, lelb=7, relb=8, lwri=9, rwri=10,
            lhip=11, rhip=12, lkne=13, rkne=14, lank=15, rank=16)
JOINTS = ['head', 'lsho', 'rsho', 'lelb', 'relb', 'lwri', 'rwri', 'lhip', 'rhip', 'lkne', 'rkne', 'lank', 'rank']
# Approximate adult proportions in metres; the follow is scaled by 0.94.
BODY = dict(torso=0.50, shoulders=0.38, hips=0.30, upper_arm=0.29, forearm=0.26, thigh=0.45, shin=0.43)
HIP_HEIGHT = 0.95
CONF = 0.35


def gauss_smooth(a, sigma, axis=0):
    """Gaussian smoothing along axis with edge padding; NaNs must be filled first."""
    if sigma <= 0:
        return a
    r = int(3 * sigma)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    a = np.moveaxis(a, axis, 0)
    pad = np.concatenate([np.repeat(a[:1], r, 0), a, np.repeat(a[-1:], r, 0)])
    out = np.apply_along_axis(lambda m: np.convolve(m, k, mode='valid'), 0, pad)
    return np.moveaxis(out, 0, axis)


def fill_gaps(x, max_gap=None):
    """Linear interpolation over NaN runs (1D). Runs longer than max_gap stay NaN. Ends are held."""
    x = x.copy()
    ok = ~np.isnan(x)
    if ok.sum() == 0:
        return x
    idx = np.arange(len(x))
    filled = np.interp(idx, idx[ok], x[ok])
    if max_gap is not None:
        run = 0
        for i in range(len(x) + 1):
            if i < len(x) and not ok[i]:
                run += 1
                continue
            if run > max_gap:
                filled[i - run:i] = np.nan
            run = 0
    return filled


def torso_poly(kp, box):
    pts = [kp[COCO[n]] for n in ('lsho', 'rsho', 'rhip', 'lhip')]
    if all(p[2] > CONF for p in pts):
        return np.array([[p[0], p[1]] for p in pts], np.int32)
    x0, y0, x1, y1 = box
    return np.array([[x0 + (x1 - x0) * 0.3, y0 + (y1 - y0) * 0.2], [x1 - (x1 - x0) * 0.3, y0 + (y1 - y0) * 0.2],
                     [x1 - (x1 - x0) * 0.3, y0 + (y1 - y0) * 0.5], [x0 + (x1 - x0) * 0.3, y0 + (y1 - y0) * 0.5]], np.int32)


def torso_stats(img, hsv, lap, kp, box):
    """(green fraction, texture) on the torso. Green = the follow's top; texture = the lead's patterned shirt."""
    h, w = img.shape[:2]
    mask = np.zeros((h, w), np.uint8)
    cv2.fillPoly(mask, [torso_poly(kp, box)], 1)
    m = mask > 0
    if m.sum() < 50:
        return 0.0, 0.0
    hh, ss, vv = hsv[..., 0][m], hsv[..., 1][m], hsv[..., 2][m]
    green = float(((hh >= 30) & (hh <= 90) & (ss >= 45) & (vv >= 35)).mean())
    return green, float(lap[m].mean())


def assign(track, video, log=None):
    """Per frame, pick the follow (green top) and the lead (big, patterned shirt), with tracker IDs as a tie-break."""
    cap = cv2.VideoCapture(video)
    frames = track['frames']
    out, last = [], {'lead': None, 'follow': None}
    W, H = track['w'], track['h']
    for f, people in enumerate(frames):
        ok, img = cap.read()
        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV) if ok else None
        lap = np.abs(cv2.Laplacian(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), cv2.CV_32F)) if ok else None
        area = lambda p: (p['box'][2] - p['box'][0]) * (p['box'][3] - p['box'][1])
        cands = sorted([p for p in people if area(p) > 0.03 * W * H], key=lambda p: -area(p))[:4]
        for p in cands:
            p['green'], p['tex'] = torso_stats(img, hsv, lap, p['kp'], p['box']) if ok else (0.0, 0.0)
            p['cx'] = (p['box'][0] + p['box'][2]) / 2
        pick = {'lead': None, 'follow': None}
        fid = last['follow']['id'] if last['follow'] is not None else None
        if cands:
            g = max(cands, key=lambda p: p['green'])
            if g['green'] > 0.12:
                pick['follow'] = g
            else:
                same = [p for p in cands if fid is not None and p['id'] == fid and p['id'] != -1]
                pick['follow'] = same[0] if same else None
            rest = [p for p in cands if p is not pick['follow'] and p['green'] < 0.08 and not (fid is not None and p['id'] == fid)]
            if rest:
                amax = max(area(p) for p in rest)
                tmax = max(p['tex'] for p in rest) or 1.0
                lid = last['lead']['id'] if last['lead'] is not None else None
                score = lambda p: area(p) / amax + 0.8 * p['tex'] / tmax + (0.25 if p['id'] == lid and p['id'] != -1 else 0)
                best = max(rest, key=score)
                # A small figure far from the follow is a bystander, not the lead.
                if pick['follow'] is None or area(best) > 0.35 * area(pick['follow']):
                    pick['lead'] = best
        if log is not None:
            log.append([(round(area(p) / (W * H), 3), round(p['green'], 2), round(p['tex'], 1), p['id']) for p in cands])
        for k in pick:
            if pick[k] is not None:
                last[k] = pick[k]
        out.append(pick)
    return out


def to_arrays(picks, n, bottom):
    """(n, 17, 2) pixel arrays with NaN for missing or out-of-frame joints, per dancer."""
    arr = {}
    for k in ('lead', 'follow'):
        a = np.full((n, 17, 2), np.nan)
        for f, pick in enumerate(picks):
            p = pick[k]
            if p is None:
                continue
            for j, (x, y, c) in enumerate(p['kp']):
                if c >= CONF and 2 < y < bottom:
                    a[f, j] = (x, y)
        arr[k] = a
    return arr


def lift(arr, fps):
    n = arr['lead'].shape[0]
    est_legs = {}
    nose_seen = {k: ~np.isnan(a[:, COCO['nose'], 0]) for k, a in arr.items()}
    # Fill short gaps everywhere; longer gaps on arms and torso too (they are rarely lost for long).
    for k, a in arr.items():
        legs_missing = np.zeros(n, bool)
        for j in range(17):
            for d in range(2):
                gap = 12 if j >= COCO['lkne'] else None
                a[:, j, d] = fill_gaps(a[:, j, d], gap)
            if j >= COCO['lkne']:
                legs_missing |= np.isnan(a[:, j, 0])
        est_legs[k] = legs_missing

    def mid(a, i, j):
        return (a[:, COCO[i]] + a[:, COCO[j]]) / 2

    # Per-frame scale (px per metre) from torso lengths of both dancers, and the couple's centre.
    torso_px = []
    for k, a in arr.items():
        t = np.linalg.norm(mid(a, 'lsho', 'rsho') - mid(a, 'lhip', 'rhip'), axis=1)
        torso_px.append(t / (BODY['torso'] * (0.94 if k == 'follow' else 1)))
    torso_px = np.array(torso_px)  # (2, n)
    scale = fill_gaps(np.nanmean(torso_px, axis=0))
    scale = gauss_smooth(scale, 15)
    hipmid = np.nanmean([mid(a, 'lhip', 'rhip') for a in arr.values()], axis=0)
    centre = np.stack([gauss_smooth(fill_gaps(hipmid[:, d]), 6) for d in range(2)], 1)

    result = {}
    for di, (k, a) in enumerate(arr.items()):
        s = 0.94 if k == 'follow' else 1.0
        B = {b: v * s for b, v in BODY.items()}
        # Normalised 2D in metres: x right, y up, relative to the couple's hip centre.
        uv = (a - centre[:, None, :]) / scale[:, None, None]
        uv[..., 1] *= -1
        uv[..., 1] += HIP_HEIGHT
        # Depth of this dancer's body centre from their size relative to the couple (camera ~3 m away).
        rel = fill_gaps(torso_px[di] / np.nanmean(torso_px, axis=0))
        zc = np.clip(gauss_smooth(3.0 * (1 - 1 / np.clip(rel, 0.6, 1.6)), 10), -1.0, 1.0)

        # Facing angle theta: facing vector (sin, 0, cos) in camera space; +z faces the camera.
        def yaw(lj, rj, width, prev_sign=1.0):
            dx = uv[:, COCO[lj], 0] - uv[:, COCO[rj], 0]
            c = np.clip(dx / width, -1, 1)
            base = np.arccos(c)  # 0..pi; sign of sin unknown
            nose = uv[:, COCO['nose'], 0] - (uv[:, COCO[lj], 0] + uv[:, COCO[rj], 0]) / 2
            th = np.zeros(n)
            sgn = prev_sign
            for f in range(n):
                if np.isnan(base[f]):
                    th[f] = th[f - 1] if f else 0
                    continue
                if nose_seen[k][f] and abs(nose[f]) > 0.03 and c[f] > -0.2:
                    sgn = np.sign(nose[f])
                else:
                    # Keep the branch closest to the previous angle.
                    if f and abs(sgn * base[f] - th[f - 1]) > abs(-sgn * base[f] - th[f - 1]):
                        sgn = -sgn
                th[f] = sgn * base[f]
            return gauss_smooth(np.unwrap(th), 2)

        th_s = yaw('lsho', 'rsho', B['shoulders'])
        th_h = yaw('lhip', 'rhip', B['hips'])
        face = np.stack([np.sin(th_s), np.zeros(n), np.cos(th_s)], 1)

        P = np.zeros((n, 13, 3))
        J = {name: i for i, name in enumerate(JOINTS)}

        def put(name, xy, z):
            P[:, J[name], 0], P[:, J[name], 1], P[:, J[name], 2] = xy[:, 0], xy[:, 1], z

        smid = (uv[:, COCO['lsho']] + uv[:, COCO['rsho']]) / 2
        hmid = (uv[:, COCO['lhip']] + uv[:, COCO['rhip']]) / 2
        put('lsho', uv[:, COCO['lsho']], zc - B['shoulders'] / 2 * np.sin(th_s))
        put('rsho', uv[:, COCO['rsho']], zc + B['shoulders'] / 2 * np.sin(th_s))
        put('lhip', uv[:, COCO['lhip']], zc - B['hips'] / 2 * np.sin(th_h))
        put('rhip', uv[:, COCO['rhip']], zc + B['hips'] / 2 * np.sin(th_h))

        head = np.nanmean(np.stack([uv[:, COCO['nose']], uv[:, COCO['lear']], uv[:, COCO['rear']]]), axis=0)
        head = np.where(np.isnan(head), smid + [0, 0.27 * s], head)
        head[:, 1] = np.maximum(head[:, 1], smid[:, 1] + 0.18 * s)
        put('head', head, zc + 0.03 * face[:, 2])

        def limb(parent, child_xy, L, pref):
            """Child joint depth from bone length; sign follows pref (+1 toward facing) with continuity."""
            pz = P[:, J[parent], 2]
            d2 = np.linalg.norm(child_xy - P[:, J[parent], :2], axis=1)
            Lr = max(L, np.nanpercentile(d2, 95))
            dz = np.sqrt(np.clip(Lr ** 2 - d2 ** 2, 0, None))
            z = np.zeros(n)
            sgn = 1.0
            for f in range(n):
                fz = face[f, 2] * pref
                if abs(face[f, 2]) > 0.35:
                    sgn = np.sign(fz)
                z[f] = pz[f] + sgn * dz[f]
            return gauss_smooth(z, 2)

        for side in 'lr':
            put(f'{side}elb', uv[:, COCO[f'{side}elb']], limb(f'{side}sho', uv[:, COCO[f'{side}elb']], B['upper_arm'], 1))
            put(f'{side}wri', uv[:, COCO[f'{side}wri']], limb(f'{side}elb', uv[:, COCO[f'{side}wri']], B['forearm'], 1))

        # Legs: tracked where possible, synthesized under the hips where not.
        vel = np.gradient(gauss_smooth(hmid, 3), axis=0) * fps
        for side in 'lr':
            hip = P[:, J[f'{side}hip']]
            kn_xy, an_xy = uv[:, COCO[f'{side}kne']].copy(), uv[:, COCO[f'{side}ank']].copy()
            miss_k, miss_a = np.isnan(kn_xy[:, 0]), np.isnan(an_xy[:, 0])
            step = -np.clip(vel[:, 0], -1, 1) * 0.12
            kn_xy[miss_k] = np.stack([hip[miss_k, 0] + step[miss_k] * 0.5, hip[miss_k, 1] - B['thigh'] * 0.97], 1)
            an_guess = np.stack([kn_xy[:, 0] + step * 0.5, np.maximum(0.06, kn_xy[:, 1] - B['shin'] * 0.98)], 1)
            an_xy[miss_a] = an_guess[miss_a]
            put(f'{side}kne', kn_xy, limb(f'{side}hip', kn_xy, B['thigh'], 0.3))
            put(f'{side}ank', an_xy, limb(f'{side}kne', an_xy, B['shin'], -0.1))
        # Keep everything above the floor.
        P[..., 1] = np.maximum(P[..., 1], 0.04)
        result[k] = gauss_smooth(P, 1.2)

    # Keep the dancers from passing through each other: separate their body centres in depth when they overlap in x.
    for f in range(n):
        a, b = result['lead'][f], result['follow'][f]
        ca, cb = a[[1, 2, 7, 8]].mean(0), b[[1, 2, 7, 8]].mean(0)
        dx, dz = cb[0] - ca[0], cb[2] - ca[2]
        if abs(dx) < 0.35 and abs(dz) < 0.3:
            push = (0.3 - abs(dz)) / 2 * (1 if dz >= 0 else -1)
            result['follow'][f, :, 2] += push
            result['lead'][f, :, 2] -= push
    for k in result:
        result[k] = gauss_smooth(result[k], 1.0)
    # Heads lean in during close holds; keep them at least 32 cm apart (after smoothing, so it holds).
    for f in range(n):
        ha, hb = result['lead'][f, 0], result['follow'][f, 0]
        d = hb - ha
        dist = np.linalg.norm(d)
        if dist < 0.32:
            u = d / dist if dist > 1e-6 else np.array([1.0, 0, 0])
            shift = u * (0.32 - dist) / 2
            result['lead'][f, 0] -= shift
            result['follow'][f, 0] += shift
    return result, est_legs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('track')
    ap.add_argument('video')
    ap.add_argument('out')
    ap.add_argument('--bottom', type=float, default=1430, help='pixel row below which keypoints are UI, not video')
    ap.add_argument('--picks', help='optional: write the lead/follow assignment per frame for checking')
    args = ap.parse_args()
    track = json.load(open(args.track))
    n = len(track['frames'])
    log = []
    picks = assign(track, args.video, log)
    if args.picks:
        json.dump(log, open(args.picks + '.log', 'w'))
        json.dump([{k: (p[k]['box'] if p[k] else None) for k in p} for p in picks], open(args.picks, 'w'))
    found = {k: sum(p[k] is not None for p in picks) for k in ('lead', 'follow')}
    arr = to_arrays(picks, n, args.bottom)
    res, est = lift(arr, track['fps'])
    out = {'fps': round(track['fps'], 3), 'frames': n, 'joints': JOINTS,
           'lead': np.round(res['lead'] * 100).astype(int).ravel().tolist(),
           'follow': np.round(res['follow'] * 100).astype(int).ravel().tolist(),
           'legsEstimated': {k: est[k].astype(int).tolist() for k in est}}
    json.dump(out, open(args.out, 'w'), separators=(',', ':'))
    print(f'frames {n} · lead found in {found["lead"]} · follow found in {found["follow"]}')
    print(f'legs estimated: lead {est["lead"].mean():.0%} of frames, follow {est["follow"].mean():.0%}')


if __name__ == '__main__':
    main()
