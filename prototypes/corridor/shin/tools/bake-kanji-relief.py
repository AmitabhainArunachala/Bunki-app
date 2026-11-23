#!/usr/bin/env python3
"""
Headless Blender 5.1 3D Architectural Kanji Relief Baker for BUNKI · 深 (SHIN).
Imports exact KanjiVG SVG stroke curves (spine & radical separately), extrudes
them into beveled 3D architectural monuments, and renders orthographic:
  - albedo.png (RGBA Cycles/EEVEE base shading + subtle architectural highlights)
  - normal.png (RGBA true 3D tangent-space normal map from real geometry normals)
  - depth.png  (RGBA normalized Z-height map for WebGL2 Parallax Occlusion Mapping)
"""
import json
import math
import os
import sys
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
SVG_DIR = os.path.join(SCRIPT_DIR, "kvg-svg")
OUT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "assets", "kanji3d"))
os.makedirs(OUT_DIR, exist_ok=True)

RADICAL_COLORS = {
    "糸": (0.58, 0.014, 0.012, 1.0),  # Deep rich crimson braided silk
    "言": (0.56, 0.27, 0.022, 1.0),   # Burnished temple gold-bronze
    "耳": (0.025, 0.34, 0.56, 1.0),   # Deep resonant cerulean steel
}
SPINE_COLOR = (0.028, 0.072, 0.145, 1.0)  # Deep architectural obsidian-indigo steel
SPINE_RIM_COLOR = (0.14, 0.65, 0.88, 1.0)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_albedo_material(name, base_rgba, is_radical=False, radical_char=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.28 if radical_char == "糸" else (0.76 if is_radical else 0.86)
    bsdf.inputs["Roughness"].default_value = 0.36 if radical_char == "糸" else (0.24 if is_radical else 0.26)

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")

    # Material-specific physical micro-texture:
    # - 糸: diagonal braided silk cord wave texture!
    # - Spine: architectural brick/window panel texture + warm glowing amber specks!
    if radical_char == "糸":
        wave = nt.nodes.new("ShaderNodeTexWave")
        wave.wave_type = "BANDS"
        wave.bands_direction = "DIAGONAL"
        wave.wave_profile = "SIN"
        wave.inputs["Scale"].default_value = 34.0
        wave.inputs["Distortion"].default_value = 3.2
        wave.inputs["Detail"].default_value = 4.0

        mix_c = nt.nodes.new("ShaderNodeMix")
        mix_c.data_type = "RGBA"
        mix_c.inputs[6].default_value = (0.28, 0.005, 0.008, 1.0)  # dark braided crease
        mix_c.inputs[7].default_value = (0.85, 0.032, 0.022, 1.0)  # rich crimson fiber ridge

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.45
        bump.inputs["Distance"].default_value = 0.03

        nt.links.new(tex_coord.outputs["Object"], wave.inputs["Vector"])
        nt.links.new(wave.outputs["Fac"], mix_c.inputs[0])
        nt.links.new(mix_c.outputs[2], bsdf.inputs["Base Color"])
        nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        # Subtle glowing crimson inner tension
        bsdf.inputs["Emission Color"].default_value = (0.75, 0.03, 0.02, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.22
    elif is_radical:
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 42.0
        noise.inputs["Detail"].default_value = 6.0
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.22
        bump.inputs["Distance"].default_value = 0.02

        bsdf.inputs["Base Color"].default_value = base_rgba
        nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        bsdf.inputs["Emission Color"].default_value = (base_rgba[0] * 0.7, base_rgba[1] * 0.7, base_rgba[2] * 0.7, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.18
    else:
        # Riveted blue-hour architectural steel with subtle brick panel lines & warm amber window glints!
        brick = nt.nodes.new("ShaderNodeTexBrick")
        brick.inputs["Scale"].default_value = 18.0
        brick.inputs["Mortar Size"].default_value = 0.04
        brick.inputs["Color1"].default_value = (0.022, 0.055, 0.115, 1.0)
        brick.inputs["Color2"].default_value = (0.042, 0.095, 0.185, 1.0)
        brick.inputs["Mortar"].default_value = (0.010, 0.024, 0.052, 1.0)

        # Tiny architectural amber window dots inside steel ribs
        vor = nt.nodes.new("ShaderNodeTexVoronoi")
        vor.inputs["Scale"].default_value = 28.0
        ramp_win = nt.nodes.new("ShaderNodeValToRGB")
        ramp_win.color_ramp.elements[0].position = 0.0
        ramp_win.color_ramp.elements[0].color = (1.0, 0.62, 0.16, 1.0)
        ramp_win.color_ramp.elements[1].position = 0.14
        ramp_win.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.28
        bump.inputs["Distance"].default_value = 0.02

        nt.links.new(tex_coord.outputs["Object"], brick.inputs["Vector"])
        nt.links.new(tex_coord.outputs["Object"], vor.inputs["Vector"])
        nt.links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(brick.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        nt.links.new(vor.outputs["Distance"], ramp_win.inputs["Fac"])
        nt.links.new(ramp_win.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.85

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_normal_material(name):
    """Encodes true 3D view/tangent-space normals into RGB: (N*0.5 + 0.5)."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    vmath_mul = nt.nodes.new("ShaderNodeVectorMath")
    vmath_mul.operation = "SCALE"
    vmath_mul.inputs["Scale"].default_value = 0.5
    vmath_add = nt.nodes.new("ShaderNodeVectorMath")
    vmath_add.operation = "ADD"
    vmath_add.inputs[1].default_value = (0.5, 0.5, 0.5)

    nt.links.new(geom.outputs["Normal"], vmath_mul.inputs[0])
    nt.links.new(vmath_mul.outputs["Vector"], vmath_add.inputs[0])
    nt.links.new(vmath_add.outputs["Vector"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_depth_material(name, z_min=0.0, z_max=0.14):
    """Encodes real world Z height into clean 0..1 grayscale for WebGL2 POM."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    map_r = nt.nodes.new("ShaderNodeMapRange")
    map_r.clamp = True
    map_r.inputs["From Min"].default_value = z_min
    map_r.inputs["From Max"].default_value = z_max
    map_r.inputs["To Min"].default_value = 0.08
    map_r.inputs["To Max"].default_value = 1.0

    comb = nt.nodes.new("ShaderNodeCombineColor")
    nt.links.new(geom.outputs["Position"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], map_r.inputs["Value"])
    nt.links.new(map_r.outputs["Result"], comb.inputs["Red"])
    nt.links.new(map_r.outputs["Result"], comb.inputs["Green"])
    nt.links.new(map_r.outputs["Result"], comb.inputs["Blue"])
    nt.links.new(comb.outputs["Color"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def import_kanji_svg_as_relief(svg_path, is_radical=False):
    before = set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=svg_path)
    new_objs = [o for o in bpy.data.objects if o not in before and o.type == "CURVE"]

    # Blender SVG importer maps SVG pixels at ~0.000282222 m/px (90dpi -> 0.000282222, or 1/3543.307)
    # Wait: normalize using exact known SVG bounding box (109x109 viewBox -> 1.09 x 1.09 Blender units!)
    # Inspect actual SVG import scale by placing a reference box or reading curve scale!
    # Actually Blender SVG import places (0,0) at origin and Y downward (-Y), with scale factor s = 0.0002822222...
    # Let's compute exact import scale using a dummy 109x109 SVG coordinate check once!
    return new_objs


def measure_svg_unit_scale():
    """Measure exact meters-per-SVG-unit used by this Blender 5.1 build."""
    tmp_svg = os.path.join(SVG_DIR, "_calib.svg")
    with open(tmp_svg, "w", encoding="utf-8") as f:
        f.write(
            '<svg xmlns="http://www.w3.org/2000/svg" width="109" height="109" viewBox="0 0 109 109">'
            '<path d="M 0,0 L 109,0 L 109,109 L 0,109" fill="none" stroke="#000"/>'
            "</svg>"
        )
    before = set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=tmp_svg)
    new_objs = [o for o in bpy.data.objects if o not in before]
    max_x = 0.0
    for o in new_objs:
        for v in o.bound_box:
            w = o.matrix_world @ Vector(v)
            max_x = max(max_x, abs(w.x))
    for o in new_objs:
        bpy.data.objects.remove(o, do_unlink=True)
    os.remove(tmp_svg)
    return max_x / 109.0 if max_x > 1e-9 else 0.000282222


def setup_camera_and_lights(scene, is_raw_pass=False):
    # Camera centered strictly on the canonical 0..109 box mapped to [-0.545..+0.545]
    cam_data = bpy.data.cameras.new("OrthoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 1.24  # slight generous margin around 1.09 so bevel glow never clips!
    cam_obj = bpy.data.objects.new("OrthoCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, 0.0, 2.0)
    cam_obj.rotation_euler = (0.0, 0.0, 0.0)
    scene.camera = cam_obj

    if not is_raw_pass:
        # Three-point architectural blue-hour studio lighting (calibrated for AgX — rich darks, crisp rim!)
        key_data = bpy.data.lights.new("KeyLight", type="AREA")
        key_data.energy = 42.0
        key_data.size = 1.6
        key_data.color = (1.0, 0.95, 0.88)
        key_obj = bpy.data.objects.new("KeyLight", key_data)
        scene.collection.objects.link(key_obj)
        key_obj.location = (-0.9, 0.95, 1.45)
        key_obj.rotation_euler = (math.radians(32), math.radians(-28), 0)

        rim_data = bpy.data.lights.new("CyanRim", type="AREA")
        rim_data.energy = 55.0
        rim_data.size = 1.1
        rim_data.color = (0.22, 0.90, 1.0)
        rim_obj = bpy.data.objects.new("CyanRim", rim_data)
        scene.collection.objects.link(rim_obj)
        rim_obj.location = (1.15, -0.25, 0.65)
        rim_obj.rotation_euler = (math.radians(-16), math.radians(56), 0)

        warm_data = bpy.data.lights.new("AmberFill", type="AREA")
        warm_data.energy = 18.0
        warm_data.size = 1.0
        warm_data.color = (1.0, 0.65, 0.24)
        warm_obj = bpy.data.objects.new("AmberFill", warm_data)
        scene.collection.objects.link(warm_obj)
        warm_obj.location = (-0.45, -1.0, 0.55)
        warm_obj.rotation_euler = (math.radians(-42), math.radians(-15), 0)


def configure_render(scene, width=512, height=512, is_raw_pass=False):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 8 if is_raw_pass else 36
    scene.cycles.use_denoising = not is_raw_pass
    scene.cycles.max_bounces = 1 if is_raw_pass else 4
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"

    if is_raw_pass:
        scene.view_settings.view_transform = "Raw"
        scene.view_settings.look = "None"
        scene.view_settings.exposure = 0.0
    else:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
        scene.view_settings.exposure = -0.15

    world = bpy.data.worlds.new("StudioWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.015, 0.032, 0.068, 1.0)
        bg.inputs[1].default_value = 0.0 if is_raw_pass else 0.35
    scene.world = world


def bake_layer(svg_path, out_prefix, base_rgba, is_radical, svg_unit_scale, radical_char=None):
    reset_scene()
    scene = bpy.context.scene

    objs = import_kanji_svg_as_relief(svg_path, is_radical=is_radical)
    if not objs:
        raise RuntimeError(f"No curves imported from {svg_path}")

    norm_scale = 0.01 / svg_unit_scale
    z_lift = 0.044 if is_radical else 0.0
    extrude_h = 0.034 if is_radical else 0.028
    bevel_d = 0.029 if is_radical else 0.023

    for idx, obj in enumerate(objs):
        curve = obj.data
        curve.dimensions = "3D"
        curve.fill_mode = "FULL"
        curve.resolution_u = 18
        curve.bevel_resolution = 8
        curve.bevel_depth = bevel_d / norm_scale
        curve.extrude = extrude_h / norm_scale
        curve.use_fill_caps = True

        obj.scale = (norm_scale, norm_scale, norm_scale)
        obj.location = (-0.545, -0.545, z_lift + idx * 0.0008)

    bpy.context.view_layer.update()
    xs, ys = [], []
    for o in objs:
        for v in o.bound_box:
            w = o.matrix_world @ Vector(v)
            xs.append(w.x)
            ys.append(w.y)
    print(f"  bounds {os.path.basename(svg_path)}: x=[{min(xs):.3f},{max(xs):.3f}] y=[{min(ys):.3f},{max(ys):.3f}]")

    # Pass 1: Albedo (Studio Cycles AgX render)
    albedo_mat = make_albedo_material("AlbedoMat", base_rgba, is_radical=is_radical, radical_char=radical_char)
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(albedo_mat)
    setup_camera_and_lights(scene, is_raw_pass=False)
    configure_render(scene, 512, 512, is_raw_pass=False)
    scene.render.filepath = f"{out_prefix}_albedo.png"
    bpy.ops.render.render(write_still=True)

    # Pass 2: True 3D Normal Map (Raw linear normals)
    normal_mat = make_normal_material("NormalMat")
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(normal_mat)
    configure_render(scene, 512, 512, is_raw_pass=True)
    scene.render.filepath = f"{out_prefix}_normal.png"
    bpy.ops.render.render(write_still=True)

    # Pass 3: True 3D Depth Map (Normalized Z-height for POM)
    depth_mat = make_depth_material("DepthMat", z_min=-0.02, z_max=0.14)
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(depth_mat)
    scene.render.filepath = f"{out_prefix}_depth.png"
    bpy.ops.render.render(write_still=True)


def main():
    reset_scene()
    svg_unit_scale = measure_svg_unit_scale()
    print(f"[bake-kanji-relief] calibrated svg_unit_scale = {svg_unit_scale:.8f}")

    with open(os.path.join(SVG_DIR, "manifest.json"), "r", encoding="utf-8") as f:
        manifest = json.load(f)

    for entry in manifest:
        slug = entry["slug"]
        rad = entry["radical"]
        rad_rgba = RADICAL_COLORS.get(rad, (0.98, 0.14, 0.11, 1.0))

        print(f"[bake-kanji-relief] baking {entry['ch']} ({slug}) spine + radical ({rad})...")
        bake_layer(
            os.path.join(SVG_DIR, f"{slug}_spine.svg"),
            os.path.join(OUT_DIR, f"{slug}_spine"),
            SPINE_COLOR,
            is_radical=False,
            svg_unit_scale=svg_unit_scale,
        )
        bake_layer(
            os.path.join(SVG_DIR, f"{slug}_rad.svg"),
            os.path.join(OUT_DIR, f"{slug}_rad"),
            rad_rgba,
            is_radical=True,
            svg_unit_scale=svg_unit_scale,
            radical_char=rad,
        )

    print("[bake-kanji-relief] ALL 3D KANJI RELIEF PACKS BAKED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
