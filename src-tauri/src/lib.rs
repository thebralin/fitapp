use tauri::{Manager, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

/// Диалог «Сохранить как» и запись текста в выбранный файл.
/// Возвращает false, если пользователь закрыл диалог.
#[tauri::command]
async fn save_text_file(window: WebviewWindow, name: String, contents: String) -> Result<bool, String> {
  let picked = window
    .dialog()
    .file()
    .set_parent(&window)
    .set_file_name(&name)
    .add_filter("JSON", &["json"])
    .blocking_save_file();
  let Some(picked) = picked else { return Ok(false) };
  let path = picked.into_path().map_err(|e| e.to_string())?;
  std::fs::write(&path, contents).map_err(|e| format!("Не удалось записать файл: {e}"))?;
  Ok(true)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    // Повторный запуск не открывает вторую копию, а поднимает уже открытое окно.
    .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
      if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.set_focus();
      }
    }))
    .plugin(tauri_plugin_dialog::init())
    .invoke_handler(tauri::generate_handler![save_text_file])
    .run(tauri::generate_context!())
    .expect("error while running FitApp");
}
