#!/usr/bin/env python3
"""
Headless Blender 5.1 Cycles AgX 3D Relief Baker for BUNKI · 青 (AO).
Harmonized with Claude Fable 5.2's Japanese woodblock / urushi lacquer aesthetic
and 15 canonical radical pigments.

Bakes 5 kanji (清, 晴, 情, 精, 静) — spine (青) and radical (氵, 日, 忄, 米, 争)
separately into 512x512 RGBA albedo + tangent-space normal + Z-depth maps.
"""
import json
import math
import os
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
SVG_DIR = os.path.join(SCRIPT_DIR, "kvg-svg")
OUT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "assets", "kanji3d"))
os.makedirs(OUT_DIR, exist_ok=True)

# Linear-space physically calibrated pigments harmonized with Bunki's canonical PIGMENT table:
# 氵 #2f8a9e, 日 #d4a019, 忄 #b23a55, 米 #d6c394, 争 #7c8b9e
RADICAL_STYLES = {
    "氵": {
        "base": (0.025, 0.245, 0.345, 1.0),
        "deep": (0.008, 0.095, 0.165, 1.0),
        "emit": (0.05, 0.38, 0.48, 1.0),
        "metallic": 0.18,
        "roughness": 0.14,
        "coat": 1.0,
        "tex": "water",
    },
    "日": {
        "base": (0.68, 0.34, 0.015, 1.0),
        "deep": (0.38, 0.16, 0.008, 1.0),
        "emit": (0.85, 0.48, 0.05, 1.0),
        "metallic": 0.88,
        "roughness": 0.22,
        "coat": 0.5,
        "tex": "gold",
    },
    "忄": {
        "base": (0.44, 0.036, 0.088, 1.0),
        "deep": (0.20, 0.010, 0.035, 1.0),
        "emit": (0.62, 0.07, 0.14, 1.0),
        "metallic": 0.22,
        "roughness": 0.20,
        "coat": 0.95,
        "tex": "lacquer",
    },
    "米": {
        "base": (0.64, 0.53, 0.32, 1.0),
        "deep": (0.40, 0.31, 0.17, 1.0),
        "emit": (0.72, 0.62, 0.40, 1.0),
        "metallic": 0.12,
        "roughness": 0.24,
        "coat": 0.85,
        "tex": "pearl",
    },
    "争": {
        "base": (0.18, 0.24, 0.32, 1.0),
        "deep": (0.07, 0.10, 0.15, 1.0),
        "emit": (0.24, 0.32, 0.44, 1.0),
        "metallic": 0.78,
        "roughness": 0.34,
        "coat": 0.25,
        "tex": "iron",
    },
}


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_albedo_material(name, is_radical=False, radical_char=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")

    if is_radical and radical_char in RADICAL_STYLES:
        st = RADICAL_STYLES[radical_char]
        bsdf.inputs["Metallic"].default_value = st["metallic"]
        bsdf.inputs["Roughness"].default_value = st["roughness"]
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = st["coat"]
            bsdf.inputs["Coat Roughness"].default_value = 0.08

        mix_c = nt.nodes.new("ShaderNodeMix")
        mix_c.data_type = "RGBA"
        mix_c.inputs[6].default_value = st["deep"]
        mix_c.inputs[7].default_value = st["base"]

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Distance"].default_value = 0.025

        if st["tex"] == "water":
            wave = nt.nodes.new("ShaderNodeTexWave")
            wave.wave_type = "RINGS"
            wave.inputs["Scale"].default_value = 14.0
            wave.inputs["Distortion"].default_value = 4.5
            wave.inputs["Detail"].default_value = 5.0
            bump.inputs["Strength"].default_value = 0.34
            nt.links.new(tex_coord.outputs["Object"], wave.inputs["Vector"])
            nt.links.new(wave.outputs["Fac"], mix_c.inputs[0])
            nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
        elif st["tex"] == "gold":
            vor = nt.nodes.new("ShaderNodeTexVoronoi")
            vor.inputs["Scale"].default_value = 26.0
            bump.inputs["Strength"].default_value = 0.24
            nt.links.new(tex_coord.outputs["Object"], vor.inputs["Vector"])
            nt.links.new(vor.outputs["Distance"], mix_c.inputs[0])
            nt.links.new(vor.outputs["Distance"], bump.inputs["Height"])
        elif st["tex"] == "pearl":
            wave = nt.nodes.new("ShaderNodeTexWave")
            wave.wave_type = "BANDS"
            wave.inputs["Scale"].default_value = 22.0
            wave.inputs["Distortion"].default_value = 5.0
            bump.inputs["Strength"].default_value = 0.18
            nt.links.new(tex_coord.outputs["Object"], wave.inputs["Vector"])
            nt.links.new(wave.outputs["Fac"], mix_c.inputs[0])
            nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
        elif st["tex"] == "iron":
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 52.0
            noise.inputs["Detail"].default_value = 8.0
            noise.inputs["Roughness"].default_value = 0.65
            bump.inputs["Strength"].default_value = 0.38
            nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
            nt.links.new(noise.outputs["Fac"], mix_c.inputs[0])
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        else:
            # Warm rose-crimson urushi lacquer with subtle silk grain
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 18.0
            noise.inputs["Detail"].default_value = 4.0
            bump.inputs["Strength"].default_value = 0.16
            nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
            nt.links.new(noise.outputs["Fac"], mix_c.inputs[0])
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])

        nt.links.new(mix_c.outputs[2], bsdf.inputs["Base Color"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        bsdf.inputs["Emission Color"].default_value = st["emit"]
        bsdf.inputs["Emission Strength"].default_value = 0.24
    else:
        # Shared 青 Sound Spine: Museum-grade deep Prussian-indigo urushi lacquer + delicate kintsugi gold flecks!
        bsdf.inputs["Metallic"].default_value = 0.34
        bsdf.inputs["Roughness"].default_value = 0.20
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 0.92
            bsdf.inputs["Coat Roughness"].default_value = 0.06

        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 16.0
        noise.inputs["Detail"].default_value = 6.0

        mix_lac = nt.nodes.new("ShaderNodeMix")
        mix_lac.data_type = "RGBA"
        mix_lac.inputs[6].default_value = (0.015, 0.048, 0.095, 1.0)  # deep ai-indigo urushi
        mix_lac.inputs[7].default_value = (0.042, 0.135, 0.235, 1.0)  # luminous Prussian indigo sheen

        # Fine gold-dust kintsugi flecks (makie gold powder!)
        vor = nt.nodes.new("ShaderNodeTexVoronoi")
        vor.inputs["Scale"].default_value = 42.0
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.0
        ramp.color_ramp.elements[0].color = (0.95, 0.72, 0.24, 1.0)
        ramp.color_ramp.elements[1].position = 0.11
        ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.14
        bump.inputs["Distance"].default_value = 0.018

        nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(tex_coord.outputs["Object"], vor.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], mix_lac.inputs[0])
        nt.links.new(mix_lac.outputs[2], bsdf.inputs["Base Color"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        nt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.45

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_normal_material(name):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    mul = nt.nodes.new("ShaderNodeVectorMath")
    mul.operation = "SCALE"
    mul.inputs["Scale"].default_value = 0.5
    add = nt.nodes.new("ShaderNodeVectorMath")
    add.operation = "ADD"
    add.inputs[1].default_value = (0.5, 0.5, 0.5)
    nt.links.new(geom.outputs["Normal"], mul.inputs[0])
    nt.links.new(mul.outputs["Vector"], add.inputs[0])
    nt.links.new(add.outputs["Vector"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_depth_material(name, z_min=-0.02, z_max=0.14):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.clamp = True
    mr.inputs["From Min"].default_value = z_min
    mr.inputs["From Max"].default_value = z_max
    mr.inputs["To Min"].default_value = 0.08
    mr.inputs["To Max"].default_value = 1.0
    comb = nt.nodes.new("ShaderNodeCombineColor")
    nt.links.new(geom.outputs["Position"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], comb.inputs["Red"])
    nt.links.new(mr.outputs["Result"], comb.inputs["Green"])
    nt.links.new(mr.outputs["Result"], comb.inputs["Blue"])
    nt.links.new(comb.outputs["Color"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def measure_svg_unit_scale():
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
    cam_data = bpy.data.cameras.new("OrthoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 1.24
    cam_obj = bpy.data.objects.new("OrthoCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, 0.0, 2.0)
    cam_obj.rotation_euler = (0.0, 0.0, 0.0)
    scene.camera = cam_obj

    if not is_raw_pass:
        # Warm Japanese studio lantern + soft skylight + subtle kintsugi gold rim (ZERO sci-fi cyan!)
        key_data = bpy.data.lights.new("WarmLantern", type="AREA")
        key_data.energy = 46.0
        key_data.size = 1.65
        key_data.color = (1.0, 0.94, 0.84)
        key_obj = bpy.data.objects.new("WarmLantern", key_data)
        scene.collection.objects.link(key_obj)
        key_obj.location = (-0.95, 0.95, 1.48)
        key_obj.rotation_euler = (math.radians(32), math.radians(-28), 0)

        rim_data = bpy.data.lights.new("GoldRim", type="AREA")
        rim_data.energy = 48.0
        rim_data.size = 1.2
        rim_data.color = (0.96, 0.78, 0.42)
        rim_obj = bpy.data.objects.new("GoldRim", rim_data)
        scene.collection.objects.link(rim_obj)
        rim_obj.location = (1.12, -0.25, 0.72)
        rim_obj.rotation_euler = (math.radians(-16), math.radians(54), 0)

        sky_data = bpy.data.lights.new("BlueHourFill", type="AREA")
        sky_data.energy = 24.0
        sky_data.size = 1.4
        sky_data.color = (0.45, 0.68, 0.92)
        sky_obj = bpy.data.objects.new("BlueHourFill", sky_data)
        scene.collection.objects.link(sky_obj)
        sky_obj.location = (-0.35, -1.05, 0.65)
        sky_obj.rotation_euler = (math.radians(-40), math.radians(-12), 0)


def configure_render(scene, width=512, height=512, is_raw_pass=False):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 8 if is_raw_pass else 32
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
        scene.view_settings.exposure = -0.10

    world = bpy.data.worlds.new("LacquerWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.018, 0.032, 0.058, 1.0)
        bg.inputs[1].default_value = 0.0 if is_raw_pass else 0.42
    scene.world = world


def bake_layer(svg_path, out_prefix, is_radical, svg_unit_scale, radical_char=None):
    reset_scene()
    scene = bpy.context.scene

    before = set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=svg_path)
    objs = [o for o in bpy.data.objects if o not in before and o.type == "CURVE"]
    if not objs:
        raise RuntimeError(f"No curves imported from {svg_path}")

    norm_scale = 0.01 / svg_unit_scale
    z_lift = 0.044 if is_radical else 0.0
    extrude_h = 0.034 if is_radical else 0.028
    bevel_d = 0.028 if is_radical else 0.023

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

    # Pass 1: Albedo
    albedo_mat = make_albedo_material("AlbedoMat", is_radical=is_radical, radical_char=radical_char)
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(albedo_mat)
    setup_camera_and_lights(scene, is_raw_pass=False)
    configure_render(scene, 512, 512, is_raw_pass=False)
    scene.render.filepath = f"{out_prefix}_albedo.png"
    bpy.ops.render.render(write_still=True)

    # Pass 2: True 3D Normal Map
    normal_mat = make_normal_material("NormalMat")
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(normal_mat)
    configure_render(scene, 512, 512, is_raw_pass=True)
    scene.render.filepath = f"{out_prefix}_normal.png"
    bpy.ops.render.render(write_still=True)

    # Pass 3: True 3D Depth Map
    depth_mat = make_depth_material("DepthMat", z_min=-0.02, z_max=0.14)
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(depth_mat)
    scene.render.filepath = f"{out_prefix}_depth.png"
    bpy.ops.render.render(write_still=True)


def main():
    reset_scene()
    svg_unit_scale = measure_svg_unit_scale()
    print(f"[bake-ao-relief] calibrated svg_unit_scale = {svg_unit_scale:.8f}")

    with open(os.path.join(SVG_DIR, "manifest.json"), "r", encoding="utf-8") as f:
        manifest = json.load(f)

    for entry in manifest:
        slug = entry["slug"]
        rad = entry["radical"]
        print(f"[bake-ao-relief] baking {entry['ch']} ({slug}): spine (青) + radical ({rad}, {entry['rad_side']})...")
        bake_layer(
            os.path.join(SVG_DIR, f"{slug}_spine.svg"),
            os.path.join(OUT_DIR, f"{slug}_spine"),
            is_radical=False,
            svg_unit_scale=svg_unit_scale,
        )
        bake_layer(
            os.path.join(SVG_DIR, f"{slug}_rad.svg"),
            os.path.join(OUT_DIR, f"{slug}_rad"),
            is_radical=True,
            svg_unit_scale=svg_unit_scale,
            radical_char=rad,
        )

    print("[bake-ao-relief] ALL 5 青-FAMILY 3D RELIEF PACKS BAKED!")


if __name__ == "__main__":
    main()
