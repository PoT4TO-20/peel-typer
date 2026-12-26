"""Peel Typer's pictures: a kitchen corner of the cave, and the potato on its board that loses its
skin stroke by stroke. Same tools and scans as the site's cave pictures (render/lib.py, render/README.md):
  blender -b --factory-startup -P games-src/peel-typer/art/kitchen.py -- lib=render assets=<assets> out=<out> spp=110
  … peel=1   the board with the potato instead: 13 see-through pictures, cut from the same view
"""
import os, sys
_o = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:] if '=' in a)
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.abspath(_o.get('lib', 'render')))
from lib import *

sc = reset()
tick('')
R = random.Random(8)
PEEL = opt.get('peel') == '1'
TOP = 1.0  # the worktop's height
STROKES = 12


def planks(name, scale, tint, rough_=0.62):
    n = Nodes(name)
    co, m = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping')
    m.inputs['Scale'].default_value = (scale,) * 3
    n.link(co.outputs['Object'], m.inputs[0])

    def tex(kind, colour=False):
        t = n.new('ShaderNodeTexImage', projection='BOX', projection_blend=0.2)
        t.image = image('weathered_brown_planks', kind, colour)
        n.link(m.outputs[0], t.inputs[0])
        return t.outputs[0]
    x = n.new('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
    x.inputs[0].default_value = 1
    n.link(tex('Diffuse', True), x.inputs[6])
    x.inputs[7].default_value = (*tint, 1)
    n.link(x.outputs[2], n.bsdf.inputs['Base Color'])
    n.set(Roughness=rough_)
    b = n.new('ShaderNodeBump')
    b.inputs['Distance'].default_value = 0.012
    n.link(tex('Displacement'), b.inputs['Height'])
    n.link(b.outputs[0], n.bsdf.inputs['Normal'])
    return n.mat


def plain(name, colour, rough_, metal=0.0, bump=0.0, scale=30):
    n = Nodes(name)
    n.set(Base_Color=(*colour, 1), Roughness=rough_, Metallic=metal)
    if bump:
        co, t, b = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeTexNoise'), n.new('ShaderNodeBump')
        t.inputs['Scale'].default_value, t.inputs['Detail'].default_value = scale, 6
        b.inputs['Distance'].default_value = bump
        n.link(co.outputs['Object'], t.inputs['Vector'])
        n.link(t.outputs[0], b.inputs['Height'])
        n.link(b.outputs[0], n.bsdf.inputs['Normal'])
    return n.mat


def box(loc, size, mat, rot=0.0, bevel=0.015):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=(0, 0, rot))
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    m = o.modifiers.new('b', 'BEVEL')
    m.width, m.segments = bevel, 3
    o.data.materials.append(mat)
    return o


def turned(loc, profile, mat, n=96):
    """something round: its outline (radius, height), from the bottom outside, up, and down the inside"""
    vs = [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z) for r, z in profile for i in range(n)]
    o = mesh('turned', vs, grid_faces(n, len(profile), True), mat)
    m = o.modifiers.new('s', 'SUBSURF')
    m.levels = m.render_levels = 2
    o.location = loc
    return o


wood = planks('worktop', 0.55, (0.95, 0.8, 0.66), 0.5)
shelfwood = planks('shelf', 0.9, (0.7, 0.55, 0.42))
copper = plain('copper', (0.86, 0.36, 0.16), 0.26, 1.0, 0.003, 9)
iron = plain('iron', (0.045, 0.042, 0.04), 0.5, 0.8, 0.004, 40)
clay = plain('clay', (0.36, 0.15, 0.07), 0.66, 0, 0.004, 24)
cream = plain('cream', (0.55, 0.42, 0.27), 0.42, 0, 0.002, 12)
skins = [potato_skin('skin a'), potato_skin('skin b', (0.5, 0.3, 0.12))]
kinds = [potato_mesh(i, skins) for i in range(7)]


def potato(x, y, z, s, turn):
    o = link(bpy.data.objects.new('potato', R.choice(kinds)))
    o.scale, o.location, o.rotation_euler = (s,) * 3, (x, y, z), turn
    return o


# ── the worktop, seen from the cook's side ──
if not PEEL:
    for y in (-1.33, -0.87, -0.41, 0.05, 0.51):
        box((R.uniform(-.1, .1), y, TOP - 0.05 + R.uniform(-.004, .004)), (9, 0.452, 0.1), wood)

if not PEEL:
    wall = rock('wall', 'rock_face_03', 0.42, (0.78, 0.76, 0.78))
    ground = rock('ground', 'rock_face_03', 0.4, (0.6, 0.55, 0.52), wet=0.4, bump=0.06)

    def half(y):
        return 4.5 - 0.12 * max(0, y - 2) ** 1.3, 3.7

    def floor_z(x, y):
        q = Vector((x, y, 3))
        return 0.1 * noise.fractal(q * 0.5, 1, 2, 4) + 0.02 * abs(x) ** 1.7
    chamber(half, floor_z, wall, ground, -4, 9, 4.3, wide=14, nu=460, nv=460)
    place('rock_face_01', (-1.4, 6.6, -0.3), (0, 0, 0.1), 1.5)
    place('rock_face_02', (1.7, 6.9, -0.3), (0, 0, -0.2), 1.6)
    place('rock_face_01', (0.4, 7.4, 1.6), (0, 0, 0.3), 1.6)
    bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 8.6, 3), rotation=(math.pi / 2, 0, 0))
    bpy.context.object.data.materials.append(wall)
    for _ in range(26):
        y, x = R.uniform(1.5, 8), R.uniform(-3.2, 3.2)
        big = R.random() ** 2.5
        spike(x, y, 3.7 * math.sqrt(max(0, 1 - (x / 4.6) ** 2)) + 0.2, 0.3 + 1.0 * big, 0.06 + 0.16 * big, wall, R)

    # the hearth, on the left: stones, embers, and a pot over them
    hx, hy = -2.35, 3.5
    hz = floor_z(hx, hy)
    for k in range(15):
        a = 2 * math.pi * k / 15
        place('boulder_01' if k % 3 else 'namaqualand_boulder_02', (hx + 0.74 * math.cos(a), hy + 0.56 * math.sin(a), hz + 0.12), (R.uniform(0, 6), R.uniform(0, 6), a), R.uniform(0.16, 0.22) if k % 3 else 0.13)
    ember = Nodes('ember')
    t, r = ember.new('ShaderNodeTexNoise'), ember.new('ShaderNodeValToRGB')
    t.inputs['Scale'].default_value, t.inputs['Detail'].default_value = 7, 8
    r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.44, 0.66
    r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (0.01, 0.002, 0, 1), (1, 0.27, 0.035, 1)
    ember.link(t.outputs[0], r.inputs[0])
    ember.link(r.outputs[0], ember.bsdf.inputs['Emission Color'])
    ember.set(Base_Color=(0.02, 0.015, 0.012, 1), Emission_Strength=14, Roughness=0.9)
    for k in range(34):
        a, q = R.uniform(0, 6.28), math.sqrt(R.random())
        o = potato(hx + 0.52 * q * math.cos(a), hy + 0.38 * q * math.sin(a), hz + 0.12 + 0.13 * (1 - q), R.uniform(0.05, 0.1), (R.uniform(0, 6), R.uniform(0, 6), 0))
        o.data = o.data.copy()
        o.data.materials[0] = ember.mat
    for a in (0.5, 2.6, 4.7):
        b = Vector((hx + 0.95 * math.cos(a), hy + 0.7 * math.sin(a), hz))
        c = Vector((hx, hy, hz + 2.05))
        bpy.ops.mesh.primitive_cylinder_add(radius=0.028, depth=(c - b).length * 1.06, location=(b + c) / 2)
        o = bpy.context.object
        o.rotation_mode, o.rotation_quaternion = 'QUATERNION', (c - b).to_track_quat('Z', 'Y')
        o.data.materials.append(shelfwood)
    turned((hx, hy, hz + 0.62), [(0.0, 0.0), (0.2, 0.01), (0.34, 0.12), (0.37, 0.28), (0.31, 0.43), (0.34, 0.47), (0.35, 0.49), (0.32, 0.48), (0.29, 0.42), (0.33, 0.28), (0.0, 0.2)], iron)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.33, minor_radius=0.012, location=(hx, hy, hz + 1.08), rotation=(math.pi / 2, 0, 0.2))
    bpy.context.object.data.materials.append(iron)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.01, depth=0.65, location=(hx, hy, hz + 1.73))
    bpy.context.object.data.materials.append(iron)
    lamp('POINT', (hx, hy - 0.1, hz + 0.42), 170, (1.0, 0.33, 0.07), 0.3)

    # the larder, on the right: shelves on the rock, a barrel, a crate and the harvest
    for z in (1.72, 2.4):
        box((2.55, 3.3, z), (1.9, 0.42, 0.055), shelfwood, -0.2)
        for dx in (-0.7, 0.7):
            box((2.55 + dx * math.cos(0.2), 3.3 - dx * math.sin(0.2) + 0.08, z - 0.11), (0.05, 0.26, 0.17), shelfwood, -0.2)
    jar = [(0, 0), (0.095, 0.005), (0.115, 0.06), (0.115, 0.2), (0.08, 0.265), (0.085, 0.3), (0.07, 0.3), (0.0, 0.28)]
    jug = [(0, 0), (0.08, 0.005), (0.13, 0.1), (0.12, 0.2), (0.065, 0.29), (0.085, 0.36), (0.07, 0.355), (0.0, 0.26)]
    for z, row in ((1.75, ((-0.72, jar, cream, 1), (-0.42, jug, clay, 1), (-0.1, jar, clay, 0.85), (0.5, jar, cream, 1.1), (0.8, jug, clay, 0.9))), (2.43, ((-0.6, jug, clay, 1.05), (-0.28, jar, cream, 0.8), (0.24, jar, clay, 1.1), (0.62, jar, cream, 0.95)))):
        for dx, prof, mat, s in row:
            turned((2.55 + dx * math.cos(0.2), 3.3 - dx * math.sin(0.2), z), [(r * s, h * s) for r, h in prof], mat)
    lantern((2.55 + 0.2 * math.cos(0.2), 3.3 - 0.2 * math.sin(0.2) - 0.02, 1.75), 0.6, 1.25, 26)
    place('wine_barrel_01', (3.1, 2.55, floor_z(3.1, 2.55)), (0, 0, 1), 1.15)
    place('wooden_crate_01', (1.75, 3.0, floor_z(1.75, 3.0)), (0, 0, 0.25), 1.5)
    pile(1.75, 3.0, 0.42, 0.28, lambda x, y: 0.52, kinds, R, (0.09, 0.13), 0)
    pile(0.85, 4.6, 0.7, 0.55, floor_z, kinds, R, (0.12, 0.19), 7)
    lantern((-0.5, 5.4, floor_z(-0.5, 5.4)), 0.3, 1.7, 90)

    # pans hanging from a bar of wood
    bpy.ops.mesh.primitive_cylinder_add(radius=0.03, depth=2.2, location=(-1.95, 2.6, 2.62), rotation=(0, math.pi / 2, 0.12))
    bpy.context.object.data.materials.append(shelfwood)

    # on the worktop itself, left and right of the board
    lantern((-1.02, 0.42, TOP), 0.5, 1.55, 40)
    turned((-1.62, 0.2, TOP), [(0, 0), (0.15, 0.004), (0.25, 0.09), (0.3, 0.19), (0.315, 0.2), (0.3, 0.205), (0.23, 0.1), (0, 0.03)], clay)
    for x, y, z in ((-1.7, 0.16, 0.16), (-1.51, 0.2, 0.17), (-1.62, 0.33, 0.17), (-1.6, 0.17, 0.28)):
        potato(x, y, TOP + z, R.uniform(0.085, 0.1), (R.uniform(0, 6), R.uniform(0, 6), R.uniform(0, 6)))
    turned((1.38, 0.3, TOP), [(0, 0), (0.25, 0.004), (0.285, 0.05), (0.285, 0.3), (0.3, 0.315), (0.285, 0.32), (0.27, 0.3), (0.27, 0.05), (0, 0.03)], copper)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.018, depth=0.5, location=(1.88, 0.2, TOP + 0.27), rotation=(0, math.pi / 2, -0.2))
    bpy.context.object.data.materials.append(copper)
    potato(1.02, 0.0, TOP + 0.085, 0.1, (0.2, 0.1, 0.5))
    potato(1.98, -0.12, TOP + 0.1, 0.115, (0.1, 0.2, 2.2))
    lantern((2.2, 0.45, TOP), 0.2, 1.4, 12)

# ── the board and the potato ──
by = -0.12


def base_potato():
    """a long, handsome potato, finely divided: where every point is, and its direction from the middle"""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=7, radius=1)
    o = bpy.context.object
    s = Vector((1.62, 0.92, 0.86))
    rnd = random.Random(12)
    eyes = [Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized() for _ in range(13)]
    dirs, pos, dark = [], [], []
    for v in o.data.vertices:
        d = v.co.normalized()
        r = 1 + 0.17 * noise.noise(d * 1.1 + Vector((4, 9, 1))) + 0.045 * noise.noise(d * 3 + Vector((2, 2, 7)))
        k = 0.0
        for e in eyes:
            q = (d - e).length
            if q < 0.3:
                r -= 0.06 * math.exp(-(q / 0.06) ** 2)
                k = max(k, math.exp(-(q / 0.055) ** 2))
        dirs.append(d)
        pos.append(Vector((d.x * s.x, d.y * s.y, d.z * s.z)) * r)
        dark.append(k)
    return o, dirs, pos, dark


def flesh():
    """the skin's material where 'bare' is 0, wet yellow potato where it is 1"""
    m = potato_skin('half peeled', (0.5, 0.28, 0.1))
    t = m.node_tree
    skin = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
    f = t.nodes.new('ShaderNodeBsdfPrincipled')
    nz, ramp, co = t.nodes.new('ShaderNodeTexNoise'), t.nodes.new('ShaderNodeValToRGB'), t.nodes.new('ShaderNodeTexCoord')
    nz.inputs['Scale'].default_value = 5
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (0.8, 0.57, 0.19, 1), (0.9, 0.71, 0.31, 1)
    t.links.new(co.outputs['Object'], nz.inputs['Vector'])
    t.links.new(nz.outputs[0], ramp.inputs[0])
    t.links.new(ramp.outputs[0], f.inputs['Base Color'])
    f.inputs['Roughness'].default_value, f.inputs['Subsurface Weight'].default_value = 0.34, 0.25
    f.inputs['Subsurface Radius'].default_value = (0.06, 0.035, 0.012)
    a, mix = t.nodes.new('ShaderNodeAttribute'), t.nodes.new('ShaderNodeMixShader')
    a.attribute_name = 'bare'
    t.links.new(a.outputs['Fac'], mix.inputs[0])
    t.links.new(skin.outputs[0], mix.inputs[1])
    t.links.new(f.outputs[0], mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs['Surface'])
    return m


# each stroke: round the potato (0 = towards us, 90 = the top), where along it, how long, how wide
CUTS = [(66, 0.36, 0.6), (68, -0.46, 0.58), (39, 0.4, 0.58), (92, -0.34, 0.62), (41, -0.38, 0.62), (94, 0.42, 0.56),
        (13, 0.36, 0.6), (15, -0.42, 0.58), (120, 0.1, 0.85), (-13, 0.3, 0.6), (-12, -0.36, 0.6), (66, 0.0, 1.1)]


def bare(dirs, strokes):
    out = np.zeros(len(dirs), np.float32)
    if strokes >= STROKES:
        return out + 1
    for i, d in enumerate(dirs):
        turn = math.degrees(math.atan2(d.z, -d.y))
        w = noise.noise(d * 2.6) * 5 + noise.noise(d * 9) * 1.6
        best = 0.0
        for a, x, half_ in CUTS[:strokes]:
            da = (turn - a + 180) % 360 - 180
            wide = 13.5
            e = 1 - math.hypot(max(0, abs(da + w) - wide * 0.55) / (wide * 0.45), max(0, abs(d.x - x) - half_ * 0.7) / (half_ * 0.3))
            best = max(best, min(1, max(0, e * 9)))
        out[i] = best
    return out


def ribbon(k):
    """a strip of peel lying on the board: skin outside, pale inside"""
    r = random.Random(40 + k)
    n, w = 60, r.uniform(0.032, 0.044)
    length, curl = r.uniform(0.2, 0.3), r.uniform(1.6, 4.2) * r.choice((-1, 1))
    twist, vs = r.uniform(-1.6, 1.6), []
    x = y = 0.0
    a = r.uniform(0, 6.28)
    for i in range(n):
        t = i / (n - 1)
        a += curl / n
        x += math.cos(a) * length / n
        y += math.sin(a) * length / n
        lift = 0.012 + 0.035 * abs(math.sin(t * 3.1 + k)) ** 2 + (0.03 * (2 * t - 1) ** 4)
        half_ = w * (math.sin(math.pi * min(1, max(0.02, t))) ** 0.35) / 2
        tw = twist * (t - 0.5)
        for s in (-1, -0.5, 0, 0.5, 1):
            c = 0.006 * (1 - s * s)
            vs.append((x - math.sin(a) * half_ * s * math.cos(tw), y + math.cos(a) * half_ * s * math.cos(tw), lift + half_ * s * math.sin(tw) + c))
    o = mesh('peel', vs, grid_faces(5, n), pale)
    o.data.materials.append(brown)
    m = o.modifiers.new('t', 'SOLIDIFY')
    m.thickness, m.offset, m.material_offset = 0.0045, 1, 1
    m = o.modifiers.new('s', 'SUBSURF')
    m.levels = m.render_levels = 1
    low = min(v[2] for v in vs)
    # round the potato's front and both ends, never in front of its middle for long
    side = -1 if k % 2 else 1
    o.location = (side * r.uniform(0.27, 0.41) if k % 3 else side * r.uniform(0.02, 0.2), by - (r.uniform(-0.1, 0.17) if k % 3 else r.uniform(0.18, 0.21)), TOP + 0.046 - low + 0.004 * k)
    return o


if PEEL:
    pale, brown = plain('pale', (0.9, 0.74, 0.4), 0.45), potato_skin('peel skin', (0.5, 0.28, 0.1))
    board = box((0, by, TOP + 0.022), (1.0, 0.5, 0.04), planks('board', 0.8, (1.35, 1.0, 0.7), 0.48), 0.0, 0.018)
    o, dirs, pos, dark = base_potato()
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    o.data.materials.append(flesh())
    o.scale = (0.185,) * 3
    o.rotation_euler = (0, 0, 0.1)
    o.location = (0, by + 0.05, TOP + 0.042 + 0.86 * 0.185 * 0.98)
    eye = o.data.attributes.new('eye', 'FLOAT', 'POINT')
    eye.data.foreach_set('value', dark)
    mask = o.data.attributes.new('bare', 'FLOAT', 'POINT')
    # in the worktop's place: a flat sheet that only catches the shadows
    mesh('worktop', [(-4, -1.6, TOP), (4, -1.6, TOP), (4, 0.74, TOP), (-4, 0.74, TOP)], [(0, 1, 2, 3)], plain('cloth', (0.3, 0.2, 0.12), 0.9)).is_shadow_catcher = True
    sc.render.film_transparent = True

# the light on the board: the lanterns beside it, and a soft one from above the cook
for x, e in ((-1.02, 24), (2.2, 12)):
    if PEEL:
        l = lamp('POINT', (x, 0.42, TOP + 0.19), e, FIRE, 0.05)
key = lamp('AREA', (-1.5, -2.2, 3.4), 80, (1.0, 0.83, 0.62), 1.0)
aim(key, (0, 0, TOP))
cool = lamp('AREA', (2.6, -2.5, 3.0), 44, (0.62, 0.76, 1.0), 1.6)
aim(cool, (0.4, 0.4, TOP))
world((0.16, 0.18, 0.24), 0.6 if PEEL else 0.34)
if not PEEL:
    hole = lamp('SPOT', (0.9, 5.2, 7.5), 1500, (0.6, 0.76, 1.0), 0.4, spot_size=math.radians(40), spot_blend=0.8)
    aim(hole, (0.3, 5.0, 0.5))
    for o in bpy.data.objects:
        if o.name.startswith(('walls', 'spike')):
            o.visible_shadow = False
    fog(0.018, ((0, 3.5, 2), (12, 13, 6)))
camera((0, -2.75, 1.98), (0, 1.5, 1.36), 28, (1920, 1080)).data.shift_y = 0.055
sc.view_settings.exposure = float(opt.get('ev', 0.95 if PEEL else 0.7))
tick('build')
if not PEEL:
    shoot(opt.get('name', 'kitchen'))
else:
    # the part of the view that holds the board, bigger than in the picture
    sc.render.resolution_percentage = int(float(opt.get('zoom', 100)))
    sc.render.use_border = sc.render.use_crop_to_border = True
    sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = 0.33, 0.67, 0.0, 0.36
    sc.render.image_settings.color_mode = 'RGBA'
    first = pos
    for n in [int(x) for x in opt['only'].split(',')] if 'only' in opt else range(STROKES + 1):
        m = bare(dirs, n)
        mask.data.foreach_set('value', m)
        co = np.array([p[:] for p in first], np.float32)
        co *= (1 - 0.03 * m)[:, None]
        o.data.vertices.foreach_set('co', co.ravel())
        o.data.update()
        for x in [x for x in bpy.data.objects if x.name.startswith('peel')]:
            bpy.data.objects.remove(x)
        for k in range(n):
            ribbon(k)
        shoot(f'peel-{n:02d}')
tick('render')
