"""Build the Laser sailor's PFD in Blender. assets/laser-model.js builds the boat itself.

blender -b -t 2 --python scripts/prepare-laser.py -- /tmp/tack-laser.blend
The .blend path is optional. Export also writes the embedded GLB used by TACK.
"""
import base64
import math
from pathlib import Path
import sys
import tempfile

import bpy

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)


def finish(name, hex_color, roughness, metallic=0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    srgb = [int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    rgb = [value / 12.92 if value < .04045 else ((value + .055) / 1.055) ** 2.4 for value in srgb]
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    material.diffuse_color = (*rgb, 1)
    return material


alloy = finish("Anodised fittings", "a8b8b7", .42, .55)
webbing = finish("Vest edging", "233944", .88)
vest_shell = finish("Vest shell", "a94123", .89)
vest_foam = finish("Vest foam", "ea782d", .87)
zipper = finish("Zip and binding", "273239", .81)
patch = finish("Reflective tabs", "c9d9d3", .54)


def mesh(name, vertices, faces, materials, surface=None, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata([(x, -z, y) for x, y, z in vertices], [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    for material in materials:
        data.materials.append(material)
    for face in data.polygons:
        face.use_smooth = smooth
        if surface:
            face.material_index = surface[face.index]
    uv = data.uv_layers.new()
    for face in data.polygons:
        for corner in face.loop_indices:
            x, y, z = vertices[data.loops[corner].vertex_index]
            uv.data[corner].uv = (x * 1.1, (z + .22 * y) * 1.1)
    return obj


def strip(faces, offset, width, closed=False, invert=False):
    for col in range(width if closed else width - 1):
        next_col = (col + 1) % width
        face = (offset + col, offset + next_col, offset + next_col + width, offset + col + width)
        faces.append(face[::-1] if invert else face)


def box(name, location, dimensions, material, bevel=.009):
    x, y, z = location
    w, h, d = dimensions
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, -z, y))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    modifier = obj.modifiers.new("Soft edge", "BEVEL")
    modifier.width = bevel
    modifier.segments = 2
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    modifier = obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj


def oval(name, position, radii, material):
    x, y, z = position
    w, h, d = radii
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=7, location=(x, -z, y))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def combine(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return obj


def build_vest():
    # Local origin is the midpoint of the hip-to-chest segment. Y is scaled
    # by that segment's length in Three.js. The underlayer fills the armholes.
    sections = [(-.49, .083, .061), (-.39, .154, .093), (-.16, .174, .108),
                (.12, .193, .119), (.29, .187, .113), (.45, .127, .083), (.53, .083, .062)]
    count = 24
    vertices = [(w * math.cos(i * math.tau / count), y, d * math.sin(i * math.tau / count))
                for y, w, d in sections for i in range(count)]
    faces = [tuple(range(count))]
    assignment = [0]
    for row in range(len(sections) - 1):
        strip(faces, row * count, count, closed=True, invert=True)
        assignment.extend([0 if row in (0, 5) else 1] * count)
    faces.append(tuple(reversed(range(len(vertices) - count, len(vertices)))))
    assignment.append(0)
    shell = mesh("PFD underlayer", vertices, faces, [webbing, vest_shell], assignment)
    objects = [shell]
    for side in (-1, 1):
        objects.append(oval("Front foam", (side * .090, .006, .094), (.092, .39, .057), vest_foam))
        objects.append(oval("Shoulder panel", (side * .10, .316, .041), (.046, .184, .071), vest_foam))
        objects.append(oval("Side foam", (side * .145, -.19, 0), (.045, .15, .102), vest_shell))
        objects.append(box("Reflective tab", (side * .102, .195, .14), (.062, .076, .012), patch, .006))
    objects.append(oval("Back foam panel", (0, .048, -.076), (.156, .43, .064), vest_foam))
    objects.append(box("Centre zip", (0, -.001, .13), (.017, .68, .035), zipper))
    objects.append(box("Zip pull", (.012, .253, .151), (.013, .049, .007), alloy, .003))
    return combine("Vest", objects)


build_vest()

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if args:
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[0]).resolve()))
with tempfile.TemporaryDirectory() as directory:
    glb = Path(directory) / "laser.glb"
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_yup=True,
                              export_animations=False, export_materials="EXPORT")
    data = glb.read_bytes()
    if args:
        Path(args[0]).with_suffix(".glb").write_bytes(data)
asset = ROOT / "assets" / "laser-detail.glb.js"
asset.write_text("// Original TACK art. Generated by scripts/prepare-laser.py.\n"
                 "globalThis.TackLaserGlb='" + base64.b64encode(data).decode("ascii") + "';\n")
print(f"Embedded {len(data):,} bytes of glTF in {asset.relative_to(ROOT)}")
