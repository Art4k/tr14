"""Shared Blender 5.3.1 utilities for procedural winter Lithuanian world assets.

Coordinate mapping (Blender Z-up -> glTF/Three.js Y-up):
  Blender (x, y, z) -> Three.js (x, z, -y)
  - Ground sits at Blender z = 0  -> Three.js y = 0
  - Building/Kiosk front faces Blender -X -> Three.js -X (road-facing on +X sidewalk; rotate PI for -X side)
  - Car nose faces Blender +Y -> Three.js -Z
"""

from __future__ import annotations

import math
import os
import random
from pathlib import Path
from typing import Sequence

import bmesh
import bpy
from mathutils import Matrix, Vector

SCRIPT_DIR = Path(__file__).resolve().parent
TEX_DIR = SCRIPT_DIR / "textures"
OUT_DIR = SCRIPT_DIR.parent / "public" / "assets"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def pil_uv(px0: float, py0: float, px1: float, py1: float, tw: float, th: float) -> tuple[float, float, float, float]:
    """Convert PIL top-left pixel rect (x0, y0, x1, y1) to Blender UV (u0, v0, u1, v1)."""
    return (px0 / tw, 1.0 - py1 / th, px1 / tw, 1.0 - py0 / th)


def _load_image(filename: str, non_color: bool = False) -> bpy.types.Image:
    path = str(TEX_DIR / filename)
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = "Non-Color" if non_color else "sRGB"
    return img


def make_pbr_material(
    name: str,
    albedo: str | None = None,
    rough: str | None = None,
    normal: str | None = None,
    emissive: str | None = None,
    base_color: tuple[float, float, float, float] = (0.8, 0.8, 0.8, 1.0),
    roughness_val: float = 0.75,
    metallic_val: float = 0.0,
    emission_strength: float = 1.0,
    normal_strength: float = 1.0,
    alpha_mode: str = "OPAQUE",
    alpha_clip: float = 0.4,
    double_sided: bool = False,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Roughness"].default_value = roughness_val
    bsdf.inputs["Metallic"].default_value = metallic_val

    if albedo:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = _load_image(albedo, non_color=False)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha_mode in ("CLIP", "BLEND"):
            nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])

    if rough:
        tex_r = nt.nodes.new("ShaderNodeTexImage")
        tex_r.image = _load_image(rough, non_color=True)
        nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

    if normal:
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = _load_image(normal, non_color=True)
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    if emissive:
        tex_e = nt.nodes.new("ShaderNodeTexImage")
        tex_e.image = _load_image(emissive, non_color=False)
        nt.links.new(tex_e.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if alpha_mode == "CLIP":
        mat.blend_method = "CLIP" if hasattr(mat, "blend_method") else "OPAQUE"
        if hasattr(mat, "alpha_threshold"):
            mat.alpha_threshold = alpha_clip
    elif alpha_mode == "BLEND":
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"

    return mat


def make_snow_material(name: str = "SnowMat") -> bpy.types.Material:
    return make_pbr_material(
        name=name,
        albedo="snow_albedo.png",
        rough="snow_rough.png",
        normal="snow_normal.png",
        roughness_val=0.84,
        metallic_val=0.0,
        normal_strength=0.65,
    )


def assign_face_uv(face: bmesh.types.BMFace, uv_layer, uv_rect: tuple[float, float, float, float]) -> None:
    """Project face onto local 2D axes (right, up) and map into uv_rect=(u0,v0,u1,v1)."""
    u0, v0, u1, v1 = uv_rect
    n = face.normal
    # Choose consistent tangent / bitangent so upright walls map Z -> V (up)
    if abs(n.z) < 0.85:
        up = Vector((0.0, 0.0, 1.0))
        right = up.cross(n).normalized()
        up = n.cross(right).normalized()
    else:
        right = Vector((1.0, 0.0, 0.0))
        up = n.cross(right).normalized()
        right = up.cross(n).normalized()

    coords = [(v.co.dot(right), v.co.dot(up)) for v in face.verts]
    xs = [c[0] for c in coords]
    ys = [c[1] for c in coords]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    dx = max(1e-5, max_x - min_x)
    dy = max(1e-5, max_y - min_y)

    for loop, (cx, cy) in zip(face.loops, coords):
        tx = (cx - min_x) / dx
        ty = (cy - min_y) / dy
        loop[uv_layer].uv = (u0 + tx * (u1 - u0), v0 + ty * (v1 - v0))


def assign_world_uv(face: bmesh.types.BMFace, uv_layer, tile_u: float = 3.0, tile_v: float = 3.0) -> None:
    """World-space triplanar UV projection for seamless concrete/snow/corrugated tiling."""
    n = face.normal
    if abs(n.z) < 0.85:
        up = Vector((0.0, 0.0, 1.0))
        right = up.cross(n).normalized()
    else:
        right = Vector((1.0, 0.0, 0.0))
        up = Vector((0.0, 1.0, 0.0))
    for loop in face.loops:
        co = loop.vert.co
        loop[uv_layer].uv = (co.dot(right) / tile_u, co.dot(up) / tile_v)


def add_box(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    cz: float,
    sx: float,
    sy: float,
    sz: float,
    mat_idx: int = 0,
    uv_rect: tuple[float, float, float, float] | None = None,
    face_uvs: dict[str, tuple[float, float, float, float]] | None = None,
    world_tile: tuple[float, float] | None = None,
    rot_z: float = 0.0,
    rot_y: float = 0.0,
    rot_x: float = 0.0,
) -> list[bmesh.types.BMFace]:
    uv_layer = bm.loops.layers.uv.verify()
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res["verts"]
    mat = Matrix.Translation((cx, cy, cz))
    if rot_z:
        mat @= Matrix.Rotation(rot_z, 4, "Z")
    if rot_y:
        mat @= Matrix.Rotation(rot_y, 4, "Y")
    if rot_x:
        mat @= Matrix.Rotation(rot_x, 4, "X")
    mat @= Matrix.Diagonal((sx, sy, sz, 1.0))
    bmesh.ops.transform(bm, matrix=mat, verts=verts)

    vert_set = set(verts)
    faces = [f for f in bm.faces if all(v in vert_set for v in f.verts)]
    for f in faces:
        f.material_index = mat_idx
        f.normal_update()
        if face_uvs:
            n = f.normal
            key = (
                "+x" if n.x > 0.6 else
                "-x" if n.x < -0.6 else
                "+y" if n.y > 0.6 else
                "-y" if n.y < -0.6 else
                "+z" if n.z > 0.6 else "-z"
            )
            rect = face_uvs.get(key, uv_rect)
            if rect:
                assign_face_uv(f, uv_layer, rect)
            elif world_tile:
                assign_world_uv(f, uv_layer, world_tile[0], world_tile[1])
        elif uv_rect:
            assign_face_uv(f, uv_layer, uv_rect)
        elif world_tile:
            assign_world_uv(f, uv_layer, world_tile[0], world_tile[1])
    return faces


def add_quad(
    bm: bmesh.types.BMesh,
    p0: tuple[float, float, float],
    p1: tuple[float, float, float],
    p2: tuple[float, float, float],
    p3: tuple[float, float, float],
    mat_idx: int = 0,
    uv_rect: tuple[float, float, float, float] = (0.0, 0.0, 1.0, 1.0),
) -> bmesh.types.BMFace:
    """Create a single oriented quad with explicit corner UVs: p0=BL, p1=BR, p2=TR, p3=TL."""
    uv_layer = bm.loops.layers.uv.verify()
    vs = [bm.verts.new(p) for p in (p0, p1, p2, p3)]
    f = bm.faces.new(vs)
    f.material_index = mat_idx
    u0, v0, u1, v1 = uv_rect
    uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    for loop, uv in zip(f.loops, uvs):
        loop[uv_layer].uv = uv
    return f


def add_cylinder(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    cz: float,
    r1: float,
    r2: float,
    depth: float,
    segments: int = 12,
    mat_idx: int = 0,
    uv_rect: tuple[float, float, float, float] | None = None,
    world_tile: tuple[float, float] | None = None,
    rot_x: float = 0.0,
    rot_y: float = 0.0,
    rot_z: float = 0.0,
    smooth: bool = True,
) -> list[bmesh.types.BMFace]:
    uv_layer = bm.loops.layers.uv.verify()
    res = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=r1,
        radius2=r2,
        depth=depth,
    )
    verts = res["verts"]
    mat = Matrix.Translation((cx, cy, cz))
    if rot_z:
        mat @= Matrix.Rotation(rot_z, 4, "Z")
    if rot_y:
        mat @= Matrix.Rotation(rot_y, 4, "Y")
    if rot_x:
        mat @= Matrix.Rotation(rot_x, 4, "X")
    bmesh.ops.transform(bm, matrix=mat, verts=verts)

    vert_set = set(verts)
    faces = [f for f in bm.faces if all(v in vert_set for v in f.verts)]
    for f in faces:
        f.material_index = mat_idx
        f.smooth = smooth
        f.normal_update()
        if uv_rect:
            assign_face_uv(f, uv_layer, uv_rect)
        elif world_tile:
            assign_world_uv(f, uv_layer, world_tile[0], world_tile[1])
    return faces


def add_snow_pillow(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    cz_base: float,
    sx: float,
    sy: float,
    thickness: float,
    mat_idx: int,
    nx: int = 6,
    ny: int = 6,
    seed: int = 1,
    skirt_drop: float = 0.0,
) -> None:
    """Create a smooth, organic wind-carved FBM snow drift / pillow sitting naturally at z = cz_base."""
    uv_layer = bm.loops.layers.uv.verify()
    rng = random.Random(seed)
    p1, p2, p3 = rng.uniform(0, 6.28), rng.uniform(0, 6.28), rng.uniform(0, 6.28)
    grid: list[list[bmesh.types.BMVert]] = []
    for iy in range(ny + 1):
        row = []
        ty = iy / ny
        y = cy + (ty - 0.5) * sy
        edge_y = math.sin(ty * math.pi)
        for ix in range(nx + 1):
            tx = ix / nx
            x = cx + (tx - 0.5) * sx
            edge_x = math.sin(tx * math.pi)
            # Smooth bell-curve falloff so perimeter blends tangentially into snow ground
            dome = (edge_x * edge_y) ** 0.85
            # Multi-octave smooth wind ripples instead of spiky per-vertex random jitter
            fbm = (
                0.55 * math.sin(tx * 4.7 + ty * 3.1 + p1)
                + 0.30 * math.cos(tx * 8.9 - ty * 6.4 + p2)
                + 0.15 * math.sin(tx * 14.2 + ty * 11.7 + p3)
            )
            wobble = 0.88 + 0.28 * fbm
            z = cz_base + (thickness * dome * wobble if dome > 0.004 else -skirt_drop)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for iy in range(ny):
        for ix in range(nx):
            f = bm.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
            f.material_index = mat_idx
            f.smooth = True
            f.normal_update()
            if f.normal.z < 0.0:
                f.normal_flip()
            for loop in f.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (co.x * 0.45, co.y * 0.45)


def add_loft(
    bm: bmesh.types.BMesh,
    rings: Sequence[Sequence[tuple[float, float, float]]],
    mat_idx: int = 0,
    cap_start: bool = True,
    cap_end: bool = True,
    smooth: bool = True,
    uv_rect: tuple[float, float, float, float] | None = None,
) -> list[bmesh.types.BMFace]:
    """Loft a closed mesh through an ordered list of equal-length 3D vertex rings."""
    uv_layer = bm.loops.layers.uv.verify()
    v_rings = [[bm.verts.new(p) for p in ring] for ring in rings]
    n_rings = len(v_rings)
    n_pts = len(v_rings[0])
    faces: list[bmesh.types.BMFace] = []
    u0, v0, u1, v1 = uv_rect if uv_rect else (0.0, 0.0, 1.0, 1.0)

    for r in range(n_rings - 1):
        t0 = r / max(1, n_rings - 1)
        t1 = (r + 1) / max(1, n_rings - 1)
        for i in range(n_pts):
            j = (i + 1) % n_pts
            f = bm.faces.new((v_rings[r][i], v_rings[r][j], v_rings[r + 1][j], v_rings[r + 1][i]))
            f.material_index = mat_idx
            f.smooth = smooth
            s0 = i / n_pts
            s1 = (i + 1) / n_pts
            for loop, (lu, lv) in zip(
                f.loops,
                [(s0, t0), (s1, t0), (s1, t1), (s0, t1)],
            ):
                loop[uv_layer].uv = (u0 + lu * (u1 - u0), v0 + lv * (v1 - v0))
            faces.append(f)

    if cap_start:
        f = bm.faces.new(list(reversed(v_rings[0])))
        f.material_index = mat_idx
        f.smooth = False
        f.normal_update()
        assign_face_uv(f, uv_layer, uv_rect or (0.0, 0.0, 1.0, 1.0))
        faces.append(f)
    if cap_end:
        f = bm.faces.new(v_rings[-1])
        f.material_index = mat_idx
        f.smooth = False
        f.normal_update()
        assign_face_uv(f, uv_layer, uv_rect or (0.0, 0.0, 1.0, 1.0))
        faces.append(f)
    return faces


def finalize_mesh(
    name: str,
    bm: bmesh.types.BMesh,
    materials: Sequence[bpy.types.Material],
    location: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    open_up = name.endswith(("_Snow", "_Rim", "_Wet", "_Slush"))
    if not open_up and not name.endswith(("_Canopy", "_Boughs", "_Twigs")):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else:
        for f in bm.faces:
            f.normal_update()
            if open_up and f.normal.z < 0.0:
                f.normal_flip()
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in materials:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    bpy.context.collection.objects.link(obj)
    return obj


def export_glb(filename: str) -> Path:
    out_path = OUT_DIR / filename
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=84,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
    )
    size_kb = out_path.stat().st_size / 1024.0
    print(f"Exported {out_path} ({size_kb:.1f} KB)")
    return out_path
