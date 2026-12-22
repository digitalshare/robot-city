import bpy as b

from pathlib import Path

root = Path(__file__).resolve().parents[1] / "src" / "assets"
b.ops.wm.read_factory_settings(use_empty=True)
s = b.context.scene


def mat(name, color, metal=0.1, rough=0.3, emit=0):
    m = b.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"].inputs
    p["Base Color"].default_value = (*color, 1)
    p["Metallic"].default_value = metal
    p["Roughness"].default_value = rough
    p["Emission Color"].default_value = (*color, 1)
    p["Emission Strength"].default_value = emit
    return m


blue = mat("Marine enamel", (0.016, 0.32, 0.72), 0.38, 0.22)
white = mat("Porcelain", (0.85, 0.88, 0.94))
black = mat("Graphite", (0.01, 0.018, 0.032), 0.25, 0.42)
metal = mat("Titanium", (0.32, 0.4, 0.52), 0.88, 0.25)
light = mat("Cyan LED", (0.01, 0.76, 1), emit=4)


def part(pos, size, m, r=0.01, kind="box"):
    if kind == "box":
        b.ops.mesh.primitive_cube_add(size=1, location=pos)
    elif kind == "ball":
        b.ops.mesh.primitive_uv_sphere_add(
            segments=16, ring_count=10, radius=0.5, location=pos
        )
    else:
        b.ops.mesh.primitive_cylinder_add(
            vertices=16, radius=0.5, depth=1, location=pos
        )
    o = b.context.object
    o.dimensions = size
    b.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(m)
    if r:
        mod = o.modifiers.new("Edge radius", "BEVEL")
        mod.width = r
        mod.segments = 2
        b.ops.object.modifier_apply(modifier=mod.name)
    return o


part((0, 0, 0.16), (0.5, 0.36, 0.08), metal, 0.024)
part((0, 0, 0.44), (0.42, 0.3, 0.49), blue, 0.055)
part((0, 0, 0.69), (0.24, 0.21, 0.05), black)
part((0, 0, 0.815), (0.32, 0.27, 0.227), white, 0.048)
part((0, -0.129, 0.82), (0.275, 0.04, 0.128), black, 0.019)
part((0, -0.15, 0.82), (0.208, 0.014, 0.048), light, 0.006)
part((0, 0, 1.02), (0.026, 0.026, 0.2), metal, 0.002, "tube")
part((0, 0, 1.14), (0.09,) * 3, light, 0, "ball")
part((0, -0.152, 0.45), (0.31, 0.015, 0.29), black, 0.007)
part((0, -0.162, 0.45), (0.298, 0.014, 0.278), blue, 0.006)
for i in range(5):
    part((0, -0.171, 0.37 + i * 0.022), (0.17, 0.009, 0.012), black, 0.004)
# Rear battery pack, cooling fins, running lights and status strip.
part((0, 0.152, 0.45), (0.33, 0.05, 0.32), black, 0.023)
part((0, 0.18, 0.45), (0.29, 0.023, 0.27), metal, 0.011)
for i in range(5):
    part((0, 0.193, 0.39 + i * 0.024), (0.21, 0.012, 0.014), black, 0.004)
for x in (-0.105, 0.105):
    part((x, 0.194, 0.55), (0.061, 0.013, 0.021), light, 0.005)
part((0, 0.134, 0.82), (0.21, 0.018, 0.05), black, 0.008)
for x in (-0.06, 0, 0.06):
    part((x, 0.145, 0.82), (0.045, 0.007, 0.018), light, 0.003)
wheels = []
for x in [-0.18, 0.18]:
    part((x, 0, 0.085), (0.138, 0.45, 0.16), black, 0.065)
    for j in range(11):
        part((x, (j - 5) * 0.033, 0.012), (0.143, 0.019, 0.024), black, 0.004)
    for y in [-0.125, 0, 0.125]:
        parts = []
        for d, r, m in [
            (0.25, 0.112, metal),
            (0.263, 0.065, black),
            (0.27, 0.028, blue),
        ]:
            o = part(
                (d * (1 if x > 0 else -1), y, 0.085), (r, r, 0.016), m, 0.004, "tube"
            )
            o.rotation_euler.y = 1.570796
            parts.append(o)

        # An offset hub marker makes wheel rotation visible from the side.
        marker = part(
            (0.274 * (1 if x > 0 else -1), y + 0.021, 0.085),
            (0.006, 0.009, 0.009),
            white,
            0.002,
        )
        parts.append(marker)
        b.ops.object.select_all(action="DESELECT")
        for p in parts:
            p.select_set(True)
        b.ops.object.join()
        marker.name = "WheelLeft" if x < 0 else "WheelRight"
        s.cursor.location = (x, y, 0.085)
        b.ops.object.origin_set(type="ORIGIN_CURSOR")
        wheels.append(marker)
b.ops.object.select_all(action="SELECT")
for o in wheels:
    o.select_set(False)
b.context.view_layer.objects.active = b.context.selected_objects[0]
b.ops.object.join()
bot = b.context.object
bot.name = "Citizen"
s.cursor.location = (0, 0, 0)
b.ops.object.origin_set(type="ORIGIN_CURSOR")
b.ops.export_scene.gltf(filepath=str(root / "Citizen.glb"))
