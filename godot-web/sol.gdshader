shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_disabled;
uniform sampler2D satellite : source_color, filter_linear_mipmap;
uniform sampler2D terre : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
varying vec3 world_position;
void vertex() {
	world_position = VERTEX;
	NORMAL = vec3(0.0,1.0,0.0);
}
void fragment() {
	vec3 photo = texture(satellite, UV).rgb;
	float far_view = smoothstep(45.0, 240.0, distance(world_position,CAMERA_POSITION_WORLD));
	vec3 soil = texture(terre, world_position.xz / 6.0).rgb;
	ALBEDO = mix(mix(photo, soil, .64), vec3(0.0), far_view);
	EMISSION = photo * far_view;
	ROUGHNESS = 1.0;
}
