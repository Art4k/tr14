"""Bake local contact shading into a second UV set before the bevel modifiers.
The bus consists largely of extrusions. Pack the planar faces directly, leaving
small hardware on a neutral texel. Keep the repeating paint UVs independent.
"""
import math
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree


def bake(objects, materials, name='1615'):
    size = 2048
    atlas = np.ones((size, size), dtype=np.float32)
    verts, faces, charts = [], [], []
    for obj in objects:
        mesh = obj.data
        start = len(verts)
        verts.extend(obj.location + v.co for v in mesh.vertices)
        uv = mesh.uv_layers.new(name='Contact', do_init=False)
        # Default to a white swatch for trim, glass and moving equipment.
        uv.data.foreach_set('uv', np.full(len(mesh.loops)*2, 8/size, dtype=np.float32))
        if obj.name.startswith(('Wear', 'Blade', 'Wiper', 'Steering', 'GearLever')):
            continue
        for face in mesh.polygons:
            if mesh.materials[face.material_index].name == 'Glass':
                continue
            if not obj.name.startswith(('Door', 'Fold')):
                faces.append(tuple(start + i for i in face.vertices))
            if face.area < .004 or obj.name.startswith('Wheel'):
                continue
            normal = face.normal.copy()
            points = [verts[start + i] for i in face.vertices]
            u = max((p - points[i-1] for i, p in enumerate(points)), key=lambda edge: edge.length_squared)
            u.normalize()
            v = normal.cross(u).normalized()
            a, b = [min(p.dot(axis) for p in points) for axis in (u, v)]
            xy = [(p.dot(u)-a, p.dot(v)-b) for p in points]
            w, h = [max(col) for col in zip(*xy)]
            if min(w, h) < .02:
                continue
            origin = u*a + v*b + normal*(points[0].dot(normal)+.002)
            charts.append((w, h, uv, list(face.loop_indices), xy, origin, normal, u, v))

    tree = BVHTree.FromPolygons(verts, faces)
    rays = 24
    # Cosine-weighted hemisphere, shared by coplanar charts to avoid seams.
    kernel = []
    for i in range(rays):
        r = math.sqrt((i+.5)/rays)
        kernel.append((r*math.cos(2.39996*i), r*math.sin(2.39996*i), math.sqrt(1-r*r)))
    charts.sort(key=lambda c: -c[1])
    density = 80
    while True:
        x, y, row = 0, 20, 0
        packed = []
        for w, h, *_ in charts:
            width, height = math.ceil(w*density), math.ceil(h*density)
            if x+width+8 > size:
                x, y, row = 0, y+row, 0
            packed.append((x+4, y+4, width, height))
            x += width+8
            row = max(row, height+8)
        if y+row <= size:
            break
        density -= 4
        if density < 32:
            raise RuntimeError('Contact atlas overflow')
    print(f'Baking {len(charts)} charts at {density} texels/m', flush=True)
    for chart, (x, y, width, height) in zip(charts, packed):
        w, h, uv, loops, xy, origin, n, u, v = chart
        for i, (a, b) in zip(loops, xy):
            uv.data[i].uv = ((x+a*width/w)/size, (y+b*height/h)/size)
        directions = [u*a + v*b + n*c for a,b,c in kernel]
        tile = np.empty((height, width), dtype=np.float32)
        du, dv = u*(w/width), v*(h/height)
        start = origin + (du+dv)*.5
        for j in range(height):
            p = start + j*dv
            for i in range(width):
                shade = 0
                for d in directions:
                    distance = tree.ray_cast(p, d, .86)[3]
                    if distance is not None:
                        shade += (1-distance/.86)**2
                tile[j,i] = max(.13, (1-shade/rays)**1.65)
                p += du
        # Extend edges through the mip gutter. A short blur softens ray bands.
        pad = np.pad(tile, 5, mode='edge')
        atlas[y-4:y+height+4, x-4:x+width+4] = (
            pad[1:-1,1:-1]*4 + pad[2:,1:-1] + pad[:-2,1:-1] +
            pad[1:-1,2:] + pad[1:-1,:-2]) / 8

    image = bpy.data.images.new(name + ' contact', width=size, height=size, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    rgba = np.repeat(atlas[:,:,None], 4, axis=2)
    rgba[:,:,3] = 1
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    output = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    output.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    for mat in materials.values():
        if mat.name == 'Glass':
            continue
        graph = mat.node_tree
        coords = graph.nodes.new('ShaderNodeUVMap')
        coords.uv_map = 'Contact'
        coords.location = (-900, -380)
        texture = graph.nodes.new('ShaderNodeTexImage')
        texture.image = image
        texture.location = (-670, -380)
        node = graph.nodes.new('ShaderNodeGroup')
        node.node_tree = output
        node.location = (-330, -380)
        graph.links.new(coords.outputs[0], texture.inputs[0])
        graph.links.new(texture.outputs[0], node.inputs[0])
