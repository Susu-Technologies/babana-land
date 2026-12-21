extends Node3D

# Le tracé est celui de la rue 4.007. Étalages et poteaux sont indicatifs.
const ORIGIN := Vector2(37.23,129.62)
var DIR := Vector2(-80.4,61).normalized()
const SUNSHADES := [Color("cc4133"),Color("e4a02d"),Color("367769"),Color("437da5")]
var batches := {}
var rng:=RandomNumberGenerator.new()
var terrain
var actors: Array=[]


func add_shape(kind:String,center:Vector3,scale3:Vector3,color:Color,basis:=Basis.IDENTITY):
	if !batches.has(kind): batches[kind]=[]
	batches[kind].append([Transform3D(basis.scaled_local(scale3),center),color])

func rod(a:Vector3,b:Vector3,radius:float,color:Color):
	var axis:=(b-a).normalized()
	if axis.length_squared()<.1: return
	add_shape("rod",(a+b)*.5,Vector3(radius,a.distance_to(b),radius),color,Basis(Quaternion(Vector3.UP,axis)))

func commit():
	for kind in batches:
		var mesh:PrimitiveMesh
		match kind:
			"box": mesh=BoxMesh.new()
			"fruit","leaf":
				mesh=SphereMesh.new()
				mesh.radial_segments=8
				mesh.rings=4
			_:
				mesh=CylinderMesh.new()
				mesh.radial_segments=10
				mesh.height=1.
				mesh.top_radius=.08 if kind=="parasol" else .5
				mesh.bottom_radius=.5
		var mat:=StandardMaterial3D.new()
		mat.vertex_color_use_as_albedo=true
		mat.vertex_color_is_srgb=true
		mat.roughness=.87
		mesh.material=mat
		var group:=MultiMeshInstance3D.new()
		var multi:=MultiMesh.new()
		multi.transform_format=MultiMesh.TRANSFORM_3D
		multi.use_colors=true
		multi.mesh=mesh
		multi.instance_count=batches[kind].size()
		for i in multi.instance_count:
			multi.set_instance_transform(i,batches[kind][i][0])
			multi.set_instance_color(i,batches[kind][i][1])
		group.multimesh=multi
		group.visibility_range_end=350
		add_child(group)
	batches.clear()

func stand(p:Vector2,i:int):
	var o:Vector3=terrain.at(p)
	var frame:=Basis(Vector3.UP,atan2(-DIR.y,DIR.x))
	var cloth:Color=SUNSHADES[i%4]
	rod(o,o+Vector3.UP*2.7,.055,Color("6d5141"))
	add_shape("parasol",o+Vector3.UP*2.43,Vector3(3.25,.67,3.25),cloth)
	add_shape("rod",o+Vector3.UP*2.06,Vector3(3.24,.12,3.24),cloth.darkened(.15))
	add_shape("box",o+Vector3.UP*.4,Vector3(2.3,.85,1.1),Color("76482b"),frame)
	for k in 4:
		var c:Color=[Color("d52516"),Color("f6a126"),Color("5e8d2f"),Color("e7c635")][(i+k)%4]
		var pile:=o+Vector3.UP*.9+frame.x*(k-1.5)*.54
		add_shape("box",pile,Vector3(.52,.2,1.),Color("b67944"),frame)
		for j in 21:
			add_shape("fruit",pile+Vector3(rng.randf_range(-.25,.25),rng.randf_range(.08,.21),rng.randf_range(-.27,.27)),Vector3.ONE*.17,c)
	obstacle(o,Vector3(2.3,1.2,1.1),frame)

func obstacle(o:Vector3,dimensions:Vector3,frame:Basis):
	var solid:=StaticBody3D.new()
	var col:=CollisionShape3D.new()
	var shape:=BoxShape3D.new()
	shape.size=dimensions
	col.shape=shape
	solid.add_child(col)
	add_child(solid)
	solid.transform=Transform3D(frame,o+Vector3.UP*dimensions.y*.5)

func parked(p:Vector2,van:bool):
	var car:Node3D=(preload("res://van.glb") if van else preload("res://taxi.glb")).instantiate()
	add_child(car)
	car.position=terrain.at(p,.11)
	car.rotation.y=atan2(DIR.x,DIR.y)
	car.rotation.x=-atan((terrain.altitude(p+DIR)-terrain.altitude(p-DIR))*.5)
	car.scale=Vector3.ONE*1.34
	obstacle(car.position,Vector3(1.94,1.65,3.77),car.basis.orthonormalized())

func person(p:Vector2,i:int):
	var scene:PackedScene=[preload("res://f1.glb"),preload("res://m2.glb")][i%2]
	var actor:=scene.instantiate()
	add_child(actor)
	actor.position=terrain.at(p,.03)
	actor.rotation.y=atan2(-DIR.y,DIR.x)
	var anim:AnimationPlayer=actor.find_child("AnimationPlayer",true,false)
	anim.get_animation("Idle").loop_mode=Animation.LOOP_LINEAR
	anim.play("Idle")
	anim.seek(i*.71,true)
	actors.append(actor)

func setup(city):
	terrain=city
	rng.seed=413
	for i in 10:
		var p:=ORIGIN+DIR*(i*5.-6.)+DIR.orthogonal()*(5.3 if i%3 else -9.3)
		stand(p,i)
		if i%2==0: person(p+DIR*1.6,i/2)
	parked(ORIGIN+DIR*12.-DIR.orthogonal()*6.4,false)
	parked(ORIGIN+DIR*27.-DIR.orthogonal()*6.4,true)
	for row in [-1,1]:
		var previous:Vector3
		for i in 6:
			var p:=ORIGIN+DIR*(i*24.-29.)+DIR.orthogonal()*(5.1 if row>0 else -9.5)
			var o:Vector3=terrain.at(p)
			var top:=o+Vector3.UP*8.6
			rod(o,top,.21,Color("887467"))
			var span:=Vector3(DIR.y,0,-DIR.x)*.92
			rod(top-span,top+span,.1,Color("443632"))
			if i:
				for j in [-1,0,1]:
					var offset:Vector3=span*j*.85
					var prev:=previous+offset
					for k in range(1,9):
						var point:Vector3=previous.lerp(top,k/8.)+offset-Vector3.UP*(.6+.1*j)*sin(PI*k/8.)
						rod(prev,point,.027,Color("211c1c"))
						prev=point
			previous=top
	for i in 26:
		var p:=ORIGIN+DIR*rng.randf_range(-40.,105.)+DIR.orthogonal()*rng.randf_range(12.,44.)*pow(-1,i)
		if terrain.road_at(p)[2]<3: continue
		var o:Vector3=terrain.at(p)
		var crown:=o+Vector3.UP*rng.randf_range(5.,11.)
		rod(o,crown,.41,Color("544035"))
		for k in 14:
			var branch:=crown+Vector3(rng.randf_range(-2.,2.),rng.randf_range(-.8,1.2),rng.randf_range(-2.,2.))
			rod(crown-Vector3.UP*2.,branch,.14,Color("4a382b"))
			add_shape("leaf",branch,Vector3(3.1,2.6,3.3),Color("486a29").lightened(rng.randf_range(-.25,.09)))
	commit()

func update_distance(p:Vector2):
	for actor in actors:
		actor.visible=Vector2(actor.position.x,actor.position.z).distance_to(p)<45.
		# Au-delà de 20 m la pose est figée : recalculer un squelette coûte près de 3 ms.
		var near:bool=Vector2(actor.position.x,actor.position.z).distance_to(p)<20.
		actor.process_mode=Node.PROCESS_MODE_INHERIT if near else Node.PROCESS_MODE_DISABLED

