# 観客のモデルを作る: Quaternius Modular Men/Women（CC0）から、動きと UV を外して GLB に（容量を小さく）
# blender -b -P tools/prep.py
import bpy, os
A = os.path.expanduser('~/Desktop/claudecode/_assets')
OUT = os.path.expanduser('~/Desktop/claudecode/dj-life/assets/')
LIST = [('men', 'Casual_2'), ('men', 'Casual_Hoodie'), ('men', 'Punk'), ('men', 'Beach'), ('men', 'Suit'),
        ('women', 'Casual'), ('women', 'Formal'), ('women', 'Punk'), ('women', 'Suit')]
RATIO = 1.0
KEEP = set()  # 動きは全部 JS で付ける（曲の拍に合わせるため）。素体の形だけ
for sex, name in LIST:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{A}/quaternius_ultimate-modular-{sex}/{name}.gltf')
    for o in list(bpy.data.objects):   # 銃と作業用の球は外す
        if o.type == 'MESH' and (o.name.startswith('Icosphere') or o.name.startswith('Pistol')): bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        base = a.name.split('|')[-1].split('.')[0]
        if base not in KEEP and a.name.split('.')[0] not in KEEP:
            bpy.data.actions.remove(a)
        else:
            a.use_fake_user = True
    print('ACTIONS', name, [a.name for a in bpy.data.actions])
    for o in bpy.data.objects:
        if o.type == 'ARMATURE' and o.animation_data:
            o.animation_data.action = None
    nv = 0
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and RATIO < 1]:
        bpy.context.view_layer.objects.active = o
        md = o.modifiers.new('Dec', 'DECIMATE'); md.ratio = RATIO; md.use_collapse_triangulate = True
        while o.modifiers[0].name != 'Dec': bpy.ops.object.modifier_move_up(modifier='Dec')
        bpy.ops.object.modifier_apply(modifier='Dec'); nv += len(o.data.vertices)
    print('VERTS', name, nv)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}{sex[0]}_{name.lower()}.glb', export_format='GLB', export_animation_mode='ACTIONS',
                              export_animations=False, export_skins=True, export_texcoords=False, export_materials='EXPORT', export_force_sampling=True, export_optimize_animation_size=True)
