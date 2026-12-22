"""Run blender -b -t 2 -P scripts/build-transit.py from the repository root."""
import bpy
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
materials = {}
for name, color in dict(paint=(.025,.35,.55), ivory=(.91,.94,.92), graphite=(.02,.032,.05),
                        glass=(.025,.095,.16), red=(.95,.018,.04), light=(.8,.98,1),
                        mint=(.03,.9,.56), steel=(.35,.42,.46)).items():
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = .14 if name == 'glass' else .31
    shader.inputs['Metallic'].default_value = .55 if name in ('paint','steel') else .1
    if name in ('light', 'mint', 'red'):
        shader.inputs['Emission Color'].default_value = (*color, 1)
        shader.inputs['Emission Strength'].default_value = 1.3
    materials[name] = mat


def part(mat, x, z, y, width, length, height, bevel=.04):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, -z, y))
    obj = bpy.context.object
    obj.dimensions = (width, length, height)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(materials[mat])
    mod = obj.modifiers.new('radius', 'BEVEL')
    mod.width = bevel
    mod.segments = 3
    bpy.ops.object.modifier_apply(modifier=mod.name)
    parts.append(obj)


for kind, length, h in [('Bus', 6, 2.45), ('Car', 3.8, 1.43), ('Rescue', 4.6, 2.2)]:
    parts = []
    bus, car = kind == 'Bus', kind == 'Car'
    color = 'paint' if car or bus else 'ivory'
    half = length/2
    part('graphite', 0, 0, .48, 1.8, length, .29, .12)
    part(color, 0, 0, .86, 1.86, length, .72, .16)
    part('glass', 0, -.21 if car else 0, (h+1)/2, 1.65 if car else 1.79,
         2.42 if car else length-.09, h-1, .2)
    part(color if car else 'ivory', 0, -.21 if car else 0, h, 1.57 if car else 1.84,
         2.1 if car else length, .16, .075)
    part('graphite', 0, half, .71, .85, .04, .22)
    for s in (-1, 1):
        part('light', .62*s, half, .92, .46, .06, .14)
        part('red', .62*s, -half, .95, .48, .06, .18)
        part('steel', .925*s, 0, .6, .025, length-.36, .05)
        if bus:
            for z in (-2.6, -1.4, -.2, 1, 2.33):
                part('graphite', .89*s, z, 1.78, .04, .09, 1.21)
            part('mint', .93*s, 0, 1, .045, 5.6, .09)
            part('graphite', .92*s, 1.9, 1.44, .045, .88, 1.8)
            part('glass', .95*s, 1.9, 1.51, .035, .7, 1.47)
        elif car:
            part('graphite', .82*s, -.28, 1.27, .03, .11, .35)
        else:
            part('ivory', .89*s, -.63, 1.67, .09, 3.16, 1.08)
            part('red', .94*s, -.65, 1.67, .035, .78, .22)
            part('red', .94*s, -.65, 1.67, .035, .22, .78)
            part('red', .93*s, 0, .97, .05, 4.2, .15)
    if bus:
        part('mint', 0, half, 2.18, 1.26, .045, .16)
        part('steel', 0, -.5, h+.16, 1.36, 2.5, .22)
        for z in range(6):
            part('graphite', 0, -1.38+z*.35, h+.28, 1.1, .1, .025)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    parts[0].name = kind

bpy.ops.export_scene.gltf(filepath=str(Path.cwd()/'src/assets/Transit.glb'), export_format='GLB')
