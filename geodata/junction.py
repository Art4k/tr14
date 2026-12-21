"""Art direction for the photo control block. All added props and dimensions
are estimates. Negative IDs are local features and never OSM identifiers.
"""

import math


def detail(roads, points, areas, cars):
    # The signal on the western refuge in survey photograph 5, plus the
    # crossing over the mouth of Baltupio visible in the northbound view.
    points.extend(
        [
            ["refuge_signal", -327.1, 397.6, -1, "Didlaukio g."],
            ["crossing", -321.12, 388.14, -2, ""],
            ["cycle_sign", -300.6, 384, -3, ""],
        ]
    )
    for w in roads:
        if w[0] in (1313632381, 255603118):
            w[1], w[4] = "cycleway", 2.5
        if w[0] in (4926514, 151276966):
            w[4] = 7.1
        if w[0] in (1313632379, 919597048):
            w[4] = 2.25
    # Flared highway mouth between the two adjacent signal nodes.
    areas.append(
        [
            "apron",
            [
                -332,
                402,
                -327,
                400,
                -325,
                395,
                -325,
                389,
                -317,
                387,
                -312,
                393,
                -306,
                396,
                -306,
                404,
                -310,
                409,
                -309,
                414,
                -316,
                415,
                -321,
                409,
                -327,
                408,
                -332,
                413,
            ],
            "pilot",
            "",
            [],
        ]
    )
    # Additional planted rows. Do not replace surveyed trees.
    for i, x in enumerate([-264, -258, -252, -247, -241, -231, -226, -220, -214]):
        points.append(["sapling", x, 406.5, -100 - i, ""])
    for i in range(13):
        x, z = -308 + math.sin(1.63 * i) * 7, 296 + i * 4
        if any(
            math.hypot(x - u, z - v) < 3.2
            for k, u, v, *_ in points
            if k in ("tree", "spruce")
        ):
            continue
        points.append(["spruce" if i % 4 else "tree", round(x, 2), z, -200 - i, ""])
    # Parallel kerb parking on the west verge of Baltupio (survey photo 5).
    # Construct the bay and sample it relative to the OSM centreline.
    line = next(w[3] for w in roads if w[0] == 4926514)
    a, b, c, d = line[2:6]
    length = math.hypot(c - a, d - b)
    ux, uz = (c - a) / length, (d - b) / length

    def at(s, offset):
        return [round(a + ux * s + uz * offset, 2), round(b + uz * s - ux * offset, 2)]

    areas.append(
        [
            "parking",
            sum(
                [at(s, o) for s, o in [(6, 3.55), (6, 6.12), (72, 6.12), (72, 3.55)]],
                [],
            ),
            "baltBay",
            "",
            [],
        ]
    )
    for i in [1, 3, 4, 5, 7, 8, 9]:
        cars.append([*at(6 + i * 6.2, 4.92), round(math.atan2(ux, uz), 4), i + 41])
