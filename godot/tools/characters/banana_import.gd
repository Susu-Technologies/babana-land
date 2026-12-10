@tool
extends EditorScenePostImport
## Godot 4.3 retire le suffixe _Loop en détectant les boucles glTF.
## Rétablit les noms d'origine pour le code du jeu.

func _post_import(scene: Node) -> Object:
	for player: AnimationPlayer in scene.find_children("*", "AnimationPlayer", true, false):
		var library := player.get_animation_library("")
		for clip in library.get_animation_list():
			if library.get_animation(clip).loop_mode == Animation.LOOP_LINEAR and not String(clip).ends_with("_Loop"):
				library.rename_animation(clip, StringName(String(clip) + "_Loop"))
	return scene
