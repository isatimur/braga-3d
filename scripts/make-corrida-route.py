import heapq
import json
import math
from collections import defaultdict

ROADS = json.load(open("data/roads.json"))
TERRAIN = json.load(open("data/terrain.json"))
TARGET_M = 10_000
START_SHIFT_M = 220
FINISH_RUN_M = 230
STEP_M = 10
STREET_NAMES = {
    "Avenida Central", "Rua dos Chãos", "Praça Alexandre Herculano", "Rua Gabriel Pereira de Castro",
    "Rua do Carmo", "Praça Conde de Agrolongo", "Rua Dom Frei Caetano Brandão", "Rua do Alcaide",
    "Rua Dom Gonçalo Pereira", "Rua Dom Afonso Henriques", "Rua de São Lázaro", "Rua do Raio",
    "Avenida da Liberdade", "Avenida Imaculada Conceição", "Rotunda Santos da Cunha",
    "Largo São João da Ponte", "Avenida João XXI", "Avenida João Paulo II", "Avenida 31 de Janeiro",
    "Rua de Santa Margarida",
}
START = (41.551793, -8.419935)
FINISH = (41.551834, -8.423526)
BEFORE_TURN = [
    START, (41.551834, -8.423526), (41.553701, -8.423642), (41.55394, -8.42545), (41.552924, -8.425767),
    (41.552801, -8.427914), (41.55031, -8.428644), (41.548677, -8.428352), (41.547278, -8.427854),
    (41.547885, -8.426341), (41.549067, -8.427058), (41.549532, -8.425506), (41.549181, -8.423169),
    (41.548458, -8.422489), (41.548909, -8.421717), (41.542394, -8.431916), (41.542753, -8.418014),
    (41.547281, -8.41789), (41.549801, -8.413436),
]
AFTER_TURN = [
    (41.549087, -8.415484), (41.551511, -8.417196), (41.556015, -8.417179), (41.55607, -8.421939),
    (41.553701, -8.423642), FINISH,
]
FINISH_AVENUE = [FINISH, (41.551793, -8.419935)]


def metres(a, b):
    return math.hypot((a[0] - b[0]) * 111_195, (a[1] - b[1]) * 111_195 * math.cos(math.radians(41.55)))


def load_graph():
    graph, places = defaultdict(list), {}
    for feature in ROADS["features"]:
        tags, points, joints = feature["t"], feature["pts"], feature.get("j", [])
        name = tags.get("name", "")
        is_tunnel = "Túnel" in name or tags.get("tn") or tags.get("tunnel")
        factor = 40 if is_tunnel else 1 if name in STREET_NAMES else 6 if feature["kind"] == "foot" else 3
        pairs = list(zip(joints[::2], joints[1::2]))
        for index, node in pairs:
            places[node] = points[index]
        for (i, a), (j, b) in zip(pairs, pairs[1:]):
            line = points[i: j + 1]
            cost = factor * sum(metres(p, q) for p, q in zip(line, line[1:]))
            graph[a].append((b, cost, line, name))
            graph[b].append((a, cost, line[::-1], name))
    return graph, places


def nearest(places, point):
    return min(places, key=lambda node: metres(places[node], point))


def shortest(graph, start, goal):
    best, parent, queue = {start: 0}, {}, [(0, start)]
    while queue:
        cost, node = heapq.heappop(queue)
        if node == goal:
            break
        if cost > best[node]:
            continue
        for other, weight, line, name in graph[node]:
            if cost + weight < best.get(other, 1e18):
                best[other] = cost + weight
                parent[other] = (node, line, name)
                heapq.heappush(queue, (best[other], other))
    path = []
    while goal != start:
        goal, line, name = parent[goal]
        path.append((line, name))
    return path[::-1]


def trace(graph, places, stops):
    nodes = [nearest(places, stop) for stop in stops]
    out = []
    for a, b in zip(nodes, nodes[1:]):
        for line, name in shortest(graph, a, b):
            for p, q in zip(line, line[1:]):
                out.append((p, q, name))
    return out


def length(edges):
    return sum(metres(p, q) for p, q, _ in edges)


def cut(edges, wanted):
    out, done = [], 0
    for p, q, name in edges:
        d = metres(p, q)
        if done + d >= wanted:
            k = (wanted - done) / d
            out.append((p, (p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k), name))
            return out
        out.append((p, q, name))
        done += d
    raise SystemExit("the turn lies beyond the end of the avenue")


def drop(edges, unwanted):
    reverse = [(q, p, name) for p, q, name in reversed(edges)]
    kept = cut(reverse, length(edges) - unwanted)
    return [(q, p, name) for p, q, name in reversed(kept)]


def resample(edges):
    out, carry, total = [], 0, 0
    for p, q, name in edges:
        d = metres(p, q)
        while carry <= d and d:
            k = carry / d
            out.append((p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, name))
            carry += STEP_M
        carry -= d
        total += d
    return out


def height(point):
    box = TERRAIN["bbox"]
    x = (point[1] - box["w"]) / (box["e"] - box["w"]) * (TERRAIN["cols"] - 1)
    y = (point[0] - box["s"]) / (box["n"] - box["s"]) * (TERRAIN["rows"] - 1)
    i, j = int(x), int(y)
    at = lambda c, r: TERRAIN["heights"][r * TERRAIN["cols"] + c]
    fx, fy = x - i, y - j
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy


def main():
    graph, places = load_graph()
    out = drop(trace(graph, places, BEFORE_TURN), START_SHIFT_M)
    far = trace(graph, places, [BEFORE_TURN[-1], (41.5535, -8.4030)])
    home = trace(graph, places, AFTER_TURN) + cut(trace(graph, places, FINISH_AVENUE), FINISH_RUN_M)
    link = trace(graph, places, [BEFORE_TURN[-1], AFTER_TURN[0]])
    spur = (TARGET_M - length(out) - length(home) - length(link)) / 2
    print("before turn", round(length(out)), "spur", round(spur), "home", round(length(link) + length(home)))
    there = cut(far, spur)
    back = [(q, p, name) for p, q, name in reversed(there)]
    edges = out + there + back + link + home
    points = resample(edges)
    last = None
    for index, (lat, lon, name) in enumerate(points):
        if name != last:
            print(f"{index * STEP_M / 1000:5.2f} km {height((lat, lon)):6.1f} m  {name or '-'}")
            last = name
    print("km heights", [round(height(points[min(k * 100, len(points) - 1)][:2]), 1) for k in range(11)])
    turn = (length(out) + spur) / 1000
    print("turn at", round(turn, 2), "total", len(points) * STEP_M)
    doc = {
        "source": ROADS["source"], "step_m": STEP_M, "last_turn_km": round(turn, 2),
        "points": [[round(lat, 6), round(lon, 6)] for lat, lon, _ in points],
    }
    json.dump(doc, open("src/corrida/route.json", "w"), separators=(",", ":"))


main()
