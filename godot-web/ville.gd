extends Node3D

const Terrain = preload("res://terrain.gd")
const START := Vector2(37.23,129.62)
const GOLD := Color("ffcf58")
const INK := Color("10282e")
var world := Terrain.new()
var street_scene:=preload("res://rue.gd").new()
var bike := CharacterBody3D.new()
var body := Node3D.new()
var cam := Camera3D.new()
var env := Environment.new()
var layer := CanvasLayer.new()
var hud := Label.new()
var controls: Dictionary={}
var fingers: Dictionary={}
var wheels: Array[Node3D]=[]
var fork: Node3D
var heading := -.922
var steer := 0.
var speed := 0.
var brake_time := 0.
var map_mode := 0
var marks: Array=[]
var view_button: Button
var marker:=Label.new()
var credits:=Label.new()
var limit_time := 0.
var camera_heading := heading

func _ready():
	add_child(world)
	add_child(street_scene)
	street_scene.setup(world)
	add_child(cam)
	add_child(layer)
	cam.current=true
	cam.near=.15
	cam.far=18000
	cam.fov=63
	env.background_mode=Environment.BG_SKY
	env.sky=Sky.new()
	var sky:=PanoramaSkyMaterial.new()
	sky.panorama=preload("res://ciel.hdr")
	sky.energy_multiplier=1.15
	env.sky.sky_material=sky
	env.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color=Color("e4e9ff")
	env.ambient_light_energy=.4
	env.tonemap_mode=Environment.TONE_MAPPER_FILMIC
	env.tonemap_white=2.4
	env.fog_light_color=Color("d3dde3")
	env.fog_density=.0009
	env.fog_sky_affect=.09
	cam.environment=env
	var sun:=DirectionalLight3D.new()
	sun.rotation_degrees=Vector3(-47,-32,0)
	sun.light_color=Color("ffe3bd")
	sun.light_energy=.8
	sun.shadow_enabled=true
	sun.directional_shadow_mode=DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance=55
	add_child(sun)
	setup_bike()
	setup_ui()
	reset()
	print("Yaoundé prête • ",world.data.roads.size()," voies, ",world.data.bld.size()," bâtiments")

func setup_bike():
	add_child(bike)
	bike.add_child(body)
	var col:=CollisionShape3D.new()
	var capsule:=CapsuleShape3D.new()
	capsule.radius=.55
	capsule.height=1.8
	col.shape=capsule
	col.position.y=.91
	bike.add_child(col)
	var moto:=preload("res://motorcycle.glb").instantiate()
	body.add_child(moto)
	fork=moto.find_child("motorcycle_steering",true,false)
	for suffix in ["front","rear"]:
		wheels.append(moto.find_child("motorcycle_wheel_"+suffix,true,false))
	var driver:=preload("res://m1.glb").instantiate()
	body.add_child(driver)
	var anim: AnimationPlayer=driver.find_child("AnimationPlayer",true,false)
	anim.get_animation("Driving").loop_mode=Animation.LOOP_LINEAR
	anim.play("Driving")
	anim.advance(0)
	var skeleton: Skeleton3D=driver.find_child("Skeleton3D",true,false)
	var bone:=skeleton.find_bone("pelvis")
	var pelvis:=skeleton.global_transform*skeleton.get_bone_global_pose(bone).origin
	driver.position=Vector3(0,.94,-.27)-pelvis
	print("Pilote ",driver.position," • roues ",wheels[0].position," / ",wheels[1].position)

func box(color: Color,r:=16) -> StyleBoxFlat:
	var style:=StyleBoxFlat.new()
	style.bg_color=color
	style.set_corner_radius_all(r)
	style.content_margin_left=17
	style.content_margin_right=17
	style.content_margin_top=9
	style.content_margin_bottom=9
	return style

func button(text:String,primary:=false) -> Button:
	var b:=Button.new()
	b.text=text
	b.focus_mode=Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size",21)
	for state in ["normal","hover","pressed","focus"]:
		b.add_theme_stylebox_override(state,box(GOLD if primary else Color("10282eef")))
		b.add_theme_color_override("font_"+("" if state=="normal" else state+"_")+"color",INK if primary else Color.WHITE)
	layer.add_child(b)
	return b

func setup_ui():
	layer.add_child(marker)
	marker.text="MOTO"
	marker.add_theme_color_override("font_color",INK)
	marker.add_theme_stylebox_override("normal",box(GOLD,9))
	marker.mouse_filter=Control.MOUSE_FILTER_IGNORE
	layer.add_child(credits)
	credits.add_theme_font_size_override("font_size",14)
	credits.add_theme_stylebox_override("normal",box(Color("10282eda"),8))
	credits.mouse_filter=Control.MOUSE_FILTER_IGNORE
	credits.text="© contributeurs OpenStreetMap  ·  Google Open Buildings 2023  ·  Contains modified Copernicus Sentinel data 2024"
	layer.add_child(hud)
	hud.position=Vector2(18,16)
	hud.add_theme_font_size_override("font_size",21)
	hud.add_theme_stylebox_override("normal",box(Color("10282ee8")))
	view_button=button("Satellite  ·  M",true)
	view_button.pressed.connect(change_view)
	var restart:=button("Départ  ·  R")
	restart.pressed.connect(reset)
	restart.name="Restart"
	for key in ["Gauche","Droite","FREIN","GAZ"]:
		var b:=button(key,key=="GAZ")
		b.custom_minimum_size=Vector2(110,100)
		b.mouse_filter=Control.MOUSE_FILTER_IGNORE
		controls[key]=b
	for poi in world.data.pois:
		if poi[0] not in ["marketplace","post_office","townhall","bus_station"] and !poi[1].begins_with("Cathédrale Notre-Dame"): continue
		var label:=Label.new()
		label.text=poi[1]
		label.add_theme_font_size_override("font_size",17)
		label.add_theme_stylebox_override("normal",box(Color("10282ed9"),10))
		label.mouse_filter=Control.MOUSE_FILTER_IGNORE
		layer.add_child(label)
		marks.append([label,world.at(Vector2(poi[2],poi[3]),10.)])
	get_viewport().size_changed.connect(layout)
	layout()

func layout():
	var size:=get_viewport().get_visible_rect().size
	credits.position=Vector2(18,size.y-54)
	view_button.position=Vector2(size.x-205,16)
	layer.get_node("Restart").position=Vector2(size.x-205,78)
	var i:=0
	for key in controls:
		controls[key].position=Vector2(22+i*123 if i<2 else size.x-132-(3-i)*123,size.y-125)
		i+=1

func reset():
	speed=0
	steer=0
	heading=-.922
	camera_heading=heading
	bike.position=world.at(START,.11)
	body.rotation=Vector3.ZERO
	map_mode=0
	update_view()

func update_view():
	fingers.clear()
	marker.visible=map_mode==1
	credits.visible=map_mode!=0
	env.fog_enabled=map_mode==0
	cam.projection=Camera3D.PROJECTION_PERSPECTIVE if !map_mode else Camera3D.PROJECTION_ORTHOGONAL
	for key in controls: controls[key].visible=!map_mode
	view_button.text=["Satellite  ·  M","Yaoundé  ·  M","Conduire  ·  M"][map_mode]
	if map_mode:
		cam.size=2450 if map_mode==1 else 10800
		cam.position=Vector3(0,5400,-210 if map_mode==1 else 0)
		cam.rotation=Vector3(-PI/2,0,0)
	else:
		follow(0.)

func change_view():
	map_mode=(map_mode+1)%3
	update_view()

func _input(e):
	if e is InputEventKey and e.pressed and !e.echo:
		if e.keycode==KEY_M: change_view()
		if e.keycode==KEY_R: reset()
	if e is InputEventScreenTouch or e is InputEventScreenDrag:
		fingers.erase(e.index)
		if e is InputEventScreenDrag or e.pressed:
			for key in controls:
				if controls[key].get_global_rect().has_point(e.position): fingers[e.index]=key

func _notification(what):
	if what==NOTIFICATION_APPLICATION_FOCUS_OUT: fingers.clear()

func held(key:String) -> bool:
	var b: Button=controls[key]
	var down:=fingers.values().has(key) or (Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT) and b.get_global_rect().has_point(get_viewport().get_mouse_position()))
	b.modulate=Color("ffe28c") if down else Color.WHITE
	return down

func _physics_process(dt):
	if map_mode: return
	var gas:=held("GAZ") or Input.is_key_pressed(KEY_UP) or Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_Z)
	var brake:=held("FREIN") or Input.is_key_pressed(KEY_DOWN) or Input.is_key_pressed(KEY_S)
	var left:=held("Gauche") or Input.is_key_pressed(KEY_LEFT) or Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_Q)
	var right:=held("Droite") or Input.is_key_pressed(KEY_RIGHT) or Input.is_key_pressed(KEY_D)
	var turn:=float(left)-float(right)
	steer=lerpf(steer,turn,1.-exp(-dt*(3.5 if turn else 6.)))
	var angle:=steer*.60/(1.+absf(speed)/4.)
	var p:=Vector2(bike.position.x,bike.position.z)
	var f:=Vector2(sin(heading),cos(heading))
	var slope:float=(world.altitude(p+f*.69)-world.altitude(p-f*.73))/1.42
	street_scene.update_distance(p)
	var road:=world.road_at(p)
	var vmax:=17. if road[2]<.6 else 6.
	brake_time=brake_time+dt if brake and speed<.3 else 0.
	if brake:
		speed=move_toward(speed,-1.6 if brake_time>.6 else 0.,dt*(1.95 if speed<=0 else 7.85))
	elif gas or absf(speed)>.08:
		var motor:=1150.*maxf(0.,1.-pow(maxf(speed,0.)/vmax,2)) if gas else 0.
		speed+=(motor/195.-9.81*slope)*dt
		speed=move_toward(speed,0.,(40.+(0. if gas else 140.)+.42*speed*speed)*dt/195.)
		if speed>vmax: speed=move_toward(speed,vmax,3.*dt)
	else: speed=0
	var yaw:=speed*tan(angle)/1.42
	heading+=yaw*dt
	bike.rotation.y=heading
	var motion:Vector3=Vector3(sin(heading),0,cos(heading))*speed*dt
	if !world.bounds.grow(-3).has_point(p+Vector2(motion.x,motion.z)):
		speed=0
		limit_time=2.
	elif motion.length_squared()>0 and bike.move_and_collide(motion):
		speed=0
	p=Vector2(bike.position.x,bike.position.z)
	bike.position.y=world.altitude(p)+road[0]
	body.rotation.x=lerp_angle(body.rotation.x,-atan(slope),1.-exp(-14.*dt))
	body.rotation.z=lerp_angle(body.rotation.z,clampf(-atan(speed*yaw/9.81),-.6,.6),1.-exp(-6.*dt))
	fork.rotation.y=angle
	wheels[0].rotation.y=angle
	for w in wheels: w.rotation.x+=speed*dt/.325
	limit_time-=dt
	hud.text=("Limite de la zone de conduite" if limit_time>0 else str(road[1]))+"\n%d km/h   ·   %d m d’altitude" % [roundi(absf(speed)*3.6),roundi(bike.position.y+700)]

func follow(dt):
	camera_heading=lerp_angle(camera_heading,heading,1.-exp(-7.*dt))
	var f:=Vector3(sin(camera_heading),0,cos(camera_heading))
	var aim:=bike.position+Vector3.UP*1.2
	var end:=aim-f*(5.6+absf(speed)*.06)+Vector3.UP*1.35
	var query:=PhysicsRayQueryParameters3D.create(aim,end,1,[bike.get_rid()])
	var hit:=get_world_3d().direct_space_state.intersect_ray(query)
	cam.position=end if hit.is_empty() else hit.position+f*.26
	cam.look_at(aim+f*3.1)

func _process(dt):
	if !map_mode: follow(dt)
	else: hud.text="YAOUNDÉ   /   Nord en haut\n"+("Mvog-Mbi  •  Poste centrale" if map_mode==1 else "Sentinel-2  •  1 déc. 2024")
	if marker.visible:
		marker.position=cam.unproject_position(bike.position)+Vector2(-30,20)
	var screen:=get_viewport().get_visible_rect()
	for mark in marks:
		var label:Label=mark[0]
		var pos:Vector3=mark[1]
		var dist:=pos.distance_to(bike.position)
		label.visible=!cam.is_position_behind(pos) and (map_mode==1 or (map_mode==2 and label.text.begins_with("Marché")) or (!map_mode and dist<210.))
		if !label.visible: continue
		label.position=cam.unproject_position(pos)-label.size*.5
		label.visible=screen.encloses(label.get_rect()) and label.position.y>70 and (!marker.visible or !label.get_rect().intersects(marker.get_rect()))


