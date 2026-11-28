"""Golfer rig prototype: same algorithm the game uses (FK for hips, spine and head; two-bone IK for arms and legs)."""
import json, struct, numpy as np
from PIL import Image, ImageDraw

J = json.load(open('/tmp/body/body.json'))['joints']
NAMES = [j['name'] for j in J]; IDX = {n: i for i, n in enumerate(NAMES)}
PARENT = [j['parent'] for j in J]
REST_R = []; REST_P = []
for j in J:
    m = np.array(j['world']).reshape(4, 4).T
    r = m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0)
    REST_R.append(r); REST_P.append(m[:3, 3].copy())
REST_P = np.array(REST_P)

def euler(e):  # degrees, matrix = Ry * Rx * Rz
    x, y, z = np.radians(e)
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]); ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return ry @ rx @ rz

def arc(a, b):  # shortest rotation taking unit a to unit b
    v = np.cross(a, b); c = float(a @ b); s = np.linalg.norm(v)
    if s < 1e-8: return np.eye(3)
    k = v / s; K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + s * K + (1 - c) * K @ K

def norm(v): return v / (np.linalg.norm(v) or 1)

def lerp_pose(a, b, t):
    out = {}
    for k in a:
        va, vb = np.array(a[k], float), np.array(b[k], float)
        out[k] = va + (vb - va) * t
    return out

def solve(pose):
    """pose: hips [dx,dy,dz], and eulers hipsRot/spine/head; wrist targets handL/handR in chest space; feet offsets; club dir.
    Returns M (per-joint 3x3 delta rotation) and T (per-joint new position), plus grip point and club direction."""
    n = len(J); M = [np.eye(3)] * n; P = REST_P.copy()
    def fk(name, e):
        i = IDX[name]; p = PARENT[i]
        Mp = M[p] if p >= 0 else np.eye(3)
        M[i] = Mp @ euler(e)
        P[i] = (P[p] + Mp @ (REST_P[i] - REST_P[p])) if p >= 0 else REST_P[i]
    fk('Hips', pose['hipsRot']); P[IDX['Hips']] = REST_P[IDX['Hips']] + np.array(pose['hips'])
    third = np.array(pose['spine']) / 3
    for s in ('Spine02', 'Spine01', 'Spine'): fk(s, third)
    fk('neck', np.array(pose['head']) / 2); fk('Head', np.array(pose['head']) / 2)
    for s in ('head_end', 'headfront', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftUpLeg', 'RightUpLeg'): fk(s, [0, 0, 0])
    chest = M[IDX['Spine']]; origin = P[IDX['Spine']]
    def ik(upper, mid, end, target, hint):
        u, m, e = IDX[upper], IDX[mid], IDX[end]
        l1 = np.linalg.norm(REST_P[m] - REST_P[u]); l2 = np.linalg.norm(REST_P[e] - REST_P[m])
        S = P[u]; d = target - S; dist = min(np.linalg.norm(d), (l1 + l2) * 0.999); dirn = norm(d)
        a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist); h = np.sqrt(max(0, l1 * l1 - a * a))
        perp = norm(hint - dirn * (hint @ dirn))
        E = S + dirn * a + perp * h; T = S + dirn * dist
        M[u] = arc(norm(REST_P[m] - REST_P[u]), norm(E - S)); P[m] = E
        M[m] = arc(norm(REST_P[e] - REST_P[m]), norm(T - E)); P[e] = T
        M[e] = M[m]
    ik('LeftArm', 'LeftForeArm', 'LeftHand', origin + chest @ np.array(pose['handL']), chest @ np.array([0.5, -1, -0.3]))
    ik('RightArm', 'RightForeArm', 'RightHand', origin + chest @ np.array(pose['handR']), chest @ np.array([-0.5, -1, -0.3]))
    hipsM = M[IDX['Hips']]
    for side, sx in (('Left', 1), ('Right', -1)):
        foot = REST_P[IDX[side + 'Foot']] + np.array([sx * pose['stance'], 0, 0]) + np.array(pose['foot' + side[0]])
        ik(side + 'UpLeg', side + 'Leg', side + 'Foot', foot, hipsM @ np.array([sx * 0.15, 0, 1]))
        f, t = IDX[side + 'Foot'], IDX[side + 'ToeBase']
        M[f] = euler([pose['heel' + side[0]], 0, 0]); M[t] = M[f]; P[t] = P[f] + M[f] @ (REST_P[t] - REST_P[f])
    grip = P[IDX['LeftHand']]
    return M, P, grip, norm(np.array(pose['club']))

b = open('/tmp/body/body.bin', 'rb').read(); NV, NI = struct.unpack('<II', b[:8]); o = 8
V = np.frombuffer(b[o:o + NV * 6], '<i2').reshape(NV, 3) / 10000; o += NV * 6
UV = np.frombuffer(b[o:o + NV * 4], '<u2').reshape(NV, 2) / 65535; o += NV * 4
JN = np.frombuffer(b[o:o + NV * 4], 'u1').reshape(NV, 4); o += NV * 4
WT = np.frombuffer(b[o:o + NV * 4], 'u1').reshape(NV, 4) / 255; o += NV * 4
TRI = np.frombuffer(b[o:o + NI * 2], '<u2').reshape(-1, 3)
tex = np.asarray(Image.open('/tmp/body/body.png').convert('RGB').resize((512, 512)))
VCOL = tex[np.clip((UV[:, 1] * 511).astype(int), 0, 511), np.clip((UV[:, 0] * 511).astype(int), 0, 511)]

def skin(M, P):
    out = np.zeros_like(V)
    for k in range(4):
        j = JN[:, k]; Mj = np.array(M)[j]; off = P[j] - np.einsum('nij,nj->ni', Mj, REST_P[j])
        out += WT[:, k:k + 1] * (np.einsum('nij,nj->ni', Mj, V) + off)
    return out

def render(poses, path, club_len=1.1):
    """Each pose drawn twice: down-the-line (camera behind, looking toward the target, +x) and face-on."""
    W, H = 300, 380; img = Image.new('RGB', (W * len(poses), H * 2), (60, 110, 60)); d = ImageDraw.Draw(img)
    for c, pose in enumerate(poses):
        M, P, grip, cdir = solve(pose); X = skin(M, P)
        for r, (ax, sign, depth) in enumerate(((2, 1, 0), (0, -1, 2))):  # (screen-x axis, sign, depth axis)
            sx = lambda p: c * W + W / 2 + sign * p[..., ax] * 160 - (40 if r == 0 else 0); sy = lambda p: r * H + H - 30 - p[..., 1] * 160
            order = np.argsort(X[TRI][:, :, depth].mean(1) * (1 if r == 0 else 1))
            for t in order:
                tri = TRI[t]; col = tuple(int(v) for v in VCOL[tri].mean(0))
                d.polygon([(sx(X[i]), sy(X[i])) for i in tri], fill=col)
            head = grip + cdir * club_len
            d.line([(sx(grip - cdir * 0.12), sy(grip - cdir * 0.12)), (sx(head), sy(head))], fill=(230, 230, 240), width=3)
            d.ellipse([sx(head) - 5, sy(head) - 5, sx(head) + 5, sy(head) + 5], fill=(30, 30, 30))
            d.line([(c * W, r * H + H - 30), (c * W + W, r * H + H - 30)], fill=(40, 80, 40))
    img.save(path)
