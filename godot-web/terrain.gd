extends Node3D

const SAT = preload("res://yaounde.jpeg")
const WIDTHS = [14.,12.,10.,8.,6.,4.5,3.]
const TILE := 32
var data: Dictionary
var grid: Dictionary
var dem: PackedByteArray
var batches := {}
var materials := {}
var streets := {}
var bounds: Rect2

# x est vers l'est et z vers le sud. L'altitude zéro du jeu vaut 700 m.
func altitude(p: Vector2) -> float:
	var edge := maxf(maxf(bounds.position.x-p.x, p.x-bounds.end.x),maxf(bounds.position.y-p.y,p.y-bounds.end.y))
	var h := 0.
	if edge < 240:
		var uv: Vector2 = (p-bounds.position)/bounds.size*(grid.n-1)
		var x := clampf(uv.x,0,grid.n-1.001)
		var z := clampf(uv.y,0,grid.n-1.001)
		var n := int(grid.n)
		var i := int(z)*n+int(x)
		var a: Array = grid.h
		h = lerpf(lerpf(a[i],a[i+1],x-int(x)),lerpf(a[i+n],a[i+n+1],x-int(x)),z-int(z))
		if edge <= 0: return h
	var uv := p/32.+Vector2(319.5,319.5)
	uv=uv.clamp(Vector2.ZERO,Vector2(638.999,638.999))
	var i := 2*(int(uv.y)*640+int(uv.x))
	var f := uv-uv.floor()
	var far_h := lerpf(lerpf(dem.decode_u16(i),dem.decode_u16(i+2),f.x),
		lerpf(dem.decode_u16(i+1280),dem.decode_u16(i+1282),f.x),f.y)*.1-700.
	return lerpf(h,far_h,smoothstep(0.,240.,edge))

func at(p:Vector2,lift:=0.) -> Vector3:
	return Vector3(p.x,altitude(p)+lift,p.y)

func _ready():
	data=JSON.parse_string(FileAccess.get_file_as_string("res://quartier.json"))
	grid=data.elev
	bounds=Rect2(grid.x0,grid.z0,grid.x1-grid.x0,grid.z1-grid.z0)
	dem=FileAccess.get_file_as_bytes("res://relief.bin")
	ground()
	for road in data.roads:
		ribbon(road)
	for river in data.water:
		ribbon([7,"",river,0])
	for i in data.bld.size():
		building(data.bld[i],i)
	for key in batches:
		var batch: Array=batches[key]
		render(batch[0],key.z)
	batches.clear()

func render(s:SurfaceTool,kind:int):
	var mat:StandardMaterial3D=materials.get(kind)
	if !mat:
		mat=StandardMaterial3D.new()
		mat.cull_mode=BaseMaterial3D.CULL_DISABLED
		mat.vertex_color_use_as_albedo=true
		mat.vertex_color_is_srgb=true
		mat.roughness=.94
		mat.texture_filter=BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
		match kind:
			0:
				mat.albedo_texture=SAT
				mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
			1:
				mat.albedo_texture=preload("res://aerial_asphalt_01.jpg")
				mat.albedo_color=Color("88898d")
			3: mat.albedo_texture=preload("res://facades.png")
			5: mat.albedo_texture=preload("res://red_dirt_mud_01.jpg")
		materials[kind]=mat
	if s.get_aabb().size==Vector3.ZERO: return
	var m:=MeshInstance3D.new()
	m.mesh=s.commit()
	m.material_override=mat
	# Seuls les murs projettent une ombre : le sol, les rubans et les détails coûtaient une seconde passe.
	if kind!=2: m.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if kind==0:
		var soil:=ShaderMaterial.new()
		soil.shader=preload("res://sol.gdshader")
		soil.set_shader_parameter("satellite",SAT)
		soil.set_shader_parameter("terre",preload("res://red_dirt_mud_01.jpg"))
		m.material_override=soil
	add_child(m)
	if kind==2:
		m.create_trimesh_collision()
		var shape=m.get_child(0).get_child(0).shape
		shape.backface_collision=true
		m.visibility_range_end=1200
		m.visibility_range_end_margin=80
	elif kind in [1,5,6]:
		m.visibility_range_end=1400
	elif kind in [3,7]:
		m.visibility_range_end=550

func ground():
	# Grille dense dans les rues, pas plus large sur les collines lointaines.
	var axis:=PackedFloat32Array()
	for i in range(-10240,-1536,64): axis.append(i)
	for i in range(-1536,1536,12): axis.append(i)
	for i in range(1536,10241,64): axis.append(i)
	var n:=axis.size()
	var heights:=PackedFloat32Array()
	heights.resize(n*n)
	for z in n:
		for x in n: heights[z*n+x]=altitude(Vector2(axis[x],axis[z]))-.12
	# Par dalles, pour ne dessiner que celles que la caméra voit.
	for z0 in range(0,n-1,TILE):
		for x0 in range(0,n-1,TILE):
			var s:=SurfaceTool.new()
			s.begin(Mesh.PRIMITIVE_TRIANGLES)
			s.set_color(Color.WHITE)
			var w:=mini(TILE,n-1-x0)+1
			for z in range(z0,mini(z0+TILE,n-1)+1):
				for x in range(x0,x0+w):
					s.set_uv(Vector2(axis[x],axis[z])/20480.+Vector2(.5,.5))
					s.add_vertex(Vector3(axis[x],heights[z*n+x],axis[z]))
					if z>z0 and x>x0:
						var i:=(z-z0)*w+x-x0
						for k in [i-w-1,i-w,i,i-w-1,i,i-1]: s.add_index(k)
			render(s,0)

func batch_for(p:Vector2,kind:int) -> SurfaceTool:
	var key:=Vector3i(floori(p.x/180),floori(p.y/180),kind)
	if !batches.has(key):
		var s:=SurfaceTool.new()
		s.begin(Mesh.PRIMITIVE_TRIANGLES)
		batches[key]=[s]
	return batches[key][0]

func quad(s:SurfaceTool,a:Vector3,b:Vector3,c:Vector3,d:Vector3,color:Color):
	s.set_color(color)
	var normal:=(b-a).cross(d-a).normalized()
	if normal.y<0: normal=-normal
	s.set_normal(normal)
	for v in [a,b,c,a,c,d]:
		s.set_uv(Vector2(v.x,v.z)*.13)
		s.add_vertex(v)

# Les baies et les saillies sont une interprétation. Le périmètre et la hauteur
# viennent chacun de la donnée disponible pour cet immeuble.
func facade(s:SurfaceTool,a:Vector3,b:Vector3,rise:Vector3,n:Vector3,tile:int,tint:Color):
	var uv:=Vector2(tile%2,floori(tile/2.))*Vector2(.5,.25)
	s.set_color(tint)
	s.set_normal(n)
	for i in [0,1,2,0,2,3]:
		var u:bool=i==1 or i==2
		s.set_uv(uv+Vector2(.495 if u else .005,.005 if i>=2 else .245))
		s.add_vertex((b if u else a)+(rise if i>=2 else Vector3.ZERO)+n*.026)

func ribbon(r:Array):
	var path:Array=r[2]
	var cls:=int(r[0])
	var w:float=3. if cls==7 else WIDTHS[cls]*.5
	var color:=Color("507d83") if cls==7 else (Color("a96543") if r[3]==0 or (r[3]<0 and cls>3) else Color("55575a"))
	var y:=.12-.009*cls
	for i in range(2,path.size(),2):
		var a:=Vector2(path[i-2],path[i-1])
		var b:=Vector2(path[i],path[i+1])
		var dir:=a.direction_to(b)
		var normal:=dir.orthogonal()
		var n:=maxi(1,ceili(a.distance_to(b)/5.))
		for j in n:
			var u:=a.lerp(b,float(j)/n)
			var v:=a.lerp(b,float(j+1)/n)
			if !bounds.grow(10).has_point(u): continue
			var s:SurfaceTool
			if cls<4:
				var side:=normal*(w+1.2)
				quad(batch_for(u,5),at(u-side,.02),at(u+side,.02),at(v+side,.02),at(v-side,.02),Color("dbbbaa"))
			var dirt:=color==Color("a96543")
			if dirt: s=batch_for(u,5)
			elif cls==7: s=batch_for(u,6)
			else: s=batch_for(u,1)
			quad(s,at(u-normal*w-dir*.08,y),at(u+normal*w-dir*.08,y),at(v+normal*w+dir*.08,y),at(v-normal*w+dir*.08,y),color if cls==7 else Color.WHITE)
			if cls<3 and j%2==0:
				var end:=u.lerp(v,.75)
				quad(batch_for(u,6),at(u-normal*.1,y+.035),at(u+normal*.1,y+.035),at(end+normal*.1,y+.035),at(end-normal*.1,y+.035),Color("fff2ce"))
			if cls==7: continue
			var key:=Vector2i((u/24).floor())
			if !streets.has(key): streets[key]=[]
			streets[key].append([u,v,w,r[1],y])

func road_at(p:Vector2) -> Array:
	var key:=Vector2i((p/24).floor())
	var best:=INF
	var found: Array=[0.,"Hors chaussée",INF]
	for x in range(-1,2):
		for z in range(-1,2):
			for r in streets.get(key+Vector2i(x,z),[]):
				var d:=p.distance_to(Geometry2D.get_closest_point_to_segment(p,r[0],r[1]))-float(r[2])
				if d<best:
					best=d
					found=[float(r[4])*clampf(1.-d,0,1),r[3] if r[3] else "Rue sans nom",d]
	return found

func building(b:Array,id:int):
	var f:Array=b[1]
	var poly:=PackedVector2Array()
	var high:=-INF
	var low:=INF
	for i in range(0,f.size(),2):
		var p:=Vector2(f[i],f[i+1])
		if poly.size() and (p==poly[0] or p==poly[-1]): continue
		poly.append(p)
		var h:=altitude(p)
		low=minf(h,low)
		high=maxf(high,h)
	if poly.size()<3 or !bounds.grow(30).has_point(poly[0]): return
	var s:=batch_for(poly[0],2)
	var levels:=clampi(int(b[0]),1,15)
	var height:float=data.heights[id] if data.heights[id]>0 else levels*3.3
	levels=maxi(1,roundi(height/3.2))
	var top:=high+height
	var clockwise:=!Geometry2D.is_polygon_clockwise(poly)
	var wall:Color=[Color("e9c8a1"),Color("dbad8b"),Color("e8d8bd"),Color("d7c9ae"),Color("e7b68d")][id%5]
	var roof:Color=[Color("915543"),Color("af7b65"),Color("838484"),Color("a2988c")][id%4]
	# Une seule façade par immeuble ; l'enduit varie d'une maison à l'autre.
	var plain:=7 if id%9==0 else 6
	var tint_wall:Color=[Color("ffffff"),Color("ffe9cf"),Color("f3f0e6"),Color("ffd9bb"),Color("e6efe2"),Color("fff0b8"),Color("d9e6ee")][id%7]
	for i in poly.size():
		var a:=Vector3(poly[i-1].x,low-.7,poly[i-1].y)
		var btm:=Vector3(poly[i].x,low-.7,poly[i].y)
		var rise:=Vector3.UP*(top-low+.7)
		var side:=a.direction_to(btm)
		var shade:=.67+.33*absf(side.x*.8+side.z*.6)
		var tint:=wall*shade
		tint.a=1
		quad(s,a,btm,btm+rise,a+rise,tint)
		var length:=a.distance_to(btm)
		if length<1.9: continue
		var outward:=side.cross(Vector3.UP)*(-1. if clockwise else 1.)
		var row:=batch_for(poly[0],3)
		var detail:=batch_for(poly[0],7)
		var start:=btm if clockwise else a
		var finish:=a if clockwise else btm
		var floor_height:=height/levels
		var count:=maxi(1,roundi(length/6.))
		var middle:=(poly[i]+poly[i-1])*.5
		var street:=road_at(middle)
		var on_road:bool=street[2]>0 and street[2]<9 and street[0]>=0 and street[1]!="Hors chaussée"
		for k in levels:
			var base:=Vector3.UP*(high-low+.7+k*floor_height)
			var story:=Vector3.UP*floor_height
			var shop:bool=k==0 and on_road and length>4 and id%3!=0 and b[2] in ["yes","retail","commercial","shop","marketplace"]
			for j in count:
				var l:=start.lerp(finish,float(j)/count)+base
				var r:=start.lerp(finish,float(j+1)/count)+base
				if k==0:
					l.y=altitude(Vector2(l.x,l.z))
					r.y=altitude(Vector2(r.x,r.z))
				facade(row,l,r,story,outward,(id+j)%6 if shop else plain,Color.WHITE if shop else tint_wall)
			var h:=a+base+story
			var q:=btm+base+story
			var ext:=outward*(.94 if shop or (on_road and k>0) else .25)
			var lip:=Vector3.DOWN*.18
			var cover:Color=roof if k==levels-1 else wall
			quad(detail,h,q,q+ext,h+ext,cover)
			quad(detail,h+ext,q+ext,q+ext+lip,h+ext+lip,cover.darkened(.22))
			if on_road and k>0:
				var rail:=Vector3.UP*.84
				quad(detail,h+ext-story,q+ext-story,q+ext-story+rail,h+ext-story+rail,wall)
				for j in count+1:
					var p:=h.lerp(q,float(j)/count)+ext
					quad(detail,p-side*.1,p+side*.1,p+side*.1-story,p-side*.1-story,wall)
	# Toitures inclinées sur les petites maisons à quatre pans de mur.
	if poly.size()==4 and height<8 and b[2] in ["yes","house","residential","detached"]:
		var center:Vector2=(poly[0]+poly[1]+poly[2]+poly[3])*.25
		var across:=minf(poly[0].distance_to(poly[1]),poly[1].distance_to(poly[2]))
		var peak:=Vector3(center.x,top+minf(1.35,across*.17),center.y)
		for j in 4:
			var p:=Vector3(poly[j].x,top,poly[j].y)
			var q:=Vector3(poly[j-1].x,top,poly[j-1].y)
			var n:=(q-p).cross(peak-p).normalized()
			s.set_normal(n if n.y>0 else -n)
			s.set_color(roof)
			s.add_vertex(p)
			s.add_vertex(q)
			s.add_vertex(peak)
		return
	s.set_color(roof)
	s.set_normal(Vector3.UP)
	for i in Geometry2D.triangulate_polygon(poly):
		s.add_vertex(Vector3(poly[i].x,top,poly[i].y))



